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
// Тёплый процесс: один PowerShell с WinForms живёт при сервере; каждый вызов =
// строка в stdin → OpenFileDialog → строка ответа в stdout.
// Non-Windows → { unsupported:true } (клиент падает обратно на FS API).
// ============================================================================
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const enc = new TextEncoder();
const decStream = new TextDecoder();

const WARM_TIMEOUT_MS = 30_000;
const OPEN_TIMEOUT_MS = 20_000;   // сколько ждём маркер OPEN (запуск диалога)
const PICK_TIMEOUT_MS = 5 * 60_000; // сколько ждём выбор пользователя

const WARM_SCRIPT = `
$ErrorActionPreference = 'Stop'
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
  child = null;
  stdin = null;
  stdoutReader = null;
  buffer = "";
  try { r?.cancel().catch(() => {}); } catch { /* ignore */ }
  try { c?.kill(); } catch { /* ignore */ }
}

async function ensureChild(timeoutMs: number): Promise<void> {
  if (child && stdin && stdoutReader) return;
  if (starting) return starting;
  starting = (async () => {
    log("spawning warm powershell picker…");
    const cmd = new Deno.Command("powershell.exe", {
      args: ["-NoProfile", "-STA", "-Command", WARM_SCRIPT],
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
      .then((st) => { log("powershell exited, code:", st.code); if (child === c) resetChild(); })
      .catch(() => { if (child === c) resetChild(); });
    const ready = await readLine(timeoutMs);
    if (ready !== "READY") throw new Error("picker did not become ready: " + ready);
    log("warm powershell picker READY");
  })();
  try {
    await starting;
  } finally {
    starting = null;
  }
}

/** Прогрев при старте сервера, чтобы первый клик уже был быстрым. */
export function warmNativePortraitPicker(): void {
  if (Deno.build.os !== "windows") return;
  ensureChild(WARM_TIMEOUT_MS).catch((err) => {
    console.warn("[portrait-picker] warm failed (will retry on demand):", String(err));
    resetChild();
  });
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
    await ensureChild(WARM_TIMEOUT_MS);
    log("pick requested, initial dir:", PORTRAITS_DIR);
    await stdin!.write(enc.encode(b64encode(PORTRAITS_DIR) + "\n"));

    // Первый ответ — маркер OPEN (диалог вызван). Если его нет — проблема
    // со stdin/запуском, а не с видимостью.
    let line = await withTimeout(readLine(OPEN_TIMEOUT_MS), OPEN_TIMEOUT_MS, "PowerShell did not start the dialog (OPEN marker missing)");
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