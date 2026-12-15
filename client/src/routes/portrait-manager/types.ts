// ============================================================================
// Типы менеджера портретов (страница + пикер + досье-форма)
// ============================================================================

export interface PortraitMeta {
  originalName: string;
  gender: "male" | "female";
  age: "child" | "young adult" | "mature adult" | "elderly";
  hairColor: string;
  eyeColor: string;
  vibe: string;
  clothing: string;
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
  species?: string;
  skinColor?: string;
  distinctiveFeatures?: string;
  headgear?: string;
  facialHair?: string;
  accessories?: string;
  // 🆕 Выводится сервером из размера PNG: всё, что не атлас 128×112 —
  // статичный портрет (используется как есть, без blink/talk). Только чтение:
  // в форме не редактируется, на сервер не отправляется.
  staticPortrait?: boolean;
}

export interface PortraitEntry {
  metadata: PortraitMeta;
  hasImage: boolean;
  hasVector: boolean;
  inTsSource: boolean;
  inCheckpoint: boolean;
  addedAt?: string | null;
  // 🆕 mtime библиотечного PNG — точечный cache-bust вместо общего listVersion
  imageMtimeMs?: number | null;
}

export interface ListResponse {
  success: boolean;
  portraits: PortraitEntry[];
  error?: string;
}

export interface AddResponse {
  success: boolean;
  vectorId?: string;
  portrait?: PortraitMeta;
  width?: number;
  height?: number;
  // 🆕 сервер подтверждает, что портрет сохранён как статичный
  staticPortrait?: boolean;
  warnings?: string[];
  // 🆕 mtime свежезаписанного PNG
  imageMtimeMs?: number | null;
  note?: string;
  error?: string;
}

export interface AutoFrameResponse {
  success: boolean;
  blinkingOffset?: [number, number];
  smilingOffset?: [number, number];
  staticPortrait?: boolean;
  error?: string;
}

export interface AssignResponse {
  success: boolean;
  portraitNid?: string;
  gameUpdated?: boolean;
  error?: string;
}

export interface FormState {
  originalName: string;
  gender: "male" | "female";
  age: PortraitMeta["age"];
  species: string;
  skinColor: string;
  hairColor: string;
  eyeColor: string;
  vibe: string;
  clothing: string;
  distinctiveFeatures: string;
  headgear: string;
  facialHair: string;
  accessories: string;
  blinkX: string;
  blinkY: string;
  smileX: string;
  smileY: string;
}

export interface SavedView {
  search?: string;
  genderFilter?: GenderFilter;
  ageFilter?: AgeFilter;
  speciesFilter?: string;
  issuesOnly?: boolean;
  sortKey?: SortKey;
}

export type GenderFilter = "all" | "male" | "female";
export type AgeFilter = "all" | PortraitMeta["age"];

export type SortKey =
  | "name-asc" | "name-desc" | "gender" | "age" | "species"
  | "date-desc" | "date-asc";

export type EditorMode = "edit" | "new" | null;

export interface ImageDims {
  w: number;
  h: number;
}

export interface StatusMessage {
  kind: "success" | "error";
  title: string;
  text?: string;
}

export interface PortraitSelectionTarget {
  unitNid: string;
  unitName: string;
  gameNid: string;
  directory: string;
  currentPortraitNid?: string;
  onAssigned: (portraitNid: string) => void;
  onCancel?: () => void;
}

export interface PortraitManagerProps {
  selection?: PortraitSelectionTarget;
  embedded?: boolean;
}

// ============================================================================
// API редактора, который досье получает от менеджера
// ============================================================================
export interface DossierEditorApi {
  form: FormState;
  set: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  jsonText: string;
  setJsonText: (v: string) => void;
  applyJson: () => void;
  previewUrl: string | null;
  dims: ImageDims | null;
  setDims: (d: ImageDims | null) => void;
  loadingImage: boolean;
  // 🆕 OS-диалог выбора PNG в полёте (досье показывает спиннер и не кликает повторно)
  picking: boolean;
  hasImageBase64: boolean;
  autoFraming: boolean;
  autoFrame: () => void;
  submit: () => void;
  submitting: boolean;
  cancel: () => void;
  pickImage: () => void;
  onFile: (file: File) => void;
  onPreviewError: () => void;
}