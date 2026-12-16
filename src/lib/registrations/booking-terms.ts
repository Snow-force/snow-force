import type { Event } from "@/lib/types";

export const bookingNotice = {
  en: "I confirm the event date and meeting details and accept the cancellation deadlines and refund terms, including for a no-show. Unless the event says otherwise, cancellation costs 50% 8–14 days before the event and 100% within 7 days or on the day. Contact SnowForce if you cannot attend.",
  zh: "我已核对活动日期和集合安排，同意取消时限和退款条款，个人未到场也按活动条款处理。除活动另有规定外，活动前 8–14 日取消收取 50%，前 7 日内或当天取消收取 100%。无法参加请联系 SnowForce。",
};

export function bookingTerms(event: Event, lang: "zh" | "en") {
  return {
    version: "refund-v1", lang, event: event.slug, title: event.title?.[lang],
    date: event.eventDate, time: event.meetTime, meeting: event.meetLocation?.[lang],
    location: event.activityLocation?.[lang], notice: bookingNotice[lang],
    exceptions: (event.detailModules ?? []).filter(row => row.type === "refund")
      .map(row => row.displayMode === "list" ? row.items[lang].join("\n") : row.content[lang]).filter(Boolean),
  };
}

export function acceptance(event: Event, lang: "zh" | "en", submitted: unknown) {
  const terms = bookingTerms(event, lang);
  if (submitted !== JSON.stringify(terms)) return null;
  return JSON.stringify({ ...terms, acceptedAt: new Date().toISOString() });
}

export const reloadTerms = "Reload and confirm the current refund terms. 请刷新页面并确认最新退款条款。";
