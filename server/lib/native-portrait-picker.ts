// ============================================================================
// Нативный OS-диалог выбора PNG, стартующий В ПАПКЕ ПОРТРЕТОВ.
//
// FIX «диалог не открывается / висит»:
//  - Прошлый вариант прятал owner-форму ЗА ЭКРАН (-32000). Стандартный
//    OpenFileDialog позиционируется ОТНОСИТЕЛЬНО owner → диалог тоже уезжал
//    за экран и был не виден, запрос висел. Теперь owner невидим (1×1,
//    Opacity=0, без таскбара), но стоит В ЦЕНТРЕ экрана → диалог по центру
//    и поверх всех окон (TopMost-owner).
//  - Маркер OPEN перед ShowDialog: в консоли сервера видно, что диалог
//    реально вызван (отличает «невидимый диалог» от «stdin не дошёл»).
//  - Watchdog на каждый пик + busy-guard (409) + само-сброс при обрыве
//    запроса (req.signal) — очередь больше не клинит намертво.
//  - ?probe=1 — проверка готовности БЕЗ открытия диалога.
//
// 🆕 FIX «warm failed: picker response timeout» + «powershell exited, code: 1»:
//  - ПРОГРЕВ БОЛЬШЕ НЕ НА ИМПОРТЕ. Ран warmNativePortraitPicker() вызывался
//    top-level в routes/index.ts, т.е. во время построения графа модулей и
//    инициализации БД/библиотеки портретов. Event loop был занят синхронной
//    работой, READY из дочернего PowerShell не успевал прочитаться, и
//    watchdog ронял прогрев по таймауту, а resetChild() убивал процесс
//    (отсюда «exited, code: 1»). Теперь прогрев зовёт server.ts ПОСЛЕ serve(),
//    а сам прогрев ретраится с паузами и не считается фатальным.
//  - СКРИПТ ЧЕРЕЗ -EncodedCommand (UTF-16LE → base64): многострочный скрипт с
//    кириллицей больше не зависит от квотинга аргументов Windows/PowerShell.
//    Именно этот способ проверен диагностикой (READY за ~1.4 с).
//  - -NonInteractive + -ExecutionPolicy Bypass + $ProgressPreference =
//    SilentlyContinue: CLIXML-запись «Подготовка модулей к первому
//    использованию» больше не засоряет stderr дочернего процесса.
//  - READY логируется с фактической задержкой; сброс закрывает stdin и
//    помечает kill ожидаемым (в консоли нет пугающего «exited, code: 1»).
//  - unload/SIGINT убивают дочерний PowerShell — осиротевшие процессы не копятся.
//
// Тёплый процесс: один PowerShell с WinForms живёт при сервере; каждый вызов =
// строка в stdin → OpenFileDialog → строка ответа в stdout.
// Non-Windows → { unsupported:true } (клиент падает обратно на FS API).
// ============================================================================
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const enc = new TextEncoder();
const decStream = new TextDecoder();

// Первый запуск PowerShell после старта машины/обновления AV бывает медленным
// (холодный .NET + скан антивирусом). Прогрев щедрый и с ретраями; на клик
// пользователя процесс уже тёплый, там задержка ~1 с.
const WARM_TIMEOUT_MS = 45_000;
const OPEN_TIMEOUT_MS = 20_000;    // сколько ждём маркер OPEN (запуск диалога)
const PICK_TIMEOUT_MS = 5 * 60_000; // сколько ждём выбор пользователя
const WARM_RETRY_DELAYS_MS = [3_000, 10_000];

const WARM_SCRIPT = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}
Add-Type -AssemblyName System.Windows.Forms | Out-Null
Add-Type -AssemblyName System.Drawing | Out-Null
[System.Windows.Forms.Application]::EnableVisualStyles()
[Console]::Out.WriteLine('READY')
[Console]::Out.Flush()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $line = $line.Trim()
  if ($line -eq 'EXIT') { break }
  $owner = $null
  try {
    $dir = ''
    if ($line) { $dir = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($line)) }
    $d = New-Object System.Windows.Forms.OpenFileDialog
    $d.Title = 'Select portrait PNG'
    if ($dir -and (Test-Path -LiteralPath $dir)) { $d.InitialDirectory = $dir }
    $d.Filter = 'PNG portrait (*.png)|*.png'
    $d.Multiselect = $false
    $d.CheckFileExists = $true
    # КЛЮЧЕВОЙ FIX: owner должен быть НА ЭКРАНЕ. Диалог позиционируется
    # относительно owner; owner за экраном (-32000) уводил диалог за экран.
    # Центрируем невидимый 1x1 TopMost-owner на основном экране.
    $wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    $owner = New-Object System.Windows.Forms.Form
    $owner.TopMost = $true
    $owner.ShowInTaskbar = $false
    $owner.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
    $owner.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
    $owner.Location = New-Object System.Drawing.Point([int]($wa.X + $wa.Width / 2), [int]($wa.Y + $wa.Height / 2))
    $owner.Size = New-Object System.Drawing.Size(1, 1)
    $owner.Opacity = 0
    $owner.Show()
    $owner.Activate()
    [Console]::Out.WriteLine('OPEN')
    [Console]::Out.Flush()
    $res = $d.ShowDialog($owner)
    if ($res -eq [System.Windows.Forms.DialogResult]::OK) {
      $b64 = [System.Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($d.FileName))
      [Console]::Out.WriteLine('OK ' + $b64)
    } else {
      [Console]::Out.WriteLine('CANCEL')
    }
  } catch {
    $msg = [System.Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes([string]$_))
    [Console]::Out.WriteLine('ERR ' + $msg)
  } finally {
    if ($owner) { $owner.Close(); $owner.Dispose() }
  }
  [Console]::Out.Flush()
}
`;

let child: Deno.ChildProcess | null = null;
let stdin: WritableStreamDefaultWriter<Uint8Array> | null = null;
let stdoutReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
let buffer = "";
let starting: Promise<void> | null = null;
let inFlight = false;
let warmStarted = false;
let shutdownHookInstalled = false;

/** Kill'ы, инициированные нами (reset/abort/shutdown) — не «падение» в логе. */
const intentionalKills = new WeakSet<Deno.ChildProcess>();

function log(...args: unknown[]): void {
  console.log("[portrait-picker]", ...args);
}

function bytesToBase64(buf: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

function b64encode(s: string): string {
  return bytesToBase64(enc.encode(s));
}

function b64decode(s: string): string {
  const bin = atob(s);
  return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
}

/**
 * 🆕 PowerShell -EncodedCommand ждёт base64 UTF-16LE. Кодируем вручную:
 * charCodeAt даёт UTF-16 code units (суррогатные пары тоже раскладываются
 * корректно), каждый пишем двумя байтами little-endian.
 */
function encodePowerShellCommand(script: string): string {
  const u16 = new Uint8Array(script.length * 2);
  for (let i = 0; i < script.length; i++) {
    const code = script.charCodeAt(i);
    u16[i * 2] = code & 0xff;
    u16[i * 2 + 1] = (code >> 8) & 0xff;
  }
  return bytesToBase64(u16);
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(label)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

async function readLine(timeoutMs: number): Promise<string> {
  for (;;) {
    const idx = buffer.indexOf("\n");
    if (idx >= 0) {
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 1);
      return line.replace(/\r$/, "");
    }
    if (!stdoutReader) throw new Error("picker stdout closed");
    const { value, done } = await withTimeout(
      stdoutReader.read(),
      timeoutMs,
      "picker response timeout",
    );
    if (done) throw new Error("picker process exited");
    buffer += decStream.decode(value, { stream: true });
  }
}

function resetChild(): void {
  const c = child;
  const r = stdoutReader;
  const w = stdin;
  child = null;
  stdin = null;
  stdoutReader = null;
  buffer = "";
  try { r?.cancel().catch(() => {}); } catch { /* ignore */ }
  // 🆕 stdin закрываем явно — иначе writer держит pipe мёртвого процесса.
  try { w?.close().catch(() => {}); } catch { /* ignore */ }
  if (c) {
    intentionalKills.add(c);
    try { c.kill(); } catch { /* ignore */ }
  }
}

/** 🆕 Убиваем ребёнка при выходе сервера — PowerShell не остаётся сиротой. */
function installShutdownHook(): void {
  if (shutdownHookInstalled) return;
  shutdownHookInstalled = true;
  try {
    globalThis.addEventListener("unload", () => { resetChild(); });
  } catch { /* ignore */ }
  try {
    Deno.addSignalListener("SIGINT", () => {
      resetChild();
      Deno.exit(130);
    });
  } catch { /* SIGINT listener недоступен в этом окружении */ }
}

async function ensureChild(timeoutMs: number): Promise<void> {
  if (child && stdin && stdoutReader) return;
  if (starting) return starting;

  const task = (async () => {
    installShutdownHook();
    const t0 = Date.now();
    log("spawning warm powershell picker…");
    const cmd = new Deno.Command("powershell.exe", {
      args: [
        "-NoProfile",
        "-NonInteractive",
        "-STA",
        "-ExecutionPolicy", "Bypass",
        "-EncodedCommand", encodePowerShellCommand(WARM_SCRIPT),
      ],
      stdin: "piped",
      stdout: "piped",
      stderr: "piped",
    });
    const c = cmd.spawn();
    child = c;
    stdin = c.stdin.getWriter();
    stdoutReader = c.stdout.getReader();

    (async () => {
      const r = c.stderr.getReader();
      const d = new TextDecoder();
      for (;;) {
        const { value, done } = await r.read();
        if (done) break;
        const s = d.decode(value, { stream: true }).trim();
        if (s) console.error("[portrait-picker][powershell]", s);
      }
    })().catch(() => {});

    c.status
      .then((st) => {
        if (intentionalKills.has(c)) log("powershell stopped (server reset)");
        else log("powershell exited, code:", st.code);
        if (child === c) resetChild();
      })
      .catch(() => { if (child === c) resetChild(); });

    const ready = await readLine(timeoutMs);
    if (ready !== "READY") throw new Error("picker did not become ready: " + ready);
    log(`warm powershell picker READY (${Date.now() - t0} ms)`);
  })();

  starting = task;
  try {
    await task;
  } catch (err) {
    // 🆕 Состояние чистим здесь же: иначе полумёртвый child оставался бы
    // «готовым» для следующего ensureChild.
    resetChild();
    throw err;
  } finally {
    starting = null;
  }
}

/**
 * Прогрев, чтобы первый клик уже был быстрым.
 * 🆕 Вызывается ИЗ server.ts ПОСЛЕ старта HTTP (не на импорте модулей) и
 * ретраится: разовый медленный запуск PowerShell больше не оставляет пикер
 * «холодным» до первого клика.
 */
export function warmNativePortraitPicker(): void {
  if (Deno.build.os !== "windows") return;
  if (warmStarted) return;
  warmStarted = true;
  void (async () => {
    for (let attempt = 0; attempt <= WARM_RETRY_DELAYS_MS.length; attempt++) {
      try {
        await ensureChild(WARM_TIMEOUT_MS);
        return;
      } catch (err) {
        resetChild();
        const last = attempt === WARM_RETRY_DELAYS_MS.length;
        console.warn(
          `[portrait-picker] warm attempt ${attempt + 1} failed${last ? "" : " (retrying)"}:`,
          String(err),
        );
        if (last) {
          console.warn("[portrait-picker] warm gave up — the picker will start on demand.");
          return;
        }
        await new Promise((r) => setTimeout(r, WARM_RETRY_DELAYS_MS[attempt]));
      }
    }
  })();
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function handleNativePortraitPick(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const probe = url.searchParams.get("probe") === "1";

  if (Deno.build.os !== "windows") {
    return json({ success: true, unsupported: true, supported: false });
  }

  if (probe) {
    try {
      await ensureChild(WARM_TIMEOUT_MS);
      return json({ success: true, supported: true, probe: true });
    } catch (err) {
      resetChild();
      console.error("[portrait-picker] probe failed:", err);
      return json({ success: true, supported: false, probe: true, error: String(err) });
    }
  }

  if (inFlight) {
    return json(
      { success: false, busy: true, error: "A file dialog is already open — finish or cancel it first (it may be behind this window)." },
      409,
    );
  }

  inFlight = true;
  // Если клиент отвалился (timeout/закрыл вкладку) — убиваем зависший
  // PowerShell, чтобы не держать очередь и не плодить невидимые диалоги.
  const onAbort = () => { resetChild(); };
  req.signal.addEventListener("abort", onAbort);

  try {
    if (req.signal.aborted) return json({ success: true, canceled: true });
    await ensureChild(WARM_TIMEOUT_MS);
    if (req.signal.aborted) { resetChild(); return json({ success: true, canceled: true }); }

    log("pick requested, initial dir:", PORTRAITS_DIR);
    await stdin!.write(enc.encode(b64encode(PORTRAITS_DIR) + "\n"));

    // Первый ответ — маркер OPEN (диалог вызван). Если его нет — проблема
    // со stdin/запуском, а не с видимостью.
    let line = await withTimeout(
      readLine(OPEN_TIMEOUT_MS),
      OPEN_TIMEOUT_MS,
      "PowerShell did not start the dialog (OPEN marker missing)",
    );
    if (line === "OPEN") {
      log("dialog opened — waiting for user selection");
      line = await readLine(PICK_TIMEOUT_MS);
    }

    if (line === "CANCEL" || line === "") {
      log("pick canceled");
      return json({ success: true, canceled: true });
    }

    if (line.startsWith("OK ")) {
      const filePath = b64decode(line.slice(3));
      const bytes = await Deno.readFile(filePath);
      log("picked:", filePath, `(${bytes.length} bytes)`);
      return json({
        success: true,
        canceled: false,
        filePath,
        fileName: filePath.split(/[\\/]/).pop() || "portrait.png",
        base64: bytesToBase64(bytes),
      });
    }

    if (line.startsWith("ERR ")) throw new Error(b64decode(line.slice(4)));
    throw new Error("Unexpected picker response: " + line);
  } catch (err) {
    resetChild();
    console.error("[portrait-picker] pick failed:", err);
    return json({ success: false, error: String(err) }, 500);
  } finally {
    inFlight = false;
    req.signal.removeEventListener("abort", onAbort);
  }
}