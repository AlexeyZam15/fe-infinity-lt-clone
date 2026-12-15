import { useEffect, useRef, useState } from "react";
import { Check, Eye, ImageIcon, Loader2, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { hasIssues } from "../helpers";
import type { PortraitEntry } from "../types";

interface PortraitCardProps {
  entry: PortraitEntry;
  imgSrc: string;
  imgFailed: boolean;
  onImgError: () => void;
  onInspect: () => void;
  // 🆕 Быстрый вход в режим редактирования (карандаш по ховеру, слева от корзины)
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
  isCurrent: boolean;
  // 🆕 только что назначен — короткая изумрудная подсветка вместо обычной current
  justAssigned?: boolean;
  // Режим выбора: быстрая замена ✓ на карточке
  selection?: {
    unitName: string;
    busy: boolean;      // любой assign в полёте
    assigning: boolean; // именно этот портрет назначается
    onAssign: () => void;
  };
}

// 🆕 Транзиентные сбои загрузки (сервер занят/рестарт/сеть) не должны оставлять
// карточку с иконкой-заглушкой: несколько попыток с backoff, потом onImgError.
const MAX_IMG_RETRIES = 3;

export default function PortraitCard({
  entry,
  imgSrc,
  imgFailed,
  onImgError,
  onInspect,
  onEdit,
  onDelete,
  deleting,
  isCurrent,
  justAssigned = false,
  selection,
}: PortraitCardProps) {
  const m = entry.metadata;
  const [src, setSrc] = useState(imgSrc);
  const attemptRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    window.clearTimeout(timerRef.current);
    attemptRef.current = 0;
    setSrc(imgSrc);
  }, [imgSrc]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const handleImgError = () => {
    if (attemptRef.current >= MAX_IMG_RETRIES) {
      onImgError();
      return;
    }
    attemptRef.current += 1;
    const attempt = attemptRef.current;
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setSrc(`${imgSrc}${imgSrc.includes("?") ? "&" : "?"}r=${attempt}-${Date.now()}`);
    }, 350 * attempt);
  };

  // Одно кольцо за раз — иначе два ring-color utility конфликтуют по CSS-порядку.
  const ringCls = justAssigned
    ? "border-emerald-500 ring-2 ring-emerald-400/80"
    : isCurrent
      ? "border-primary ring-2 ring-primary/50"
      : "";

  return (
    <Card className={`group relative overflow-hidden transition-colors hover:border-primary/60 ${ringCls}`}>
      <CardContent className="p-2">
        <button
          type="button"
          onClick={onInspect}
          className="block w-full rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={`Inspect ${m.originalName}`}
        >
          <div className="relative flex h-24 items-end justify-center overflow-hidden rounded bg-muted/40">
            {entry.hasImage && !imgFailed ? (
              <img
                src={src}
                alt={m.originalName}
                className="max-h-24 object-contain [image-rendering:pixelated] transition-transform duration-200 group-hover:scale-105"
                loading="lazy"
                onError={handleImgError}
              />
            ) : (
              <ImageIcon className="h-8 w-8 self-center text-muted-foreground/50" />
            )}
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/50 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
              <Eye className="h-5 w-5 text-primary" />
            </span>
          </div>
          <div className="mt-1 truncate text-xs font-medium" title={m.originalName}>{m.originalName}</div>
          <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-muted-foreground">
            {isCurrent && (
              <span className={`rounded px-1 font-bold ${justAssigned ? "bg-emerald-500 text-white" : "bg-primary text-primary-foreground"}`}>
                {justAssigned ? "assigned ✓" : "current"}
              </span>
            )}
            <span className="rounded bg-muted px-1">{m.gender}</span>
            <span className="rounded bg-muted px-1">{m.age}</span>
            {m.species && (
              <span className="rounded bg-amber-500/20 px-1 text-amber-700 dark:text-amber-400">{m.species}</span>
            )}
            {m.staticPortrait && (
              <span
                className="rounded bg-sky-500/20 px-1 text-sky-700 dark:text-sky-400"
                title="Static portrait — used as-is, no blink/talk frames"
              >
                static
              </span>
            )}
          </div>
          {hasIssues(entry) && (
            <div className="mt-1 text-[10px] text-destructive">
              {!entry.hasImage && "no image "}
              {!entry.hasVector && "no vector "}
              {!entry.inTsSource && "not in TS source"}
            </div>
          )}
        </button>

        {selection && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute left-1 top-1 z-10 h-7 w-7 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-500 dark:text-emerald-400"
            disabled={!entry.hasImage || selection.busy || isCurrent}
            onClick={selection.onAssign}
            title={isCurrent ? `Already the current portrait of ${selection.unitName}` : `Use for ${selection.unitName}`}
          >
            {selection.assigning
              ? <Loader2 className="h-4 w-4 animate-spin" />
              : <Check className="h-4 w-4" />}
          </Button>
        )}

        {/* 🆕 Карандаш: по ховеру, слева от корзины — сразу режим редактирования */}
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-9 top-1 z-10 h-7 w-7 text-muted-foreground opacity-0 transition-opacity hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
          onClick={onEdit}
          title="Edit portrait"
        >
          <Pencil className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="absolute right-1 top-1 z-10 h-7 w-7 text-muted-foreground hover:text-destructive"
          disabled={deleting}
          onClick={onDelete}
          title="Delete portrait"
        >
          {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        </Button>
      </CardContent>
    </Card>
  );
}