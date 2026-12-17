import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useNavigation } from "@/core/navigation";
import { LinkTargetPickerContent } from "@/features/links/LinkTargetPickerContent";
import type { LinkTargetOption } from "@/features/links/linkUtils";

interface QuickJumpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickJumpDialog({ open, onOpenChange }: QuickJumpDialogProps) {
  const { navigateToCrossLink } = useNavigation();

  const handleSelectTarget = (target: LinkTargetOption) => {
    navigateToCrossLink({
      targetType: target.targetType,
      targetId: target.targetId,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[18vh] translate-y-0 gap-0 overflow-hidden rounded-2xl border border-black/[0.07] bg-popover p-0 text-popover-foreground shadow-none dark:border-white/[0.06] sm:max-w-[520px]"
      >
        <DialogTitle className="sr-only">Hızlı Geçiş</DialogTitle>
        <DialogDescription className="sr-only">
          Not, klasör, zihin haritası veya tarihe hızlıca gidin
        </DialogDescription>

        {open && (
          <LinkTargetPickerContent
            variant="palette"
            searchPlaceholder="Not, klasör, harita veya tarih (GG.AA.YYYY) ara..."
            searchAriaLabel="Hızlı geçiş ara"
            listAriaLabel="Hızlı geçiş sonuçları"
            listMaxHeightClass="max-h-80"
            onSelectTarget={handleSelectTarget}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
