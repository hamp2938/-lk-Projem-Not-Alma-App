import { AlertCircle, Folder, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useWorkspace,
  type AmbientHalosMode,
  type CardTranslucencyMode,
  type ThemeMode,
} from "@/core/storage";
import { getThemePack } from "@/core/theme/useTheme";
import { cn } from "@/lib/utils";
import { ThemeSelectorList } from "./ThemePickerPopover";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theme: ThemeMode;
  onSelectTheme: (theme: ThemeMode) => void;
  ambientHalos: AmbientHalosMode;
  onSelectAmbientHalos: (mode: AmbientHalosMode) => void;
  cardTranslucency: CardTranslucencyMode;
  onSelectCardTranslucency: (mode: CardTranslucencyMode) => void;
}

const AMBIENT_HALO_OPTIONS: Array<{
  value: AmbientHalosMode;
  label: string;
}> = [
  { value: "animated", label: "Hareketli" },
  { value: "static", label: "Sabit" },
  { value: "off", label: "Kapalı" },
];

const CARD_TRANSLUCENCY_OPTIONS: Array<{
  value: CardTranslucencyMode;
  label: string;
}> = [
  { value: "vivid", label: "Belirgin" },
  { value: "balanced", label: "Dengeli" },
  { value: "matte", label: "Mat" },
];

export function SettingsDialog({
  open,
  onOpenChange,
  theme,
  onSelectTheme,
  ambientHalos,
  onSelectAmbientHalos,
  cardTranslucency,
  onSelectCardTranslucency,
}: SettingsDialogProps) {
  const {
    status,
    workspacePath,
    indexCount,
    error,
    isTauriRuntime,
    isPicking,
    selectWorkspaceFolder,
  } = useWorkspace();

  const activeThemePack = getThemePack(theme);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-[520px] overflow-y-auto p-5">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle className="text-sm font-medium text-foreground">
            Ayarlar
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">
            Görünüm ve yerel çalışma alanı tercihlerini yönetin.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 pt-1">
          <section className="space-y-2.5">
            <div className="flex items-end justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-[11px] font-medium tracking-wide text-muted-foreground">
                  Görünüm
                </p>
                <p className="text-[13px] font-medium text-foreground">
                  Tema Paleti
                </p>
              </div>
              <span className="text-xs text-muted-foreground">
                {activeThemePack.name}
              </span>
            </div>

            <div className="rounded-xl bg-drawer p-1.5">
              <ThemeSelectorList
                theme={theme}
                onSelectTheme={onSelectTheme}
                layout="grid"
              />
            </div>
          </section>

          <section className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="space-y-0.5">
              <p className="text-[13px] font-medium text-foreground">
                Arka Plan Haleleri
              </p>
              <p className="text-xs text-muted-foreground">
                Kartların arkasında yumuşak ortam ışığı geçişi.
              </p>
            </div>

            <div
              role="group"
              aria-label="Arka plan haleleri"
              className="inline-flex gap-0.5 self-start rounded-xl bg-drawer p-1 sm:self-auto"
            >
              {AMBIENT_HALO_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onSelectAmbientHalos(option.value)}
                  aria-pressed={ambientHalos === option.value}
                  data-active={ambientHalos === option.value ? "true" : "false"}
                  className={cn(
                    "workspace-glow-pill inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-[13px] font-medium transition-colors md:min-h-0 md:h-[30px]",
                    ambientHalos === option.value
                      ? "bg-surface-elevated text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="space-y-0.5">
              <p className="text-[13px] font-medium text-foreground">
                Kart Saydamlığı
              </p>
              <p className="text-xs text-muted-foreground">
                Yüzen bento kartlarının ışık geçirgenlik seviyesi.
              </p>
            </div>

            <div
              role="group"
              aria-label="Kart saydamlığı"
              className="inline-flex gap-0.5 self-start rounded-xl bg-drawer p-1 sm:self-auto"
            >
              {CARD_TRANSLUCENCY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onSelectCardTranslucency(option.value)}
                  aria-pressed={cardTranslucency === option.value}
                  data-active={
                    cardTranslucency === option.value ? "true" : "false"
                  }
                  className={cn(
                    "workspace-glow-pill inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-[13px] font-medium transition-colors md:min-h-0 md:h-[30px]",
                    cardTranslucency === option.value
                      ? "bg-surface-elevated text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2.5 border-t border-border/50 pt-4">
            <div className="space-y-0.5">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground">
                Yerel Depolama
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Çalışma klasörü değiştirildiğinde eksik klasörler ve dizin
                dosyası otomatik oluşturulur.
              </p>
            </div>

            <div className="rounded-md bg-drawer px-3 py-2.5">
              <div className="flex items-start gap-2">
                <Folder
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  {workspacePath ? (
                    <p className="break-all font-mono text-xs text-foreground">
                      {workspacePath}
                    </p>
                  ) : (
                    <p className="text-[13px] text-muted-foreground">
                      Henüz çalışma klasörü seçilmedi
                    </p>
                  )}
                  {status === "ready" && (
                    <p className="mt-1 font-mono text-[11px] text-subtle-foreground">
                      Aktif · Dizin: {indexCount} öğe
                    </p>
                  )}
                </div>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  strokeWidth={1.5}
                />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void selectWorkspaceFolder()}
                disabled={isPicking || !isTauriRuntime}
                className="min-h-[44px] w-full sm:w-auto md:min-h-0 md:h-8"
              >
                <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>
                  {isPicking ? "Klasör Seçiliyor..." : "Çalışma Klasörü Seç"}
                </span>
              </Button>

              {!isTauriRuntime && (
                <span className="text-[11px] text-muted-foreground">
                  Yalnızca masaüstü uygulamasında kullanılabilir.
                </span>
              )}
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
