import { describe, expect, it, vi } from "vitest";
import { bookingError, bookingRisks } from "./booking-risk";
import { acceptance, bookingTerms } from "./booking-terms";
import { seedEvents } from "../events/seed";

const mocks = vi.hoisted(() => ({ read: vi.fn(), batch: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ from: () => ({ select: () => ({
    eq: () => ({ maybeSingle: mocks.read }), in: mocks.batch,
  }) }) }),
}));

describe("booking protection", () => {
  it.each([
    [null, false, false], ["normal", false, false], ["watch", false, false],
    ["review", false, true], ["blocked", true, true], ["unknown", true, true],
  ] as const)("checks %s at both boundaries", async (level, submit, complete) => {
    mocks.read.mockResolvedValue({ data: level ? { level } : null });
    expect(Boolean(await bookingError("payer", "submit"))).toBe(submit);
    expect(Boolean(await bookingError("payer", "complete"))).toBe(complete);
  });

  it("fails closed without disclosing internal errors", async () => {
    mocks.read.mockResolvedValueOnce({ error: "sensitive" }).mockRejectedValueOnce(new Error());
    for (const stage of ["submit", "complete"] as const) {
      expect(await bookingError("payer", stage)).toMatch(/Try again/);
    }
  });

  it("deduplicates bookers and refuses to show failed reads as normal", async () => {
    mocks.batch.mockResolvedValueOnce({ data: [{ member_id: "a", level: "watch" }] });
    expect((await bookingRisks(["a","a"])).get("a")?.level).toBe("watch");
    expect(mocks.batch).toHaveBeenCalledWith("member_id", ["a"]);
    mocks.batch.mockResolvedValueOnce({ error: "offline" });
    await expect(bookingRisks(["a"])).rejects.toThrow();
  });

  it("rejects missing and stale terms and saves the displayed event override", () => {
    const event = { ...seedEvents[0], detailModules: [{ id: "1", type: "refund" as const,
      displayMode: "list" as const, title: { en: "", zh: "" }, content: { en: "", zh: "" },
      items: { en: ["Special"], zh: ["特别条款"] } }] };
    const text = JSON.stringify(bookingTerms(event, "zh"));
    expect(acceptance(event, "zh", undefined)).toBeNull();
    expect(acceptance({ ...event, meetTime: "changed" }, "zh", text)).toBeNull();
    expect(JSON.parse(acceptance(event, "zh", text)!)).toMatchObject({
      version: "refund-v1", exceptions: ["特别条款"], acceptedAt: expect.any(String),
    });
  });
});
