"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { EnvelopeDiffRow } from "./allocation-diff";

type Props = {
  open: boolean;
  loading: boolean;
  confirming: boolean;
  rows: EnvelopeDiffRow[];
  money: (n: number) => string;
  labels: {
    title: string;
    description: string;
    empty: string;
    added: string;
    removed: string;
    changed: string;
    before: string;
    after: string;
    cancel: string;
    confirm: string;
    loading: string;
  };
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

export function ResetPreviewDialog({
  open,
  loading,
  confirming,
  rows,
  money,
  labels,
  onOpenChange,
  onConfirm,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>{labels.description}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {labels.loading}
          </p>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {labels.empty}
          </p>
        ) : (
          <ul className="max-h-72 space-y-2 overflow-y-auto">
            {rows.map((row) => (
              <li
                key={row.key}
                className="rounded-xl border border-border/70 bg-background/40 px-3 py-2.5 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{row.label}</p>
                    <p
                      className={cn(
                        "mt-0.5 text-[11px] font-medium uppercase tracking-wide",
                        row.change === "added" && "text-emerald-600",
                        row.change === "removed" && "text-red-600",
                        row.change === "changed" && "text-amber-600"
                      )}
                    >
                      {row.change === "added"
                        ? labels.added
                        : row.change === "removed"
                          ? labels.removed
                          : labels.changed}
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                    <p className="text-muted-foreground">
                      {labels.before}: {money(row.before)}
                    </p>
                    <p className="font-medium">
                      {labels.after}: {money(row.after)}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={confirming}
            onClick={() => onOpenChange(false)}
          >
            {labels.cancel}
          </Button>
          <Button
            type="button"
            disabled={loading || confirming}
            onClick={onConfirm}
          >
            <RotateCcw className="size-3.5" />
            {confirming ? labels.loading : labels.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
