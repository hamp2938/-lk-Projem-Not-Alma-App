import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Network, Plus } from "lucide-react";
import {
  BentoRightTopCard,
  useBentoMobileDrawer,
} from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { useNavigation } from "@/core/navigation";
import { useWorkspace, type UuidIndexEntry } from "@/core/storage";
import { DeleteConfirmDialog } from "@/features/notes/DeleteConfirmDialog";
import { NamePromptDialog } from "@/features/notes/NamePromptDialog";
import { compareTurkish } from "@/features/notes/treeUtils";
import { MindMapCanvas } from "./MindMapCanvas";
import { mindMapHistoryStore } from "./mindMapHistoryStore";
import { MindMapSidebar } from "./MindMapSidebar";

type MapPromptState =
  | { kind: "create" }
  | { kind: "rename"; entry: UuidIndexEntry }
  | null;

export function MindMapView() {
  const { metadata, storage, workspacePath } = useWorkspace();
  const { currentLocation, navigateTo, replaceLocation } = useNavigation();
  const { closeMobileDrawer, openMobileDrawer } = useBentoMobileDrawer();

  useEffect(() => {
    mindMapHistoryStore.syncWorkspacePath(workspacePath);
  }, [workspacePath]);

  const mindMapId =
    currentLocation.section === "mindmap" ? currentLocation.mindMapId : null;

  const [namePrompt, setNamePrompt] = useState<MapPromptState>(null);
  const [deleteTarget, setDeleteTarget] = useState<UuidIndexEntry | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const maps = useMemo(() => {
    const index = metadata?.index ?? {};
    return Object.values(index)
      .filter((entry) => entry.type === "mindmap")
      .sort((a, b) => compareTurkish(a.title, b.title));
  }, [metadata?.index]);

  const activeEntry = mindMapId ? metadata?.index[mindMapId] : undefined;
  const activeMap =
    activeEntry && activeEntry.type === "mindmap" ? activeEntry : null;

  const handleSelectMap = useCallback(
    (id: string) => {
      setActionError(null);
      navigateTo({ section: "mindmap", mindMapId: id });
      closeMobileDrawer();
    },
    [closeMobileDrawer, navigateTo],
  );

  const handleCreateSubmit = async (title: string) => {
    setActionError(null);
    const created = await storage.createMindMap(title);
    navigateTo({ section: "mindmap", mindMapId: created.id });
    closeMobileDrawer();
  };

  const handleRenameSubmit = async (entry: UuidIndexEntry, title: string) => {
    setActionError(null);
    await storage.renameMindMap(entry.id, title);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) {
      return;
    }
    setActionError(null);
    const targetId = deleteTarget.id;
    try {
      await storage.deleteMindMap(targetId);
      mindMapHistoryStore.clearMap(targetId);
      if (mindMapId === targetId) {
        const remaining = maps.find((m) => m.id !== targetId);
        replaceLocation({
          section: "mindmap",
          mindMapId: remaining ? remaining.id : null,
        });
      }
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Zihin haritası silinirken hata oluştu.",
      );
      throw err;
    }
  };

  return (
    <section
      aria-label="Zihin haritası çalışma alanı"
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden"
    >
      {actionError && (
        <div className="mb-2 flex shrink-0 items-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span className="flex-1">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="underline"
          >
            Kapat
          </button>
        </div>
      )}

      {/* Top-Right Bento Card: Zihin Haritaları List */}
      <BentoRightTopCard>
        <MindMapSidebar
          maps={maps}
          activeMapId={activeMap?.id ?? null}
          onSelectMap={handleSelectMap}
          onCreateMap={() => setNamePrompt({ kind: "create" })}
          onRenameMap={(entry) => setNamePrompt({ kind: "rename", entry })}
          onDeleteMap={(entry) => setDeleteTarget(entry)}
        />
      </BentoRightTopCard>

      {/* Main Mind Map Strip + Center Canvas */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {activeMap ? (
          <MindMapCanvas
            key={activeMap.id}
            mindMapId={activeMap.id}
            mapTitle={activeMap.title}
            onRenameMap={() =>
              setNamePrompt({ kind: "rename", entry: activeMap })
            }
            onBackToList={openMobileDrawer}
          />
        ) : (
          <div className="flex h-full flex-1 flex-col items-center justify-center rounded-2xl border border-bento-border bg-bento-canvas px-6 py-12 text-center">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-bento-border bg-bento-panel">
              <Network
                className="h-5 w-5 text-muted-foreground"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </div>
            <h1 className="font-editorial text-xl font-medium tracking-tight text-foreground">
              Zihin Haritası
            </h1>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {mindMapId && !activeMap
                ? "Silinmiş öğe — Bağlantı verilen zihin haritası artık mevcut değil."
                : "Sağdaki listeden bir harita seçin veya yeni bir zihin haritası oluşturun."}
            </p>
            <div className="mt-5 flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => setNamePrompt({ kind: "create" })}
                className="gap-1.5 rounded-xl text-xs"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Yeni Zihin Haritası</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openMobileDrawer}
                className="rounded-xl text-xs min-[900px]:hidden"
              >
                Haritaları Göster
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Rename Map Dialog */}
      <NamePromptDialog
        open={namePrompt !== null}
        onOpenChange={(open) => {
          if (!open) setNamePrompt(null);
        }}
        title={
          namePrompt?.kind === "rename"
            ? "Zihin Haritasını Yeniden Adlandır"
            : "Yeni Zihin Haritası"
        }
        label="Harita Adı"
        placeholder="Örn. Proje Mimarisi"
        initialValue={
          namePrompt?.kind === "rename" ? namePrompt.entry.title : ""
        }
        submitLabel={namePrompt?.kind === "rename" ? "Kaydet" : "Oluştur"}
        onSubmit={async (value) => {
          if (namePrompt?.kind === "create") {
            await handleCreateSubmit(value);
          } else if (namePrompt?.kind === "rename") {
            await handleRenameSubmit(namePrompt.entry, value);
          }
        }}
      />

      {/* Delete Map Confirmation */}
      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Zihin haritasını sil"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" zihin haritası kalıcı olarak silinecek. Bu işlem geri alınamaz.`
            : ""
        }
        onConfirm={handleDeleteConfirm}
      />
    </section>
  );
}
