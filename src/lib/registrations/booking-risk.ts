import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

export const levels = ["normal", "watch", "review", "blocked"] as const;
export type Level = typeof levels[number];
type Decision = { level: Level; reason: string; created_at: string; actor_id: string };
type Risk = { member_id: string; level: Level; history: Decision[] };

export async function bookingRisks(ids: string[]) {
  const risks = new Map<string, Risk>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 100) {
    const { data, error } = await createAdminClient().from("booking_risk_current")
      .select("*").in("member_id", unique.slice(i, i + 100));
    if (error || !data) throw new Error("Booking review unavailable");
    for (const row of data as Risk[]) risks.set(row.member_id, row);
  }
  return risks;
}

export async function bookingError(id: string, stage: "submit" | "complete"): Promise<string | undefined> {
  try {
    const { data, error } = await createAdminClient().from("booking_risk_current")
      .select("level").eq("member_id", id).maybeSingle();
    if (error) throw error;
    if (!data || data.level === "normal" || data.level === "watch") return;
    if (data.level === "review" && stage === "submit") return;
    return "Please contact SnowForce for booking assistance. 请联系 SnowForce 工作人员核实报名。";
  } catch {
    return "Booking check unavailable. Try again later. 暂时无法核验报名，请稍后重试。";
  }
}
