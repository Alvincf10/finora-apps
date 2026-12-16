import { describe, expect, it } from "vitest";
import { billDueStatus, resolveBillVisual } from "@/lib/fixed-cost-bill-ui";

describe("billDueStatus", () => {
  it("marks paid bills", () => {
    expect(
      billDueStatus({
        dueDay: 10,
        paidThisCycle: true,
        isActive: true,
        now: new Date(2026, 11, 16),
      }).label
    ).toBe("Paid");
  });

  it("marks overdue when due day already passed", () => {
    expect(
      billDueStatus({
        dueDay: 5,
        paidThisCycle: false,
        isActive: true,
        now: new Date(2026, 11, 16),
      }).kind
    ).toBe("overdue");
  });

  it("returns days left for future due day", () => {
    const status = billDueStatus({
      dueDay: 20,
      paidThisCycle: false,
      isActive: true,
      now: new Date(2026, 11, 16),
    });
    expect(status.kind).toBe("days");
    if (status.kind === "days") expect(status.days).toBe(4);
  });
});

describe("resolveBillVisual", () => {
  it("maps known brands with logos", () => {
    expect(resolveBillVisual("Spotify Premium", 0).category).toBe(
      "Subscriptions"
    );
    expect(resolveBillVisual("Spotify Premium", 0).logo).toBe(
      "/brands/spotify.svg"
    );
    expect(resolveBillVisual("ChatGPT Plus", 0).logo).toBe(
      "/brands/chatgpt.png"
    );
    expect(resolveBillVisual("Netflix Alvin", 0).logo).toBe(
      "/brands/netflix.svg"
    );
    expect(resolveBillVisual("google cloud", 0).logo).toBe(
      "/brands/googlecloud.svg"
    );
    expect(resolveBillVisual("PLN Token", 1).category).toBe("Household");
    expect(resolveBillVisual("kuota", 0).logo).toBe("/brands/telkomsel.png");
    expect(resolveBillVisual("kuota", 0, "XL Axis").logo).toBe(
      "/brands/xl.png"
    );
  });
});
