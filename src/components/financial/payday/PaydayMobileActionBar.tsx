"use client";

import { RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  saving: boolean;
  canSave: boolean;
  resetLabel: string;
  saveLabel: string;
  onReset: () => void;
  onSave: () => void;
};

export function PaydayMobileActionBar({
  saving,
  canSave,
  resetLabel,
  saveLabel,
  onReset,
  onSave,
}: Props) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 px-3 sm:hidden">
      <div className="mx-auto flex max-w-3xl gap-2 rounded-[1.35rem] bg-surface-container-lowest/95 p-2 shadow-[0_8px_28px_color-mix(in_oklch,var(--foreground)_10%,transparent)] ring-1 ring-black/[0.04] backdrop-blur-xl dark:bg-surface-container/95 dark:ring-white/10">
        <Button
          variant="outline"
          className="h-11 flex-1 touch-manipulation"
          disabled={saving}
          onClick={onReset}
        >
          <RotateCcw className="size-4" />
          {resetLabel}
        </Button>
        <Button
          className="h-11 flex-[1.4] touch-manipulation"
          disabled={saving || !canSave}
          onClick={onSave}
        >
          <Save className="size-4" />
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
