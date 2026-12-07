import { useState, useEffect } from "react";

interface PortraitFrameInfo {
  frameWidth: number;
  frameHeight: number;
  framesCount: number;
  loaded: boolean;
}

/**
 * Хук для получения размеров фрейма портрета через HEAD-запрос.
 * Сервер отдаёт HTTP-заголовки X-Portrait-Frame-* с размерами.
 */
export function usePortraitFrame(portraitUrl: string | null): PortraitFrameInfo {
  const [info, setInfo] = useState<PortraitFrameInfo>({
    frameWidth: 0,
    frameHeight: 0,
    framesCount: 1,
    loaded: false,
  });

  useEffect(() => {
    if (!portraitUrl) {
      setInfo({ frameWidth: 0, frameHeight: 0, framesCount: 1, loaded: false });
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        // Делаем HEAD запрос чтобы получить только заголовки
        const response = await fetch(portraitUrl, { method: "HEAD" });

        if (cancelled) return;

        const frameWidth = parseInt(
          response.headers.get("X-Portrait-Frame-Width") || "0",
          10
        );
        const frameHeight = parseInt(
          response.headers.get("X-Portrait-Frame-Height") || "0",
          10
        );
        const framesCount = parseInt(
          response.headers.get("X-Portrait-Frames-Count") || "1",
          10
        );

        if (frameWidth > 0 && frameHeight > 0) {
          setInfo({ frameWidth, frameHeight, framesCount, loaded: true });
        } else {
          setInfo({ frameWidth: 0, frameHeight: 0, framesCount: 1, loaded: true });
        }
      } catch {
        if (!cancelled) {
          setInfo({ frameWidth: 0, frameHeight: 0, framesCount: 1, loaded: true });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [portraitUrl]);

  return info;
}