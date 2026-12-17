import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushAllBeforeClose } from "./closeFlushRegistry";
import { loadLocalSettings } from "./settings";
import { StorageService, storageService } from "./StorageService";
import type { WorkspaceMetadataFile } from "./types";

export type WorkspaceStatus = "loading" | "needs-setup" | "ready" | "error";

export interface SyncNotice {
  kind: "updated" | "up-to-date" | "error";
  message: string;
}

const AUTO_SYNC_COOLDOWN_MS = 1200;
const SYNC_NOTICE_TIMEOUT_MS = 3500;

interface WorkspaceContextValue {
  status: WorkspaceStatus;
  workspacePath: string | null;
  metadata: WorkspaceMetadataFile | null;
  indexCount: number;
  error: string | null;
  isTauriRuntime: boolean;
  isPicking: boolean;
  syncVersion: number;
  focusCheckVersion: number;
  isSyncing: boolean;
  lastSyncNotice: SyncNotice | null;
  selectWorkspaceFolder: () => Promise<boolean>;
  retryOpenWorkspace: () => Promise<void>;
  refreshWorkspace: (options?: { manual?: boolean }) => Promise<void>;
  reportExternalFileRefresh: (message?: string) => void;
  storage: StorageService;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const isTauriRuntime = storageService.isDesktopRuntime();

  const [status, setStatus] = useState<WorkspaceStatus>("loading");
  const [workspacePath, setWorkspacePath] = useState<string | null>(() =>
    loadLocalSettings().workspacePath,
  );
  const [metadata, setMetadata] = useState<WorkspaceMetadataFile | null>(null);
  const [indexCount, setIndexCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);
  const [focusCheckVersion, setFocusCheckVersion] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncNotice, setLastSyncNotice] = useState<SyncNotice | null>(null);

  const isSyncingRef = useRef(false);
  const lastAutoSyncAtRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);

  const showSyncNotice = useCallback((notice: SyncNotice) => {
    setLastSyncNotice(notice);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setLastSyncNotice(null);
    }, SYNC_NOTICE_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const syncFromService = useCallback(() => {
    const nextMeta = storageService.getWorkspaceMetadata();
    setWorkspacePath(storageService.getWorkspacePath() ?? loadLocalSettings().workspacePath);
    setMetadata(nextMeta);
    setIndexCount(storageService.getAllIndexEntries().length);
  }, []);

  const openPath = useCallback(
    async (targetPath: string) => {
      setStatus("loading");
      setError(null);
      setWorkspacePath(targetPath);

      if (!isTauriRuntime) {
        setStatus("error");
        setError(
          "Yerel dosya erişimi için uygulamanın Tauri masaüstü ortamında çalışması gerekir.",
        );
        return;
      }

      try {
        await storageService.openWorkspace(targetPath);
        syncFromService();
        setStatus("ready");
      } catch (err) {
        const detail = err instanceof Error ? err.message : "";
        setMetadata(null);
        setIndexCount(0);
        setStatus("error");
        setError(
          detail
            ? `Seçili çalışma klasörüne erişilemedi: ${detail}`
            : "Seçili çalışma klasörüne erişilemedi. Klasör taşınmış veya erişim izni değişmiş olabilir.",
        );
      }
    },
    [isTauriRuntime, syncFromService],
  );

  useEffect(() => {
    const unsubscribe = storageService.subscribe(syncFromService);
    const savedPath = loadLocalSettings().workspacePath;

    if (!savedPath) {
      setWorkspacePath(null);
      setStatus("needs-setup");
      return unsubscribe;
    }

    void openPath(savedPath);
    return unsubscribe;
  }, [openPath, syncFromService]);

  const selectWorkspaceFolder = useCallback(async (): Promise<boolean> => {
    if (isPicking) {
      return false;
    }

    setIsPicking(true);
    setError(null);
    try {
      const selected = await storageService.pickWorkspaceDirectory();
      if (!selected) {
        return false;
      }
      await storageService.openWorkspace(selected);
      syncFromService();
      setStatus("ready");
      return true;
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setError(`Çalışma klasörü açılamadı: ${detail}`);
      return false;
    } finally {
      setIsPicking(false);
    }
  }, [isPicking, syncFromService]);

  const retryOpenWorkspace = useCallback(async () => {
    const targetPath = workspacePath ?? loadLocalSettings().workspacePath;
    if (!targetPath) {
      setStatus("needs-setup");
      setError(null);
      return;
    }
    await openPath(targetPath);
  }, [openPath, workspacePath]);

  const refreshWorkspace = useCallback(
    async (options?: { manual?: boolean }) => {
      const manual = Boolean(options?.manual);
      if (status !== "ready" || !isTauriRuntime || isPicking) {
        return;
      }
      if (isSyncingRef.current) {
        return;
      }
      const now = Date.now();
      if (!manual && now - lastAutoSyncAtRef.current < AUTO_SYNC_COOLDOWN_MS) {
        return;
      }

      isSyncingRef.current = true;
      lastAutoSyncAtRef.current = now;
      setIsSyncing(true);

      try {
        const result = await storageService.reloadWorkspaceMetadataFromDisk(manual);
        if (result.changed) {
          syncFromService();
          showSyncNotice({
            kind: "updated",
            message: "Harici değişiklikler yüklendi",
          });
          setSyncVersion((v) => v + 1);
        } else if (manual) {
          showSyncNotice({
            kind: "up-to-date",
            message: "Çalışma alanı güncel",
          });
          setSyncVersion((v) => v + 1);
        }
        setFocusCheckVersion((v) => v + 1);
      } catch {
        showSyncNotice({
          kind: "error",
          message: "Diskten yenileme başarısız oldu",
        });
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [isPicking, isTauriRuntime, showSyncNotice, status, syncFromService],
  );

  const reportExternalFileRefresh = useCallback(
    (message = "Harici değişiklikler yüklendi") => {
      showSyncNotice({ kind: "updated", message });
      setSyncVersion((v) => v + 1);
    },
    [showSyncNotice],
  );

  useEffect(() => {
    if (status !== "ready" || !isTauriRuntime) {
      return;
    }

    const onFocus = () => {
      void refreshWorkspace({ manual: false });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshWorkspace({ manual: false });
      } else if (document.visibilityState === "hidden") {
        void flushAllBeforeClose({ timeoutMs: 2000, blurActiveElement: false });
      }
    };

    const onPageHide = () => {
      void flushAllBeforeClose({ timeoutMs: 2000, blurActiveElement: true });
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);

    let unlistenTauri: (() => void) | null = null;
    let unlistenClose: (() => void) | null = null;
    let disposed = false;

    void (async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const currentWindow = getCurrentWindow();
        const off = await currentWindow.onFocusChanged(
          ({ payload: focused }) => {
            if (focused) {
              void refreshWorkspace({ manual: false });
            }
          },
        );
        const offClose = await currentWindow.onCloseRequested(async () => {
          await flushAllBeforeClose({ timeoutMs: 3000, blurActiveElement: true });
        });
        if (disposed) {
          off();
          offClose();
        } else {
          unlistenTauri = off;
          unlistenClose = offClose;
        }
      } catch {
        // Not running in Tauri window context
      }
    })();

    return () => {
      disposed = true;
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      unlistenTauri?.();
      unlistenClose?.();
    };
  }, [isTauriRuntime, refreshWorkspace, status]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      status,
      workspacePath,
      metadata,
      indexCount,
      error,
      isTauriRuntime,
      isPicking,
      syncVersion,
      focusCheckVersion,
      isSyncing,
      lastSyncNotice,
      selectWorkspaceFolder,
      retryOpenWorkspace,
      refreshWorkspace,
      reportExternalFileRefresh,
      storage: storageService,
    }),
    [
      status,
      workspacePath,
      metadata,
      indexCount,
      error,
      isTauriRuntime,
      isPicking,
      syncVersion,
      focusCheckVersion,
      isSyncing,
      lastSyncNotice,
      selectWorkspaceFolder,
      retryOpenWorkspace,
      refreshWorkspace,
      reportExternalFileRefresh,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace yalnızca WorkspaceProvider içinde kullanılabilir.");
  }
  return ctx;
}
