// Выбор PNG: OS-диалог ВСЕГДА стартует в папке портретов.
//  1) Electron → нативный dialog:open-portrait (defaultPath = portraits).
//  2) Браузер на Windows → локальный сервер поднимает OpenFileDialog с
//     InitialDirectory = portraits (сервер на той же машине).
//  3) Fallback (не-Windows / серверный путь недоступен) → File System Access
//     API или скрытый <input type=file>.
//
// Ошибки серверного пути НЕ глотаются — бросаются наверх, менеджер показывает
// их в status-alert. probeServerPortraitPicker() заранее проверяет серверный
// путь. Скрытый input не висит вечно, если браузер заблокировал диалог.
//
// 🆕 PROBE_TIMEOUT_MS поднят до 50 с: серверный прогрев PowerShell теперь
// ждёт READY до 45 с (первый запуск после старта машины бывает медленным).
// Прежние 25 с обрывали probe раньше, чем сервер успевал ответить, и клиент
// молча оставался в «unknown».
import { getApiBase } from "@/lib/unit-display";

export const PORTRAITS_DIR_HINT =
  "C:\\fe-infinity-lt-clone\\fe-infinity-lt\\server\\assets\\portraits";

const BACKEND = "http://localhost:8000";
const NATIVE_CHANNEL = "dialog:open-portrait";
const SERVER_PICK_TIMEOUT_MS = 3 * 60 * 1000;
const PROBE_TIMEOUT_MS = 50 * 1000;

function origin(): string {
  return getApiBase() || BACKEND;
}

interface NativePick {
  canceled?: boolean;
  unsupported?: boolean;
  busy?: boolean;
  supported?: boolean;
  success?: boolean;
  error?: string;
  filePath?: string;
  fileName?: string;
  base64?: string;
}

interface ElectronBridge { ipcRenderer?: { invoke: (c: string, p?: unknown) => Promise<unknown> } }

function bridge(): ElectronBridge | null {
  const w = window as unknown as { electron?: ElectronBridge };
  return w.electron?.ipcRenderer ? w.electron : null;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout")), ms);
    p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
}

function toFile(data: NativePick): File | null {
  if (data.canceled) return null;
  if (!data.base64) return null;
  const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
  return new File([bytes], data.fileName || "portrait.png", { type: "image/png" });
}

async function pickElectron(): Promise<File | null | undefined> {
  const b = bridge();
  if (!b?.ipcRenderer) return undefined;
  try {
    const r = (await withTimeout(
      b.ipcRenderer.invoke(NATIVE_CHANNEL, { defaultPath: PORTRAITS_DIR_HINT }),
      120000,
    )) as NativePick | null;
    if (!r) return null;
    return toFile(r);
  } catch {
    return undefined;
  }
}

// ============================================================================
// Probe серверного пути (без открытия диалога).
// ============================================================================
let serverSupport: "unknown" | "yes" | "no" = "unknown";
let probing = false;

export function probeServerPortraitPicker(): void {
  if (bridge()) return;
  if (serverSupport !== "unknown" || probing) return;
  probing = true;
  (async () => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS);
      let res: Response;
      try {
        res = await fetch(`${origin()}/portrait-manager/pick-file?probe=1`, {
          method: "POST",
          signal: ctrl.signal,
        });
      } finally {
        clearTimeout(t);
      }
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as NativePick | null;
      if (!data) return;
      if (data.unsupported) {
        serverSupport = "no";
      } else if (data.supported === true) {
        serverSupport = "yes";
      } else if (data.supported === false) {
        serverSupport = "no";
        if (data.error) console.warn("[portrait-picker] server picker unavailable:", data.error);
      }
    } catch (err) {
      // Сеть моргнула / прогрев ещё идёт — оставляем unknown: клик по
      // «Choose PNG» всё равно попробует серверный путь.
      console.warn("[portrait-picker] probe failed (will try on click):", err);
    } finally {
      probing = false;
    }
  })();
}

async function pickServer(): Promise<File | null | undefined> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), SERVER_PICK_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${origin()}/portrait-manager/pick-file`, {
      method: "POST",
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new Error(`Server file dialog unreachable: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    clearTimeout(t);
  }

  if (res.status === 404) {
    serverSupport = "no";
    return undefined;
  }

  const data = (await res.json().catch(() => null)) as NativePick | null;
  if (!data) throw new Error(`Server file dialog returned invalid response (HTTP ${res.status})`);

  if (data.unsupported) {
    serverSupport = "no";
    return undefined;
  }

  if (!res.ok || !data.success) {
    const err = new Error(data.error || `Server file dialog failed (HTTP ${res.status})`) as Error & { busy?: boolean };
    err.busy = data.busy === true;
    throw err;
  }

  return toFile(data);
}

// ============================================================================
// Браузерный fallback: FS API → скрытый input. Требует свежего user activation.
// ============================================================================
interface FsHandle { kind: string; queryPermission?: (o?: { mode?: string }) => Promise<PermissionState>; requestPermission?: (o?: { mode?: string }) => Promise<PermissionState> }
interface FsFileHandle extends FsHandle { getFile: () => Promise<File> }
interface FsWin { showOpenFilePicker?: (o?: { multiple?: boolean; types?: { accept: Record<string, string[]> }[]; startIn?: FsHandle | string }) => Promise<FsFileHandle[]> }

async function pickFs(): Promise<File | null> {
  const w = window as unknown as FsWin;
  if (w.showOpenFilePicker) {
    try {
      const [h] = await w.showOpenFilePicker({
        multiple: false,
        types: [{ accept: { "image/png": [".png"] } }],
        startIn: "pictures",
      });
      if (h) return await h.getFile();
      return null;
    } catch (e) {
      if ((e as DOMException)?.name === "AbortError") return null;
    }
  }
  return pickHiddenInput();
}

function pickHiddenInput(): Promise<File | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,.png";
    input.style.display = "none";
    document.body.appendChild(input);

    let done = false;
    let focusLost = false;
    let blockTimer = 0;

    const finish = (f: File | null, err?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(blockTimer);
      window.removeEventListener("focus", onFocus);
      input.remove();
      if (err) reject(err);
      else resolve(f);
    };

    const onFocus = () => {
      focusLost = true;
      setTimeout(() => finish(input.files?.[0] ?? null), 600);
    };

    input.addEventListener("change", () => finish(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => finish(null), { once: true });
    window.addEventListener("focus", onFocus);

    blockTimer = window.setTimeout(() => {
      if (!focusLost && document.hasFocus() && !input.files?.length) {
        finish(null, new Error(
          "Browser blocked the file dialog (user activation expired). Click «Choose PNG» again, or drag & drop a PNG onto the preview area.",
        ));
      }
    }, 1500);

    input.click();
  });
}

export async function pickPortraitPng(): Promise<File | null> {
  const e = await pickElectron();
  if (e !== undefined) return e;

  if (serverSupport !== "no") {
    try {
      const s = await pickServer();
      if (s !== undefined) return s;
    } catch (err) {
      if ((err as Error & { busy?: boolean }).busy) throw err;
      try {
        return await pickFs();
      } catch {
        throw err;
      }
    }
  }
  return pickFs();
}

export async function choosePortraitsFolder(): Promise<boolean> {
  return false;
}

export async function hasStoredPortraitsFolder(): Promise<boolean> {
  return false;
}