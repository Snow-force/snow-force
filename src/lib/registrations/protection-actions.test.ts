import { beforeEach, expect, it, vi } from "vitest";
import { markAbsence, setBookingRisk } from "./protection-actions";

const m = vi.hoisted(() => ({
  staff: vi.fn(), admin: vi.fn(), registration: vi.fn(), insert: vi.fn(), update: vi.fn(),
}));
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: m.staff, requireSuperAdmin: m.admin }));
vi.mock("./repository", () => ({ getRegistration: m.registration }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({ from: () => ({ insert: m.insert, update: m.update }) }) }));
const row = { id: "ticket", eventSlug: "ride", memberId: "guest", bookerMemberId: "payer", attendanceStatus: "unmarked", status: "confirmed" };
function form() {
  const input = new FormData();
  input.set("registrationId", row.id);
  input.set("memberId", "forged");
  input.set("level", "blocked");
  input.set("reason", " case 1 ");
  input.set("attendance", "no_show");
  return input;
}

beforeEach(() => {
  vi.resetAllMocks();
  m.admin.mockResolvedValue({ userId: "admin" });
  m.registration.mockResolvedValue(row);
  m.insert.mockResolvedValue({ error: null });
});

it("requires a privileged administrator before loading any account", async () => {
  m.admin.mockRejectedValueOnce(new Error("denied"));
  await expect(setBookingRisk(form())).rejects.toThrow("denied");
  expect(m.registration).not.toHaveBeenCalled();
});

it.each(["blocked", "normal"])("records %s for the actual booker", async level => {
  const input = form();
  input.set("level", level);
  await expect(setBookingRisk(input)).rejects.toThrow(/Updated/);
  expect(m.insert).toHaveBeenCalledWith({ member_id: "payer", reason: "case 1", actor_id: "admin", level });
});

it.each([["reason", "  "], ["level", "invalid"]])("rejects an invalid %s", async (field, value) => {
  const input = form();
  input.set(field, value);
  await expect(setBookingRisk(input)).rejects.toThrow(/Not\+saved/);
  expect(m.insert).not.toHaveBeenCalled();
});

it("cannot replace a check-in or bypass verification", async () => {
  m.registration.mockResolvedValueOnce({ ...row, attendanceStatus: "attended" });
  await expect(markAbsence(form())).rejects.toThrow(/Not\+saved/);
  const input = form();
  input.set("attendance", "attended");
  await expect(markAbsence(input)).rejects.toThrow(/Not\+saved/);
  expect(m.update).not.toHaveBeenCalled();
});

it("records a no-show only if the ticket still has the same attendance", async () => {
  const query = { eq: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), maybeSingle: async () => ({ data: { id: row.id } }) };
  m.update.mockReturnValue(query);
  await expect(markAbsence(form())).rejects.toThrow(/Updated/);
  expect(m.staff).toHaveBeenCalled();
  expect(query.eq).toHaveBeenCalledWith("attendance_status", "unmarked");
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ attendance_status: "no_show", attendance_source: "admin" }));
});
