import type { AllocationStatus } from "./types";

export function resolveAllocationStatus(input: {
  cashShortfall: number;
  remaining: number;
}): AllocationStatus {
  if (input.cashShortfall > 0) return "insufficient_funds";
  if (input.remaining === 0) return "fully_allocated";
  if (input.remaining < 0) return "over_allocated";
  return "under_allocated";
}

export function canActivateAllocation(cashShortfall: number) {
  return cashShortfall <= 0;
}
