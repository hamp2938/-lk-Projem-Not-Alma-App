import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useWorkspace,
  type AgendaDayDocument,
  type AgendaItem,
  type AgendaItemType,
  type TipTapDocument,
} from "@/core/storage";

export interface CreateAgendaItemInput {
  date: string;
  type: AgendaItemType;
  title: string;
  time?: string | null;
  contentJson?: TipTapDocument;
  showInCalendar?: boolean;
}

export type UpdateAgendaItemPatch = Partial<
  Pick<
    AgendaItem,
    "title" | "type" | "time" | "completed" | "showInCalendar" | "contentJson"
  >
>;

export interface BatchVisibilityUpdate {
  date: string;
  itemId: string;
  showInCalendar: boolean;
}

export function useAgendaData(activeDates: string[]) {
  const {
    storage,
    workspacePath,
    focusCheckVersion,
    reportExternalFileRefresh,
  } = useWorkspace();
  const [daysByDate, setDaysByDate] = useState<
    Record<string, AgendaDayDocument>
  >({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [externalSyncVersion, setExternalSyncVersion] = useState(0);
  const requestIdRef = useRef(0);
  const loadedMtimesRef = useRef<Record<string, number | null>>({});
  const loadedUpdatedAtsRef = useRef<Record<string, string | null>>({});
  const lastHandledSyncVersionRef = useRef(focusCheckVersion);

  const datesKey = useMemo(() => activeDates.join("|"), [activeDates]);
  const stableDates = useMemo(
    () => (datesKey ? datesKey.split("|") : []),
    [datesKey],
  );

  const loadRange = useCallback(async () => {
    if (!workspacePath || stableDates.length === 0) {
      setDaysByDate({});
      setIsLoading(false);
      setError(null);
      return;
    }

    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const { docs: loaded, mtimes } =
        await storage.readAgendaRangeWithMeta(stableDates);
      if (requestIdRef.current !== requestId) {
        return;
      }
      const nextMtimes: Record<string, number | null> = {};
      const nextUpdatedAts: Record<string, string | null> = {};
      for (const date of stableDates) {
        nextMtimes[date] = mtimes[date] ?? null;
        nextUpdatedAts[date] = loaded[date]?.updatedAt ?? null;
      }
      loadedMtimesRef.current = nextMtimes;
      loadedUpdatedAtsRef.current = nextUpdatedAts;
      setDaysByDate(loaded);
    } catch (err) {
      if (requestIdRef.current !== requestId) {
        return;
      }
      const detail = err instanceof Error ? err.message : String(err);
      setError(
        detail
          ? `Ajanda verileri yüklenemedi: ${detail}`
          : "Ajanda verileri yüklenemedi.",
      );
    } finally {
      if (requestIdRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, [stableDates, storage, workspacePath]);

  useEffect(() => {
    void loadRange();
  }, [loadRange]);

  // External sync guard: check active agenda dates on focus / manual refresh
  useEffect(() => {
    if (
      focusCheckVersion === 0 ||
      focusCheckVersion === lastHandledSyncVersionRef.current
    ) {
      return;
    }
    lastHandledSyncVersionRef.current = focusCheckVersion;
    if (!workspacePath || stableDates.length === 0) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await storage.checkAgendaDatesExternalUpdate(
          stableDates,
          loadedMtimesRef.current,
          loadedUpdatedAtsRef.current,
        );
        if (cancelled || res.changedDates.length === 0) {
          return;
        }

        setDaysByDate((prev) => {
          const next = { ...prev };
          for (const date of res.changedDates) {
            const doc = res.docs[date];
            if (doc && doc.items.length > 0) {
              next[date] = doc;
            } else {
              delete next[date];
            }
          }
          return next;
        });

        for (const date of res.changedDates) {
          loadedMtimesRef.current[date] = res.mtimes[date] ?? null;
          loadedUpdatedAtsRef.current[date] = res.docs[date]?.updatedAt ?? null;
        }
        setExternalSyncVersion((v) => v + 1);
        reportExternalFileRefresh("Ajanda diskten yenilendi");
      } catch {
        // Ignore transient sync check errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    focusCheckVersion,
    reportExternalFileRefresh,
    stableDates,
    storage,
    workspacePath,
  ]);

  const createItem = useCallback(
    async (input: CreateAgendaItemInput): Promise<AgendaItem | null> => {
      try {
        setError(null);
        const { day, item } = await storage.createAgendaItem(input);
        const dayPath = await storage.getAgendaDayPath(day.date);
        loadedMtimesRef.current[day.date] =
          storage.getLastKnownFileMtime(dayPath);
        loadedUpdatedAtsRef.current[day.date] = day.updatedAt;
        setDaysByDate((prev) => ({
          ...prev,
          [day.date]: day,
        }));
        return item;
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        setError(`Kayıt eklenemedi: ${detail}`);
        return null;
      }
    },
    [storage],
  );

  const updateItem = useCallback(
    async (
      date: string,
      itemId: string,
      patch: UpdateAgendaItemPatch,
    ): Promise<AgendaDayDocument | null> => {
      try {
        setError(null);
        const updated = await storage.updateAgendaItem(date, itemId, patch);
        if (updated) {
          const dayPath = await storage.getAgendaDayPath(date);
          loadedMtimesRef.current[date] = storage.getLastKnownFileMtime(dayPath);
          loadedUpdatedAtsRef.current[date] = updated.updatedAt;
          setDaysByDate((prev) => ({
            ...prev,
            [date]: updated,
          }));
        }
        return updated;
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        setError(`Kayıt güncellenemedi: ${detail}`);
        return null;
      }
    },
    [storage],
  );

  const deleteItem = useCallback(
    async (date: string, itemId: string): Promise<void> => {
      try {
        setError(null);
        const updated = await storage.deleteAgendaItem(date, itemId);
        if (updated && updated.items.length > 0) {
          const dayPath = await storage.getAgendaDayPath(date);
          loadedMtimesRef.current[date] = storage.getLastKnownFileMtime(dayPath);
          loadedUpdatedAtsRef.current[date] = updated.updatedAt;
        } else {
          loadedMtimesRef.current[date] = null;
          loadedUpdatedAtsRef.current[date] = null;
        }
        setDaysByDate((prev) => {
          const next = { ...prev };
          if (updated && updated.items.length > 0) {
            next[date] = updated;
          } else {
            delete next[date];
          }
          return next;
        });
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        setError(`Kayıt silinemedi: ${detail}`);
      }
    },
    [storage],
  );

  const toggleCompleted = useCallback(
    async (item: AgendaItem): Promise<void> => {
      await updateItem(item.date, item.id, { completed: !item.completed });
    },
    [updateItem],
  );

  const toggleShowInCalendar = useCallback(
    async (item: AgendaItem): Promise<void> => {
      await updateItem(item.date, item.id, {
        showInCalendar: !item.showInCalendar,
      });
    },
    [updateItem],
  );

  const batchSetVisibility = useCallback(
    async (updates: BatchVisibilityUpdate[]): Promise<void> => {
      if (updates.length === 0) {
        return;
      }
      try {
        setError(null);
        const updatedDocs = await storage.batchSetAgendaShowInCalendar(updates);
        for (const [date, doc] of Object.entries(updatedDocs)) {
          const dayPath = await storage.getAgendaDayPath(date);
          loadedMtimesRef.current[date] = storage.getLastKnownFileMtime(dayPath);
          loadedUpdatedAtsRef.current[date] = doc.updatedAt;
        }
        setDaysByDate((prev) => ({
          ...prev,
          ...updatedDocs,
        }));
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        setError(`Takvim görünürlüğü güncellenemedi: ${detail}`);
      }
    },
    [storage],
  );

  return {
    daysByDate,
    isLoading,
    error,
    externalSyncVersion,
    refresh: loadRange,
    createItem,
    updateItem,
    deleteItem,
    toggleCompleted,
    toggleShowInCalendar,
    batchSetVisibility,
  };
}
