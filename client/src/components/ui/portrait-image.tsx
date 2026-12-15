import { useEffect, useState } from "react";
import { User } from "lucide-react";

interface PortraitImageProps {
  url: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  onError?: () => void;
  showFallback?: boolean;
}

/**
 * Компонент для отображения портрета.
 *
 * 🔧 После переноса обрезки на сервер (get-portrait.ts), этот компонент
 * просто отображает готовый single-frame PNG без всяких CSS-трюков.
 *
 * 🆕 Статичные портреты (размер ≠ 128×112) сервер отдаёт целиком, поэтому их
 * пропорции могут отличаться от 96×80. Для стандартных кадров (96×80 портрет,
 * 80×72 иконка класса) сохраняем object-cover как раньше, для всего остального
 * переключаемся на object-contain — лицо вписывается целиком, без обрезки.
 *
 * Больше не использует usePortraitFrame хук — HEAD-запросы для получения
 * размеров фрейма были ненадёжными из-за браузерного кэша.
 */
export default function PortraitImage({
  url,
  alt,
  className = "",
  containerClassName = "",
  onError,
  showFallback = true,
}: PortraitImageProps) {
  const [fit, setFit] = useState<"cover" | "contain">("cover");

  useEffect(() => { setFit("cover"); }, [url]);

  if (!url) {
    if (showFallback) {
      return (
        <div
          className={`w-full h-full flex items-center justify-center bg-muted text-muted-foreground ${containerClassName}`}
        >
          <User className="h-1/2 w-1/2 opacity-40" />
        </div>
      );
    }
    return null;
  }

  return (
    <div className={`relative overflow-hidden ${containerClassName}`}>
      <img
        src={url}
        alt={alt}
        className={`w-full h-full ${fit === "contain" ? "object-contain" : "object-cover"} ${className}`}
        onLoad={(e) => {
          const w = e.currentTarget.naturalWidth;
          const h = e.currentTarget.naturalHeight;
          const standardFrame = (w === 96 && h === 80) || (w === 80 && h === 72);
          setFit(standardFrame ? "cover" : "contain");
        }}
        onError={(e) => {
          if (onError) onError();
          else (e.currentTarget as HTMLImageElement).style.display = "none";
        }}
      />
    </div>
  );
}