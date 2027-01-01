export type CycleWindow = {
  start: Date;
  end: Date;
};

/** Inclusive pay-cycle membership, matching `{ $gte: start, $lte: end }`. */
export function cycleIndexForDate(date: Date, windows: CycleWindow[]): number {
  const t = date.getTime();
  return windows.findIndex(
    (window) => t >= window.start.getTime() && t <= window.end.getTime()
  );
}

export function bucketByCycle<T extends { date: Date | string }>(
  items: T[],
  windows: CycleWindow[]
): T[][] {
  const buckets = windows.map(() => [] as T[]);
  for (const item of items) {
    const idx = cycleIndexForDate(new Date(item.date), windows);
    if (idx >= 0) buckets[idx]?.push(item);
  }
  return buckets;
}
