import type { FormState, PortraitMeta, SortKey } from "./types";

export const VALID_SORTS: SortKey[] = [
  "name-asc", "name-desc", "gender", "age", "species", "date-desc", "date-asc",
];

export const AGE_ORDER: Record<PortraitMeta["age"], number> = {
  "child": 0,
  "young adult": 1,
  "mature adult": 2,
  "elderly": 3,
};

export const VIEW_STORAGE_KEY = "portrait-manager-view-v1";

// Прямой origin бэкенда для fetch'ей МИМО Vite-proxy.
// В dev относительный /portrait-manager/image не проксируется Vite'ом и получает
// SPA-fallback (index.html, 200) → data:URL из HTML = битая картинка.
// apiCall всегда ходит напрямую в http://localhost:8000 (CORS открыт).
export const BACKEND_ORIGIN = "http://localhost:8000";

// Нативный select: фон ОБЯЗАТЕЛЬНО непрозрачный, а <option> красим переменными
// темы — иначе Windows рисует попап белым, а текст наследуется светлый.
export const SELECT_CLS =
  "h-9 rounded-md border border-input bg-background px-3 text-sm [&>option]:bg-popover [&>option]:text-popover-foreground";

// Компактный select для строк-инпутов внутри досье
export const SELECT_SM_CLS =
  "h-8 w-full rounded-md border border-input bg-background px-2 text-sm [&>option]:bg-popover [&>option]:text-popover-foreground";

// Скроллбары в палитре приложения, а не системные.
export const SCROLL_CLS =
  "[scrollbar-width:thin] [scrollbar-color:var(--color-border)_transparent] " +
  "[&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar]:h-2 " +
  "[&::-webkit-scrollbar-track]:bg-transparent " +
  "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border " +
  "[&::-webkit-scrollbar-thumb:hover]:bg-primary/60";

export const EMPTY_FORM: FormState = {
  originalName: "",
  gender: "male",
  age: "young adult",
  species: "",
  skinColor: "",
  hairColor: "",
  hairstyle: "",
  eyeColor: "",
  facialExpression: "",
  vibe: "",
  clothing: "",
  distinctiveFeatures: "",
  headgear: "",
  facialHair: "",
  accessories: "",
  // Дефолты = фолбэки сборщика атласа (Раунд 222): глаза (24,24), рот (24,40).
  // После Build atlas / авто-генерации перезаписываются окнами по перекраске.
  blinkX: "24",
  blinkY: "24",
  smileX: "24",
  smileY: "40",
};