import { levels, type bookingRisks } from "@/lib/registrations/booking-risk";
import { setBookingRisk, markAbsence } from "@/lib/registrations/protection-actions";
import type { Registration } from "@/lib/types";

const labels = { normal: "Normal / 正常", watch: "Watch / 关注", review: "Review / 暂停付款", blocked: "Blocked / 禁止报名" };
const attendance = { unmarked: "Unmarked / 待签到", excused: "Excused / 请假", no_show: "No-show / 缺席", attended: "Checked in / 已签到" };

function receiptSummary(value: string) {
  try {
    const terms = JSON.parse(value);
    if (terms.version !== "refund-v1" || !terms.acceptedAt) return null;
    return [
      [terms.version, terms.lang, terms.acceptedAt].join(" · "),
      [terms.title, terms.date, terms.time, terms.meeting, terms.location].filter(Boolean).join(" · "),
      ...terms.exceptions, terms.notice,
    ].join("\n");
  } catch {
    return null;
  }
}

export function BookingProtection({ row, risks, admin }: {
  row: Registration; risks: Awaited<ReturnType<typeof bookingRisks>>; admin: boolean;
}) {
  const member = row.bookerMemberId ?? row.memberId;
  const risk = member ? risks.get(member) : undefined;
  const raw = row.answers._snowforceRefund;
  const receipt = typeof raw === "string" ? receiptSummary(raw) : null;
  const id = <input type="hidden" name="registrationId" value={row.id} />;
  return <div className="mt-2 max-w-xs space-y-2 text-xs text-gray-700">
    <p>{attendance[row.attendanceStatus]} {row.attendanceMarkedAt}</p>
    {row.status === "confirmed" && row.attendanceStatus !== "attended" &&
      <details><summary className="cursor-pointer text-blue-700">Record absence / 记录缺席</summary>
        <form action={markAbsence} className="mt-2 flex flex-wrap gap-2">
          {id}
          <select name="attendance" aria-label="Attendance" defaultValue={row.attendanceStatus} className="rounded border p-2">
            {(["unmarked","excused","no_show"] as const).map(key => <option key={key} value={key}>{attendance[key]}</option>)}
          </select>
          <button className="underline">Save / 保存</button>
        </form>
      </details>}
    {member && <details>
      <summary className={risk && risk.level !== "normal" ? "cursor-pointer font-semibold text-amber-800" : "cursor-pointer text-blue-700"}>
        Booker / 下单人 · {labels[risk?.level ?? "normal"]}
      </summary>
      {admin && <form action={setBookingRisk} className="my-2 grid gap-2">
        {id}
        <p>All events · Select Normal to release. 全部活动生效，选正常解除限制。</p>
        <select name="level" aria-label="Booker status" className="rounded border p-2" defaultValue={risk?.level ?? "normal"}>
          {levels.map(key => <option key={key} value={key}>{labels[key]}</option>)}
        </select>
        <textarea name="reason" aria-label="Reason" required maxLength={300} placeholder="Internal reason / 内部原因" className="rounded border p-2" />
        <button className="rounded bg-blue-700 p-2 text-white">Update booker / 更新下单人状态</button>
      </form>}
      {risk?.history.map((item, i) => <p className="mt-2 break-words" key={i}>
        {labels[item.level]} · {item.created_at} · {item.reason} · {item.actor_id}
      </p>)}
    </details>}
    {typeof receipt === "string" && <details><summary className="cursor-pointer text-blue-700">Refund consent / 退款确认记录</summary>
      <p className="whitespace-pre-line break-words">{receipt}</p></details>}
  </div>;
}
