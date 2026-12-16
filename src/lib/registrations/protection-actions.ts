"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireSuperAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/server";
import { getRegistration } from "./repository";
import { levels } from "./booking-risk";

function finish(event: string, ok: boolean) {
  revalidatePath("/admin/registrations");
  const notice = ok ? "Updated / 已更新" : "Not saved. Check the latest record. / 未保存，请核对最新记录。";
  redirect("/admin/registrations?" + new URLSearchParams({ event, notice }));
}

export async function setBookingRisk(form: FormData) {
  const staff = await requireSuperAdmin();
  const row = await getRegistration(String(form.get("registrationId")));
  const member = row?.bookerMemberId ?? row?.memberId;
  const level = levels.find(value => value === form.get("level"));
  const reason = String(form.get("reason") ?? "").trim();
  if (!row || !member || !level || !reason || reason.length > 300) return finish(row?.eventSlug ?? "", false);
  const { error } = await createAdminClient().from("booking_risk_decisions").insert({
    member_id: member, level, reason, actor_id: staff.userId,
  });
  finish(row.eventSlug, !error);
}

export async function markAbsence(form: FormData) {
  await requireAdmin();
  const row = await getRegistration(String(form.get("registrationId")));
  const status = form.get("attendance");
  if (!row || row.status !== "confirmed" || row.attendanceStatus === "attended" ||
      (status !== "no_show" && status !== "excused" && status !== "unmarked")) {
    return finish(row?.eventSlug ?? "", false);
  }
  const { data, error } = await createAdminClient().from("registrations").update({
    attendance_status: status, attendance_source: "admin", attendance_marked_at: new Date().toISOString(),
  }).eq("id", row.id).eq("status", "confirmed").eq("attendance_status", row.attendanceStatus).select("id").maybeSingle();
  finish(row.eventSlug, !error && !!data);
}
