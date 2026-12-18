"use client";

import type { ReactNode } from "react";
import type { WaterfallStep } from "./types";

type Props = {
  title: string;
  empty: boolean;
  emptyLabel: string;
  steps: WaterfallStep[];
  renderStep: (step: WaterfallStep, index: number) => ReactNode;
};

export function WaterfallContainer({
  title,
  empty,
  emptyLabel,
  steps,
  renderStep,
}: Props) {
  return (
    <div className="space-y-3">
      <h2 className="font-heading text-lg font-semibold tracking-tight">
        {title}
      </h2>

      {empty ? (
        <div className="finora-surface flex min-h-28 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
          {emptyLabel}
        </div>
      ) : (
        <div className="relative space-y-3">
          {steps.map((step, idx) => (
            <div key={step.id} className="relative">
              {idx < steps.length - 1 ? (
                <div
                  aria-hidden
                  className="absolute top-12 bottom-[-12px] left-[1.15rem] w-px bg-border sm:left-[1.35rem]"
                />
              ) : null}
              {renderStep(step, idx)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
