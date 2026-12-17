import { AlertCircle, FolderOpen, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/core/storage";

const WORKSPACE_STRUCTURE_ITEMS = [
  { name: "workspace.json", desc: "Klasör ağacı, etiketler ve UUID dizini" },
  { name: "notes/", desc: "Zengin metin notları (ayrı JSON dosyaları)" },
  { name: "agenda/", desc: "Günlük ajanda kayıtları (YYYY-AA-GG.json)" },
  { name: "mindmaps/", desc: "Zihin haritaları ve düğüm yerleşimleri" },
] as const;

export function WorkspaceOnboarding() {
  const {
    status,
    workspacePath,
    error,
    isTauriRuntime,
    isPicking,
    selectWorkspaceFolder,
    retryOpenWorkspace,
  } = useWorkspace();

  if (status === "loading") {
    return (
      <section
        aria-label="Çalışma alanı yükleniyor"
        className="flex h-full flex-1 items-center justify-center px-6 py-12"
      >
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
          <span>Çalışma alanı yükleniyor...</span>
        </div>
      </section>
    );
  }

  if (status === "error") {
    return (
      <section
        aria-label="Çalışma klasörü hatası"
        className="flex h-full flex-1 items-center justify-center px-6 py-12"
      >
        <div className="w-full max-w-md rounded-lg border border-border bg-sidebar p-6">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-md border border-border bg-background">
            <AlertCircle
              className="h-[18px] w-[18px] text-destructive"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </div>

          <h1 className="text-base font-medium tracking-tight text-foreground">
            Çalışma Klasörüne Erişilemedi
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {error ??
              "Kayıtlı çalışma klasörü açılamadı. Klasör taşınmış veya erişim izni değişmiş olabilir."}
          </p>

          {workspacePath && (
            <div className="mt-3 rounded-md border border-border bg-background px-3 py-2">
              <p className="text-[11px] font-medium text-muted-foreground">
                Kayıtlı Yol
              </p>
              <p className="mt-0.5 break-all font-mono text-xs text-foreground">
                {workspacePath}
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              onClick={() => void selectWorkspaceFolder()}
              disabled={isPicking || !isTauriRuntime}
              className="min-h-[44px] flex-1 md:min-h-9"
            >
              <FolderOpen className="h-4 w-4" strokeWidth={1.5} />
              <span>
                {isPicking ? "Klasör Seçiliyor..." : "Çalışma Klasörü Seç"}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => void retryOpenWorkspace()}
              disabled={isPicking || !isTauriRuntime}
              className="min-h-[44px] md:min-h-9"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
              <span>Tekrar Dene</span>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="İlk kurulum"
      className="flex h-full flex-1 items-center justify-center px-6 py-12"
    >
      <div className="w-full max-w-md rounded-lg border border-border bg-sidebar p-6">
        <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-md border border-border bg-background">
          <FolderOpen
            className="h-[18px] w-[18px] text-primary"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </div>

        <h1 className="text-base font-medium tracking-tight text-foreground">
          Çalışma Klasörünüzü Seçin
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          Tüm notlarınız, ajanda kayıtlarınız ve zihin haritalarınız cihazınızda
          ayrı JSON dosyaları olarak saklanır. Başlamak için bir klasör seçin.
        </p>

        <div className="mt-4 rounded-md border border-border bg-background p-3">
          <ul className="space-y-2">
            {WORKSPACE_STRUCTURE_ITEMS.map((item) => (
              <li
                key={item.name}
                className="flex items-baseline justify-between gap-3 text-xs"
              >
                <span className="shrink-0 font-mono text-foreground">
                  {item.name}
                </span>
                <span className="text-right text-[11px] text-muted-foreground">
                  {item.desc}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertCircle
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              strokeWidth={1.5}
            />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 space-y-2">
          <Button
            type="button"
            onClick={() => void selectWorkspaceFolder()}
            disabled={isPicking || !isTauriRuntime}
            className="min-h-[44px] w-full md:min-h-9"
          >
            <FolderOpen className="h-4 w-4" strokeWidth={1.5} />
            <span>
              {isPicking ? "Klasör Seçiliyor..." : "Çalışma Klasörü Seç"}
            </span>
          </Button>

          {!isTauriRuntime && (
            <p className="text-center text-[11px] text-muted-foreground">
              Klasör seçimi yalnızca Tauri masaüstü uygulamasında çalışır.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
