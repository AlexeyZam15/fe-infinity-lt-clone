// ============================================================================
// Типы менеджера портретов (страница + пикер + досье-форма)
// ============================================================================

export interface PortraitMeta {
  originalName: string;
  gender: "male" | "female";
  age: "child" | "young adult" | "mature adult" | "elderly";
  hairColor: string;
  /** 🆕 Стрижка/причёска отдельно от цвета (2–6 слов; "bald" / "covered"). */
  hairstyle?: string;
  eyeColor: string;
  vibe: string;
  clothing: string;
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
  species?: string;
  skinColor?: string;
  facialExpression?: string;
  distinctiveFeatures?: string;
  headgear?: string;
  facialHair?: string;
  accessories?: string;
  staticPortrait?: boolean;
}

export interface PortraitEntry {
  metadata: PortraitMeta;
  hasImage: boolean;
  hasVector: boolean;
  inTsSource: boolean;
  inCheckpoint: boolean;
  addedAt?: string | null;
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
  staticPortrait?: boolean;
  warnings?: string[];
  imageMtimeMs?: number | null;
  note?: string;
  error?: string;
}

/** 🆕 Откуда взялись offsets: точная копия / резкий минимум слота / кожная маска / канон. */
export type OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical";

/** 🆕 Источник offsets в ответе Fill JSON (сервер — единственный источник правды). */
export type FillJsonOffsetsSource = "auto-frame" | "fallback" | "static";

export interface AutoFrameResponse {
  success: boolean;
  blinkingOffset?: [number, number];
  smilingOffset?: [number, number];
  staticPortrait?: boolean;
  /** 🆕 Диагностика детекта. */
  blinkSource?: OffsetSource;
  mouthSource?: OffsetSource;
  notes?: string[];
  error?: string;
}

export interface FillJsonResponse {
  success: boolean;
  metadata?: PortraitMeta;
  filled?: string[];
  atlas?: boolean;
  staticPortrait?: boolean;
  width?: number;
  height?: number;
  imageCount?: number;
  /** 🆕 Дубль offsets на верхнем уровне + источник. */
  blinkingOffset?: [number, number];
  smilingOffset?: [number, number];
  offsetsSource?: FillJsonOffsetsSource;
  note?: string;
  warnings?: string[];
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
  /** 🆕 Стрижка/причёска (пустая строка = не задана). */
  hairstyle: string;
  eyeColor: string;
  facialExpression: string;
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
  picking: boolean;
  hasImageBase64: boolean;
  autoFraming: boolean;
  autoFrame: () => void;
  fillJson: () => void;
  fillingJson: boolean;
  jsonFillToken: number;
  jsonFillNote: string | null;
  submit: () => void;
  submitting: boolean;
  cancel: () => void;
  pickImage: () => void;
  onFile: (file: File) => void;
  onPreviewError: () => void;
}