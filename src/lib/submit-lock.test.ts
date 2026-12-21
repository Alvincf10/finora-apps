import { describe, expect, it } from "vitest";
import { createSubmitLock } from "@/lib/submit-lock";

describe("createSubmitLock", () => {
  it("rejects a second acquire while the first write is still in flight", () => {
    const lock = createSubmitLock();
    expect(lock.tryAcquire()).toBe(true);
    expect(lock.held()).toBe(true);
    expect(lock.tryAcquire()).toBe(false);
    expect(lock.tryAcquire()).toBe(false);
  });

  it("allows another submit after the in-flight write finishes", () => {
    const lock = createSubmitLock();
    expect(lock.tryAcquire()).toBe(true);
    lock.release();
    expect(lock.held()).toBe(false);
    expect(lock.tryAcquire()).toBe(true);
  });

  it("blocks overlapping create/save calls the way a double-click would", async () => {
    const lock = createSubmitLock();
    let writes = 0;

    async function save() {
      if (!lock.tryAcquire()) return;
      writes += 1;
      await Promise.resolve();
      lock.release();
    }

    await Promise.all([save(), save(), save()]);
    expect(writes).toBe(1);
  });
});
