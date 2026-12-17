import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  clampDrawerWidth,
  DEFAULT_DRAWER_WIDTH,
  getStoredDrawerWidth,
  MAX_DRAWER_WIDTH,
  MIN_DRAWER_WIDTH,
  persistDrawerWidth,
} from "@/core/storage";

export function useResizableDrawer() {
  const [width, setWidth] = useState<number>(() => getStoredDrawerWidth());
  const [isResizing, setIsResizing] = useState(false);

  const widthRef = useRef(width);
  widthRef.current = width;

  const dragStartRef = useRef<{ startX: number; startWidth: number } | null>(
    null,
  );

  useEffect(() => {
    if (!isResizing) return;

    const handlePointerMove = (event: PointerEvent) => {
      const origin = dragStartRef.current;
      if (!origin) return;
      const delta = event.clientX - origin.startX;
      const nextWidth = clampDrawerWidth(origin.startWidth + delta);
      setWidth(nextWidth);
    };

    const handlePointerUp = () => {
      dragStartRef.current = null;
      setIsResizing(false);
      persistDrawerWidth(widthRef.current);
    };

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [isResizing]);

  const handleResizePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      dragStartRef.current = {
        startX: event.clientX,
        startWidth: widthRef.current,
      };
      setIsResizing(true);
    },
    [],
  );

  const handleResetWidth = useCallback(() => {
    setWidth(DEFAULT_DRAWER_WIDTH);
    persistDrawerWidth(DEFAULT_DRAWER_WIDTH);
  }, []);

  const handleResizeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        const next = clampDrawerWidth(widthRef.current + 16);
        setWidth(next);
        persistDrawerWidth(next);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        const next = clampDrawerWidth(widthRef.current - 16);
        setWidth(next);
        persistDrawerWidth(next);
      } else if (event.key === "Home") {
        event.preventDefault();
        handleResetWidth();
      }
    },
    [handleResetWidth],
  );

  const drawerStyle = {
    "--drawer-width": `${width}px`,
  } as CSSProperties;

  return {
    width,
    minWidth: MIN_DRAWER_WIDTH,
    maxWidth: MAX_DRAWER_WIDTH,
    isResizing,
    drawerStyle,
    handleResizePointerDown,
    handleResetWidth,
    handleResizeKeyDown,
  };
}
