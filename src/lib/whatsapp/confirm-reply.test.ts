import { describe, expect, it } from "vitest";
import {
  WA_CONFIRM_PREFIX,
  buildNaturalConfirmReply,
  categoryLabelId,
} from "@/lib/whatsapp/confirm-reply";

describe("categoryLabelId", () => {
  it("maps known categories to Indonesian", () => {
    expect(categoryLabelId("Food")).toBe("makanan");
    expect(categoryLabelId("Fuel")).toBe("bensin");
  });
});

describe("buildNaturalConfirmReply", () => {
  it("returns human Indonesian expense confirm with echo prefix", () => {
    const text = buildNaturalConfirmReply({
      type: "EXPENSE",
      categoryHint: "Food",
      amount: 15_000,
      currency: "IDR",
      accountName: "BCA",
      description: "beli makan",
    });
    expect(text.startsWith(WA_CONFIRM_PREFIX)).toBe(true);
    expect(text).toMatch(/15\.000|Rp\s?15/);
    expect(text.toLowerCase()).toMatch(/makan|makanan|bca/);
    expect(text).not.toMatch(/OK ·\s*Expense/i);
  });

  it("keeps tip line for income", () => {
    const text = buildNaturalConfirmReply({
      type: "INCOME",
      categoryHint: "Salary",
      amount: 10_000_000,
      currency: "IDR",
      accountName: "BCA",
      description: "gaji",
      tipLine: "Vira · saran tabung Rp1.000.000",
    });
    expect(text).toContain("Vira · saran tabung");
  });
});
