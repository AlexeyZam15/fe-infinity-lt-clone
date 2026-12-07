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
        className={`w-full h-full object-cover ${className}`}
        onError={(e) => {
          if (onError) onError();
          else (e.currentTarget as HTMLImageElement).style.display = "none";
        }}
      />
    </div>
  );
}