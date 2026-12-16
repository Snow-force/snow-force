import { bookingTerms } from "@/lib/registrations/booking-terms";
import type { Event } from "@/lib/types";

export function BookingNotice({ event, lang }: { event: Event; lang: "zh" | "en" }) {
  const terms = bookingTerms(event, lang);
  return <div className="space-y-1 text-sm leading-6 text-gray-700">
    <p>{[terms.date, terms.time, terms.meeting, terms.location].filter(Boolean).join(" · ")}</p>
    {terms.exceptions.map((text, i) => <p className="whitespace-pre-line" key={i}>{text}</p>)}
    <a href="/refund-policy" className="underline" target="_blank" rel="noreferrer">
      {lang === "zh" ? "查看完整退款政策" : "Read the full refund policy"}
    </a>
  </div>;
}
