import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-8 w-full min-w-0 rounded-xl border border-black/[0.06] bg-secondary/70 px-3 py-1 text-[13px] text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring/60 focus-visible:bg-background focus-visible:ring-1 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.06] dark:bg-surface-elevated/80 dark:focus-visible:bg-surface-elevated",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
