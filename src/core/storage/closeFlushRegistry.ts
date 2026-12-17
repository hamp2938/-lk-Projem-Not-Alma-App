type CloseFlusher = () => Promise<void> | void;

const closeFlushers = new Set<CloseFlusher>();

/**
 * Registers a save flusher to be awaited before the desktop window closes or
 * the page hides. Returns an unregister callback.
 */
export function registerBeforeCloseFlusher(flusher: CloseFlusher): () => void {
  closeFlushers.add(flusher);
  return () => {
    closeFlushers.delete(flusher);
  };
}

/**
 * Runs all registered close flushers in parallel, bounded by a timeout so
 * window close never hangs indefinitely.
 */
export async function flushAllBeforeClose(options?: {
  timeoutMs?: number;
  blurActiveElement?: boolean;
}): Promise<void> {
  const timeoutMs = options?.timeoutMs ?? 3000;
  if (
    options?.blurActiveElement &&
    typeof document !== "undefined" &&
    document.activeElement instanceof HTMLElement
  ) {
    document.activeElement.blur();
  }

  if (closeFlushers.size === 0) {
    return;
  }

  const allFlush = Promise.allSettled(
    Array.from(closeFlushers, (fn) => Promise.resolve().then(() => fn())),
  );

  let timer: number | undefined;
  const timeoutPromise = new Promise<void>((resolve) => {
    if (typeof window !== "undefined") {
      timer = window.setTimeout(resolve, timeoutMs);
    } else {
      resolve();
    }
  });

  try {
    await Promise.race([allFlush.then(() => undefined), timeoutPromise]);
  } finally {
    if (timer !== undefined && typeof window !== "undefined") {
      window.clearTimeout(timer);
    }
  }
}
