// ============================================================================
// Страница /#/portraits + реэкспорт компонента для пикера замены портрета.
// Вся логика разнесена по ./portrait-manager/* — этот файл сохраняет старые
// точки импорта (main.tsx: default; PortraitPickerDialog: { PortraitManager }).
// ============================================================================
import { PortraitManager } from "./portrait-manager/portrait-manager";

export { PortraitManager };
export type { PortraitManagerProps, PortraitSelectionTarget } from "./portrait-manager/types";

export default function PortraitManagerPage() {
  return <PortraitManager />;
}