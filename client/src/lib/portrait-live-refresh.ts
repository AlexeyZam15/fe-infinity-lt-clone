// ============================================================================
// Живое обновление портретов без перезагрузки страницы.
//
// Проблема: CharactersPanel/модалки ставят ?v=sessionVersion один раз при
// монтировании. Замена PNG в Portrait Manager меняет файл на диске, но React
// об этом не знает — URL не меняется, браузер показывает старую картинку.
//
// Решение (не требует правок компонентов-потребителей):
//   1. api-call после успешного POST /portrait-manager/{add,update,delete,assign}
//      публикует событие в этой шине;
//   2. BroadcastChannel разносит его по всем вкладкам того же origin;
//   3. поллинг GET /portrait-library-version ловит правки из других процессов
//      (CLI-синк, Electron, другой браузер) и изменения копий внутри *.ltproj;
//   4. шина проставляет новый ?v= всем <img src*="/portraits/"> в DOM, включая
//      те, что смонтируются позже (MutationObserver).
//
// React не переписывает src, пока проп не изменился, поэтому DOM-правка живёт
// до следующего собственного bump'а компонента (он новее — назад не откатываем).
//
// Ручной триггер из консоли: window.__refreshPortraits()
// ============================================================================

const SERVER_URL = "http://localhost:8000";
const POLL_MS = 5000;
const APPLY_DEBOUNCE_MS = 300;
const CHANNEL_NAME = "portrait-library";
const EVENT_NAME = "portrait-library-changed";
const PORTRAITS_RE = /\/portraits\//i;

let installed = false;
let targetVersion = 0;   // версия, которую нужно проставить в DOM
let serverVersion = 0;   // базовая линия для ?since= (mtime с сервера)
let applyTimer: number | undefined;
let channel: BroadcastChannel | null = null;
let observer: MutationObserver | null = null;
let polling = false;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

/** Подменяет ?v= у одной картинки, если её версия старее целевой. */
function bumpImg(img: HTMLImageElement, version: number): void {
  if (!img || img.tagName !== "IMG") return;
  const src = img.getAttribute("src");
  if (!src || !PORTRAITS_RE.test(src)) return;
  if (src.startsWith("data:") || src.startsWith("blob:")) return;

  const q = src.indexOf("?");
  const base = q >= 0 ? src.slice(0, q) : src;
  const params = new URLSearchParams(q >= 0 ? src.slice(q + 1) : "");
  const current = Number(params.get("v") ?? "0");
  if (Number.isFinite(current) && current >= version) return;

  params.set("v", String(version));
  // base не трогаем — имена с { } [ ] пробелами остаются как есть
  img.setAttribute("src", `${base}?${params.toString()}`);
}

function applyToDom(version: number): void {
  if (!isBrowser() || version <= 0) return;
  const imgs = document.querySelectorAll("img");
  for (let i = 0; i < imgs.length; i++) bumpImg(imgs[i] as HTMLImageElement, version);
}

function scheduleApply(): void {
  if (!isBrowser()) return;
  window.clearTimeout(applyTimer);
  applyTimer = window.setTimeout(() => applyToDom(targetVersion), APPLY_DEBOUNCE_MS);
}

function raise(version: number): void {
  if (!Number.isFinite(version) || version <= targetVersion) return;
  targetVersion = version;
  serverVersion = Math.max(serverVersion, version);
  scheduleApply();
}

/**
 * Публикует «библиотека портретов изменилась».
 * Вызывается из api-call после успешной мутации; можно дёрнуть и вручную.
 */
export function notifyPortraitsChanged(names?: string[]): void {
  if (!isBrowser()) return;
  const version = Math.max(Date.now(), targetVersion + 1);
  targetVersion = version;
  serverVersion = Math.max(serverVersion, version);
  scheduleApply();
  try {
    channel?.postMessage({ version, names: names ?? [] });
  } catch { /* канал закрыт — не критично */ }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { version, names: names ?? [] } }));
}

/** Поллинг версии библиотеки: ловит правки, сделанные вне этой вкладки/процесса. */
async function poll(): Promise<void> {
  if (polling || !isBrowser()) return;
  if (document.visibilityState !== "visible") return;
  polling = true;
  try {
    const res = await fetch(`${SERVER_URL}/portrait-library-version?since=${serverVersion}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      success?: boolean;
      version?: number;
      changed?: string[];
    };
    if (!data?.success || typeof data.version !== "number") return;

    const first = serverVersion === 0;
    serverVersion = Math.max(serverVersion, data.version);
    if (first) return; // только базовая линия — при загрузке ничего не перерисовываем

    if (Array.isArray(data.changed) && data.changed.length > 0) {
      targetVersion = Math.max(targetVersion, data.version, Date.now());
      scheduleApply();
    }
  } catch {
    /* сервер недоступен — молча ждём следующего тика */
  } finally {
    polling = false;
  }
}

/** Идемпотентная установка шины. Вызывается при импорте api-call. */
export function installPortraitLiveRefresh(): void {
  if (installed || !isBrowser()) return;
  installed = true;

  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (e: MessageEvent) => {
      const v = Number((e.data as { version?: number } | null)?.version);
      if (Number.isFinite(v)) raise(v);
    };
  } catch {
    channel = null;
  }

  window.addEventListener(EVENT_NAME, ((e: CustomEvent<{ version?: number }>) => {
    const v = Number(e.detail?.version);
    raise(Number.isFinite(v) && v > 0 ? v : Date.now());
  }) as EventListener);

  observer = new MutationObserver((records) => {
    if (targetVersion <= 0) return;
    for (const r of records) {
      if (r.type === "attributes") {
        bumpImg(r.target as HTMLImageElement, targetVersion);
        continue;
      }
      r.addedNodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        if (node.tagName === "IMG") {
          bumpImg(node as HTMLImageElement, targetVersion);
        } else {
          const inner = node.querySelectorAll("img");
          for (let i = 0; i < inner.length; i++) bumpImg(inner[i] as HTMLImageElement, targetVersion);
        }
      });
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["src"],
  });

  window.setInterval(() => { void poll(); }, POLL_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void poll();
  });
  window.addEventListener("focus", () => { void poll(); });

  (window as unknown as Record<string, unknown>).__refreshPortraits = () => notifyPortraitsChanged();

  void poll();
}