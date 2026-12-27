import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PortraitManager } from "@/routes/portrait-manager-page";

// ============================================================================
// 🆕 Пикер назначения портрета = САМ менеджер портретов (/#/portraits) в диалоге.
// Все фильтры, сортировки, досье, Edit/Add — те же, что на странице.
// Режим selection добавляет: баннер, ✓ на карточке (быстрый assign),
// «Use this portrait» в досье и подсветку текущего портрета.
// Открывается кнопкой «Assign portrait» в карточке персонажа — она доступна
// всегда, в том числе когда портрета у персонажа ещё нет.
// ============================================================================

interface PortraitPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unitNid: string;
  unitName: string;
  gameNid: string;
  directory: string;
  currentPortraitNid?: string;
  onAssigned: (portraitNid: string) => void;
}

const SCROLL_CLS =
  "[scrollbar-width:thin] [scrollbar-color:var(--color-border)_transparent] " +
  "[&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar]:h-2 " +
  "[&::-webkit-scrollbar-track]:bg-transparent " +
  "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border " +
  "[&::-webkit-scrollbar-thumb:hover]:bg-primary/60";

export default function PortraitPickerDialog({
  open,
  onOpenChange,
  unitNid,
  unitName,
  gameNid,
  directory,
  currentPortraitNid,
  onAssigned,
}: PortraitPickerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`sm:max-w-6xl max-h-[92vh] overflow-y-auto p-0 ${SCROLL_CLS}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Заголовок для a11y; видимая шапка — внутри самого менеджера */}
        <DialogHeader className="sr-only">
          <DialogTitle>Assign portrait — {unitName}</DialogTitle>
          <DialogDescription>
            Portrait library with filters and sorting. Pick a portrait and press “Use this portrait”.
          </DialogDescription>
        </DialogHeader>
        {/* Монтируем только при открытии: свежий список + сброс состояния при каждом заходе */}
        {open && (
          <PortraitManager
            embedded
            selection={{
              unitNid,
              unitName,
              gameNid,
              directory,
              currentPortraitNid,
              onAssigned,
              onCancel: () => onOpenChange(false),
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}