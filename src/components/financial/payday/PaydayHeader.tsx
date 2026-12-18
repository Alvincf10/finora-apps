"use client";

import Link from "next/link";
import { RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { CycleTarget, PaydayAllocationData } from "./types";

type Props = {
  data: PaydayAllocationData | null;
  cycleTarget: CycleTarget | "auto";
  saving: boolean;
  loading: boolean;
  canSave: boolean;
  title: string;
  description: string;
  cycleLabel: (label: string) => string;
  resetLabel: string;
  saveLabel: string;
  targetCurrentLabel: string;
  targetNextLabel: string;
  targetCurrentHint: string;
  targetNextHint: string;
  completenessWarn?: string;
  completenessIssue?: string;
  openCrushLabel: string;
  onReset: () => void;
  onSave: () => void;
  onSwitchTarget: (next: CycleTarget) => void;
};

export function PaydayHeader({
  data,
  cycleTarget,
  saving,
  loading,
  canSave,
  title,
  description,
  cycleLabel,
  resetLabel,
  saveLabel,
  targetCurrentLabel,
  targetNextLabel,
  targetCurrentHint,
  targetNextHint,
  completenessWarn,
  completenessIssue,
  openCrushLabel,
  onReset,
  onSave,
  onSwitchTarget,
}: Props) {
  return (
    <div className="space-y-3">
      {data ? (
        <p className="text-sm text-muted-foreground sm:hidden">
          {cycleLabel(data.cycle.label)}
          {data.existingStatus ? (
            <>
              {" · "}
              <span className="font-medium text-primary">
                {data.existingStatus}
              </span>
            </>
          ) : null}
        </p>
      ) : null}

      <div className="flex items-start justify-between gap-3">
        <div className="hidden min-w-0 sm:block">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            {title}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {description}
          </p>
          {data ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {cycleLabel(data.cycle.label)}
              {data.existingStatus ? (
                <>
                  {" · "}
                  <Badge variant="secondary" className="ml-1 align-middle">
                    {data.existingStatus}
                  </Badge>
                </>
              ) : null}
            </p>
          ) : null}
        </div>
        <div className="hidden gap-2 sm:flex">
          <Button
            variant="outline"
            size="sm"
            className="touch-manipulation rounded-full"
            disabled={saving}
            onClick={onReset}
          >
            <RotateCcw className="size-3.5" />
            {resetLabel}
          </Button>
          <Button
            size="sm"
            className="touch-manipulation rounded-full"
            disabled={saving || !canSave}
            onClick={onSave}
          >
            <Save className="size-3.5" />
            {saveLabel}
          </Button>
        </div>
      </div>

      {data ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={cycleTarget === "current" ? "default" : "outline"}
              className="touch-manipulation rounded-full"
              disabled={loading || saving}
              onClick={() => onSwitchTarget("current")}
            >
              {targetCurrentLabel}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={cycleTarget === "next" ? "default" : "outline"}
              className="touch-manipulation rounded-full"
              disabled={loading || saving}
              onClick={() => onSwitchTarget("next")}
            >
              {targetNextLabel}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {cycleTarget === "next" ? targetNextHint : targetCurrentHint}
          </p>
          {completenessWarn ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p className="font-medium text-destructive">{completenessWarn}</p>
              {completenessIssue ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {completenessIssue}
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link href="/debts/crush" />}
                >
                  {openCrushLabel}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={saving}
                  onClick={onReset}
                >
                  {resetLabel}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
