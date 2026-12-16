"use client";
import { bookingNotice, bookingTerms } from "@/lib/registrations/booking-terms";
import { BookingNotice } from "./booking-notice";

import { useEffect, useRef, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/lib/language";
import type { RegisterForEventResult } from "@/lib/registrations/actions";
import type { Bilingual, Event, EventRegistrationQuestion, MemberProfile } from "@/lib/types";
import { registerForEvent } from "@/lib/registrations/actions";
import { createCheckoutSessionAction } from "@/lib/payments/actions";
import { WaiverSignaturePad } from "./waiver-signature-pad";
import { participantQuestions } from "@/lib/registrations/participation";

type Props = {
  event: Event;
  memberProfile?: MemberProfile | null;
  emailConfirmed?: boolean;
};

type AnswerValue = string | boolean | string[];
type FormDataState = Record<string, AnswerValue>;
type FormErrors = Record<string, string>;
type OptionPair = { value: string; label: string };
type PaymentQuote = Extract<RegisterForEventResult, { success: true }>["paymentQuote"];

type EventSelectProps = {
  id: string;
  label: string;
  options: OptionPair[];
  placeholder: string;
  value: string;
  error?: string;
  onChange(value: string): void;
};

function localizedText(value: { en: string; zh: string }, lang: "en" | "zh") {
  return lang === "en" ? value.en || value.zh : value.zh || value.en;
}

function localizedOptionPairs(value: Bilingual<string[]>, lang: "en" | "zh") {
  const pairs: OptionPair[] = [];
  const activeOptions = value[lang];
  const fallbackOptions = lang === "en" ? value.zh : value.en;
  const optionCount = Math.max(value.zh.length, value.en.length);

  for (let index = 0; index < optionCount; index += 1) {
    const canonicalValue = value.zh[index] || value.en[index];
    if (!canonicalValue) continue;

    pairs.push({
      value: canonicalValue,
      label: activeOptions[index] || fallbackOptions[index] || canonicalValue,
    });
  }

  return pairs;
}

function isStringAnswer(value: AnswerValue | undefined): value is string {
  return typeof value === "string";
}

function isBooleanAnswer(value: AnswerValue | undefined): value is boolean {
  return typeof value === "boolean";
}

function isStringArrayAnswer(value: AnswerValue | undefined): value is string[] {
  return Array.isArray(value);
}

function EventSelect({ id, label, options, placeholder, value, error, onChange }: EventSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const selectRef = useRef<HTMLDivElement>(null);
  const selectedOption = options.find((option) => option.value === value);

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent) {
      if (!selectRef.current?.contains(event.target as Node)) setIsOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }

    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  function selectOption(nextValue: string) {
    onChange(nextValue);
    setIsOpen(false);
  }

  return (
    <div ref={selectRef} className="relative">
      <button
        id={id}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setIsOpen(true);
          }
        }}
        className={`flex h-11 w-full items-center justify-between gap-3 rounded-full border bg-white px-5 text-left text-[17px] font-normal transition focus:outline-none focus:ring-4 ${
          error
            ? "border-red-400 focus:border-red-500 focus:ring-red-500/10"
            : "border-black/10 text-[#1d1d1f] hover:border-[#0066cc]/40 focus:border-[#0071e3] focus:ring-[#0071e3]/10"
        }`}
      >
        <span className={selectedOption ? "truncate" : "truncate text-[#7a7a7a]"}>{selectedOption?.label || placeholder}</span>
        <svg aria-hidden="true" viewBox="0 0 16 16" className={`h-4 w-4 shrink-0 text-[#0066cc] transition-transform ${isOpen ? "rotate-180" : ""}`} fill="none">
          <path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {isOpen ? (
        <div role="listbox" aria-label={label} className="absolute z-30 mt-2 max-h-72 w-full overflow-y-auto rounded-[18px] border border-[#dce3ed] bg-white p-2 shadow-[0_18px_42px_rgba(29,29,31,0.16)]">
          <button
            type="button"
            role="option"
            aria-selected={!value}
            onClick={() => selectOption("")}
            className={`flex w-full rounded-xl px-3 py-2.5 text-left text-sm transition ${!value ? "bg-[#e0effe] font-medium text-[#0066cc]" : "text-[#555] hover:bg-[#f5f5f7]"}`}
          >
            {placeholder}
          </button>
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => selectOption(option.value)}
                className={`flex w-full rounded-xl px-3 py-2.5 text-left text-sm transition ${isSelected ? "bg-[#0066cc] font-medium text-white" : "text-[#1d1d1f] hover:bg-[#f0f7ff]"}`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function renderQuestion(
  question: EventRegistrationQuestion,
  value: AnswerValue | undefined,
  onChange: (v: AnswerValue) => void,
  error: string | undefined,
  lang: "en" | "zh",
) {
  const label = localizedText(question.label, lang);
  const helpText = localizedText(question.helpText, lang);
  const options = localizedOptionPairs(question.options, lang);
  const inputClass = `input-field ${error ? "border-red-400 focus:border-red-500 focus:ring-red-500" : ""}`;

  if (question.type === "single_choice") {
    return (
      <div key={question.key}>
        <p className="label">
          {label} {question.required && <span className="text-red-500">*</span>}
        </p>
        <EventSelect
          id={`field-${question.key}`}
          label={label}
          options={options}
          placeholder={lang === "en" ? "Select an option" : "请选择选项"}
          value={isStringAnswer(value) ? value : ""}
          error={error}
          onChange={onChange}
        />
        {helpText && <p className="mt-1 text-xs text-gray-500">{helpText}</p>}
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      </div>
    );
  }

  if (question.type === "yes_no") {
    return (
      <div key={question.key}>
        <label className="label" htmlFor={`field-${question.key}`}>
          {label} {question.required && <span className="text-red-500">*</span>}
        </label>
        <select
          id={`field-${question.key}`}
          className={inputClass}
          value={isBooleanAnswer(value) ? String(value) : ""}
          aria-invalid={Boolean(error) || undefined}
          onChange={(e) => {
            if (e.target.value === "true") onChange(true);
            if (e.target.value === "false") onChange(false);
            if (e.target.value === "") onChange("");
          }}
        >
          <option value="">{lang === "en" ? "-- Select --" : "-- 请选择 --"}</option>
          <option value="true">{lang === "en" ? "Yes" : "是"}</option>
          <option value="false">{lang === "en" ? "No" : "否"}</option>
        </select>
        {helpText && <p className="mt-1 text-xs text-gray-500">{helpText}</p>}
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      </div>
    );
  }

  if (question.type === "multiple_choice") {
    const selected = isStringArrayAnswer(value) ? value : [];

    return (
      <div key={question.key}>
        <fieldset>
          <legend className="label">
            {label} {question.required && <span className="text-red-500">*</span>}
          </legend>
          <div className="space-y-2">
            {options.map((option) => (
              <label key={option.value} className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-snow-600 focus:ring-snow-500"
                  checked={selected.includes(option.value)}
                  value={option.value}
                  aria-invalid={Boolean(error) || undefined}
                  onChange={(e) => {
                    onChange(e.target.checked ? [...selected, option.value] : selected.filter((item) => item !== option.value));
                  }}
                />
                <span className="text-sm text-gray-700">{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {helpText && <p className="mt-1 text-xs text-gray-500">{helpText}</p>}
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      </div>
    );
  }

  const inputType = question.type === "phone" ? "tel" : question.type;

  return (
    <div key={question.key}>
      <label className="label" htmlFor={`field-${question.key}`}>
        {label} {question.required && <span className="text-red-500">*</span>}
      </label>
      <input
        id={`field-${question.key}`}
        type={inputType}
        className={inputClass}
        value={isStringAnswer(value) ? value : ""}
        aria-invalid={Boolean(error) || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {helpText && <p className="mt-1 text-xs text-gray-500">{helpText}</p>}
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}

export function RegistrationForm({ event, memberProfile = null, emailConfirmed = false }: Props) {
  const { lang, t } = useLanguage();
  const searchParams = useSearchParams();
  const [isSubmitting, startTransition] = useTransition();
  const [formData, setFormData] = useState<FormDataState>({});
  const [registrationKind, setRegistrationKind] = useState<"self" | "proxy">("self");
  const requestKey = useRef<string | undefined>(undefined);
  const questions = participantQuestions(event.registrationQuestions, registrationKind);
  const [consent, setConsent] = useState(false);
  const [waiverScrolled, setWaiverScrolled] = useState(false);
  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [typedName, setTypedName] = useState("");
  const [handwrittenSignatureDataUrl, setHandwrittenSignatureDataUrl] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [pendingConfirmation, setPendingConfirmation] = useState<"email" | "member">("email");
  const [pendingRegistrationId, setPendingRegistrationId] = useState("");
  const [paymentQuote, setPaymentQuote] = useState<PaymentQuote>(undefined);
  const [registrationCompleted, setRegistrationCompleted] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const paymentCancelled = searchParams?.get("payment") === "cancelled";
  const [showWaiverModal, setShowWaiverModal] = useState(false);

  useEffect(() => {
    if (!showWaiverModal) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setShowWaiverModal(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showWaiverModal]);

  function updateField(key: string, value: AnswerValue) {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }));
  }

  function isValidChoice(question: EventRegistrationQuestion, value: string) {
    const options = [...question.options.en, ...question.options.zh];
    return options.includes(value);
  }

  function submitRegistration(input: { consentGiven: boolean; waiverTextEn?: string; waiverTextSha?: string; typedName?: string; handwrittenSignatureDataUrl?: string }) {
    startTransition(async () => {
      try {
        const result = await registerForEvent(event.slug, {
          answers: formData,
          consentGiven: input.consentGiven,
          refundTerms: input.consentGiven ? JSON.stringify(bookingTerms(event, lang)) : undefined,
          lang,
          couponCode,
          registrationKind,
          clientRequestKey: requestKey.current ??= crypto.randomUUID(),
          proxyConsent: registrationKind === "proxy" && consent,
          ...(input.waiverTextEn && {
            waiverTextEn: input.waiverTextEn,
            waiverTextSha: input.waiverTextSha,
            typedName: input.typedName,
            handwrittenSignatureDataUrl: input.handwrittenSignatureDataUrl,
          }),
        });
        if (result.success) {
          setShowWaiverModal(false);
          setPendingEmail(result.email);
          setPendingConfirmation(result.confirmation);
          setPendingRegistrationId(result.pendingRegistrationId);
          setPaymentQuote(result.paymentQuote);
          setDuplicateWarning(result.duplicateWarning ?? false);
        } else {
          setServerError(result.error || t({ en: "Registration failed", zh: "报名失败" }));
        }
      } catch {
        setServerError(t({ en: "Something went wrong. Please try again.", zh: "发生错误，请重试。" }));
      }
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError("");

    const newErrors: FormErrors = {};

    for (const question of questions) {
      const value = formData[question.key];
      const missing =
        value === undefined ||
        (typeof value === "string" && value.trim() === "") ||
        (Array.isArray(value) && value.length === 0);

      if (question.required && missing) {
        newErrors[question.key] = t({ en: "This field is required", zh: "此字段为必填" });
        continue;
      }

      if (missing) continue;

      if (question.type === "yes_no" && typeof value !== "boolean") {
        newErrors[question.key] = t({ en: "Please choose yes or no", zh: "请选择是或否" });
      }

      if (question.type === "single_choice" && (!isStringAnswer(value) || !isValidChoice(question, value))) {
        newErrors[question.key] = t({ en: "Please select a valid option", zh: "请选择有效选项" });
      }

      if (
        question.type === "multiple_choice" &&
        (!isStringArrayAnswer(value) || value.some((item) => !isValidChoice(question, item)))
      ) {
        newErrors[question.key] = t({ en: "Please select valid options", zh: "请选择有效选项" });
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    if (event.waiverTextEn && registrationKind === "self") {
      setShowWaiverModal(true);
    } else {
      if (!consent) {
        setErrors({ consent: t({ en: "You must agree to the terms", zh: "请同意相关条款" }) });
        return;
      }
      submitRegistration({ consentGiven: true });
    }
  }

  function handleConfirmWaiver() {
    const newErrors: FormErrors = {};

    if (!waiverScrolled) {
      newErrors.waiverScrolled = t({ en: "Please scroll to the bottom of the waiver", zh: "请滚动到免责声明底部" });
    }
    if (!waiverAccepted) {
      newErrors.waiverAccepted = t({ en: "You must accept the waiver", zh: "请接受免责声明" });
    }
    if (!typedName.trim()) {
      newErrors.typedName = t({ en: "Please type your full name as your electronic signature", zh: "请键入全名作为电子签名" });
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    submitRegistration({
      consentGiven: true,
      waiverTextEn: event.waiverTextEn!,
      waiverTextSha: event.waiverTextSha ?? undefined,
      typedName: typedName.trim(),
      handwrittenSignatureDataUrl,
    });
  }

  if (pendingEmail && event.paymentModel === "free") {
    if (pendingConfirmation === "member") {
      return (
        <div className="card border-green-200 bg-green-50 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
            <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeWidth={2} d="M5 13l4 4L19 7"/></svg>
          </div>
          <h3 className="mt-4 text-lg font-semibold text-green-800">
            {t({ en: "Confirm in your member home", zh: "请前往会员主页确认" })}
          </h3>
          <p className="mt-2 text-sm text-green-700">
            {t({
              en: `Your registration for ${t(event.title)} is waiting in your member home. Click Confirm there to complete it.`,
              zh: `${t(event.title)} 的报名已提交到会员主页，请在那里点击确认完成报名。`,
            })}
          </p>
          {duplicateWarning && <p role="status" className="mt-3 text-sm text-amber-800">{t({ en: "A similar attendee already has a ticket. Check your friends’ registrations before confirming another ticket.", zh: "已有资料相近的参加者，请先核对朋友的报名，再确认新票据。" })}</p>}
          <p className="mt-2 text-xs text-green-600">
            {t({
              en: "No second email verification is needed while you are logged in.",
              zh: "登录状态下不需要再次邮箱验证。",
            })}
          </p>
          <a href="/member" className="mt-4 inline-flex rounded-full bg-green-700 px-5 py-2 text-sm font-semibold text-white">
            {t({ en: "Go to member home", zh: "前往会员主页" })}
          </a>
        </div>
      );
    }

    return (
      <div className="card border-green-200 bg-green-50 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
          <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeWidth={2} d="M5 13l4 4L19 7"/></svg>
        </div>
        <h3 className="mt-4 text-lg font-semibold text-green-800">
          {t({ en: "Check your email", zh: "请查看邮箱" })}
        </h3>
        <p className="mt-2 text-sm text-green-700">
          {t({
            en: `We sent a confirmation link to ${pendingEmail}. Click it to complete your registration for ${t(event.title)}.`,
            zh: `我们已发送确认链接至 ${pendingEmail}。点击邮件链接后才会完成 ${t(event.title)} 的报名。`,
          })}
        </p>
        <p className="mt-2 text-xs text-green-600">
          {t({
            en: "Your registration will not appear in the admin list until the email is confirmed.",
            zh: "确认邮箱前，这条报名不会进入后台名单。",
          })}
        </p>
      </div>
    );
  }

  if (registrationCompleted) {
    return (
      <div className="card border-green-200 bg-green-50 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
          <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeWidth={2} d="M5 13l4 4 5-5L21 6"/></svg>
        </div>
        <h3 className="mt-4 text-lg font-semibold text-green-800">
          {t({ en: "Registration complete", zh: "报名已完成" })}
        </h3>
        <p className="mt-2 text-sm text-green-700">
          {t({
            en: "Your coupon covered the full amount. No payment was required.",
            zh: "优惠码已抵扣全部金额，无需支付。",
          })}
        </p>
        <a href="/member" className="mt-4 inline-flex rounded-full bg-green-700 px-5 py-2 text-sm font-semibold text-white">
          {t({ en: "View in member home", zh: "前往会员主页查看" })}
        </a>
      </div>
    );
  }

  if (pendingRegistrationId && event.paymentModel !== "free") {
    const originalAmount = event.paymentModel === "deposit" ? event.depositAmount : event.fullPaymentAmount;
    const amount = paymentQuote?.finalAmount ?? originalAmount;
    const currency = (paymentQuote?.currency ?? event.depositCurrency).toUpperCase();
    const isFree = amount === 0;
    const label =
      isFree
        ? t({ en: "Complete registration for free", zh: "免费完成报名" })
        : event.paymentModel === "deposit"
        ? t({ en: `Pay deposit ${amount ?? ""} ${currency}`, zh: `支付押金 ${amount ?? ""} ${currency}` })
        : t({ en: `Pay full ${amount ?? ""} ${currency}`, zh: `支付全款 ${amount ?? ""} ${currency}` });

    return (
      <div className="card border-blue-200 bg-blue-50 text-center">
        {duplicateWarning && <p role="status" className="mb-3 text-sm text-amber-800">{t({ en: "A similar attendee already has a ticket. Check your friends’ registrations before paying for another ticket.", zh: "已有资料相近的参加者，请先核对朋友的报名，再支付新票据。" })}</p>}
        <h3 className="text-lg font-semibold text-blue-950">
          {isFree ? t({ en: "Coupon applied", zh: "优惠码已应用" }) : t({ en: "Payment required", zh: "需要支付" })}
        </h3>
        <p className="mt-2 text-sm text-blue-900">
          {isFree
            ? t({
                en: "Your coupon covers the full amount. Complete the registration below—no Stripe payment is needed.",
                zh: "优惠码已抵扣全部金额。点击下方即可完成报名，无需通过 Stripe 支付。",
              })
            : t({
                en: "Your registration is pending payment. Click below to pay via Stripe.",
                zh: "你的报名待支付，点击下方按钮通过 Stripe 完成。",
              })}
        </p>
        {paymentQuote ? (
          <dl aria-label={t({ en: "Coupon price summary", zh: "优惠价格明细" })} className="mx-auto mt-4 max-w-xs space-y-2 rounded-xl border border-blue-200 bg-white/70 p-4 text-sm text-blue-950">
            <div className="flex items-center justify-between gap-4">
              <dt>{t({ en: "Original price", zh: "原价" })}</dt>
              <dd className="text-gray-500 line-through">{paymentQuote.originalAmount} {currency}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt>{t({ en: `Coupon ${paymentQuote.code}`, zh: `优惠码 ${paymentQuote.code}` })}</dt>
              <dd>-{paymentQuote.discountAmount} {currency}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-blue-200 pt-2 font-semibold">
              <dt>{t({ en: "Amount due", zh: "应付金额" })}</dt>
              <dd>{isFree ? t({ en: "Free", zh: "免费" }) : `${paymentQuote.finalAmount} ${currency}`}</dd>
            </div>
          </dl>
        ) : null}
        {checkoutError && <p role="alert" className="mt-2 text-sm text-red-700">{checkoutError}</p>}
        <button
          type="button"
          disabled={checkoutLoading}
          onClick={async () => {
            setCheckoutLoading(true);
            setCheckoutError("");
            try {
              const formData = new FormData();
              formData.append("pendingRegistrationId", pendingRegistrationId);
              const result = await createCheckoutSessionAction(formData);
              if (result.success) {
                if (result.completed) {
                  setRegistrationCompleted(true);
                  setCheckoutLoading(false);
                } else if (result.url) {
                  window.location.href = result.url;
                } else {
                  setCheckoutLoading(false);
                  setCheckoutError(t({ en: "Could not open payment. Please try again.", zh: "暂时无法打开付款页面，请重试。" }));
                }
              } else {
                setCheckoutLoading(false);
                setCheckoutError(result.error);
              }
            } catch {
              setCheckoutLoading(false);
              setCheckoutError(t({ en: "Could not open payment. Your registration is saved. Please try again or resume payment from your member home.", zh: "暂时无法打开付款页面。报名资料已保存，请重试或前往会员主页继续支付。" }));
            }
          }}
          className="mt-4 inline-flex rounded-full bg-blue-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {checkoutLoading ? t({ en: "Redirecting...", zh: "跳转中..." }) : label}
        </button>
      </div>
    );
  }

  if (!memberProfile) {
    return (
      <div className="card border-blue-200 bg-blue-50">
        <h3 className="text-lg font-semibold text-blue-950">
          {t({ en: "Member sign-in required", zh: "请先登录会员" })}
        </h3>
        <p className="mt-2 text-sm leading-6 text-blue-900">
          {t({
            en: "SnowForce event registration is member-only. Sign in or create a member account, verify your email, then return here to submit and confirm your registration.",
            zh: "SnowForce 活动报名仅限会员。请登录或注册会员，完成邮箱验证后回到这里提交并确认报名。",
          })}
        </p>
        <a href={`/member?next=/events/${event.slug}`} className="mt-4 inline-flex rounded-full bg-blue-700 px-5 py-2 text-sm font-semibold text-white">
          {t({ en: "Sign in to register", zh: "登录后报名" })}
        </a>
      </div>
    );
  }

  if (!emailConfirmed) {
    return (
      <div className="card border-amber-200 bg-amber-50">
        <h3 className="text-lg font-semibold text-amber-900">
          {t({ en: "Verify your email to register as a member", zh: "请先验证邮箱再使用会员报名" })}
        </h3>
        <p className="mt-2 text-sm leading-6 text-amber-800">
          {t({
            en: "SnowForce member registration uses your saved profile, so your account email must be verified first.",
            zh: "会员报名会使用你保存的资料，因此需要先完成邮箱验证。",
          })}
        </p>
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="card space-y-5">
        <h3 className="text-lg font-semibold text-gray-900">
          {t({ en: "Register for this Event", zh: "报名参加此活动" })}
        </h3>

        {event.allowProxyRegistrations ? (
          <fieldset className="space-y-3">
            <legend className="label">{t({ en: "Who is attending?", zh: "谁参加活动？" })}</legend>
            <div className="flex flex-wrap gap-4">
              {(["self", "proxy"] as const).map((kind) => <label key={kind} className="flex min-h-11 items-center gap-2 text-sm">
                <input type="radio" name="registrationKind" value={kind} checked={registrationKind === kind}
                  disabled={isSubmitting}
                  onChange={() => { setRegistrationKind(kind); setFormData({}); setConsent(false); setTypedName(""); setHandwrittenSignatureDataUrl(""); setErrors({}); requestKey.current = undefined; }} />
                {t(kind === "self" ? { en: "Myself", zh: "为自己报名" } : { en: "A friend", zh: "替朋友报名" })}
              </label>)}
            </div>
            {registrationKind === "proxy" && <p className="text-sm leading-6 text-gray-600">
              {t({ en: "Event contact: ", zh: "活动联系方式：" })}
              <a href="mailto:hello@snow-force.com" className="underline">hello@snow-force.com</a>
              {t({ en: ". Enter your friend’s own answers. Each friend has a separate payment and must personally accept their invitation before check-in.", zh: "。请填写您朋友的答案。每位朋友需单独付款，且必须在活动签到前亲自接受邀请。" })}
            </p>}
          </fieldset>
        ) : null}

        {event.requiresApproval && registrationKind === "proxy" && <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t({ en: "Each friend’s payment reserves a place for staff review. Payment alone does not approve attendance. Your friend must also accept their personal invitation. If declined, contact staff for a refund under the event terms.", zh: "每位朋友付款后预留名额并等待工作人员审核，付款不代表获准参加。朋友还需亲自确认邀请。如未获批准，请按活动条款联系工作人员退款。" })}</p>}

        {paymentCancelled && event.paymentModel !== "free" ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            {t({
              en: "Payment was cancelled. You can submit again here or resume payment from your member home while the pending registration is still active.",
              zh: "支付已取消。你可以在这里重新提交，或在待确认报名仍有效时前往会员主页继续支付。",
            })}
          </div>
        ) : null}

        {questions.map((question) =>
          renderQuestion(question, formData[question.key], (v) => updateField(question.key, v), errors[question.key], lang),
        )}

        {event.paymentModel !== "free" ? (
          <div>
            <label className="label" htmlFor="coupon-code">
              {t({ en: "Coupon code (optional)", zh: "优惠码（选填）" })}
            </label>
            <input
              id="coupon-code"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              maxLength={32}
              autoCapitalize="characters"
              className="input-field"
              placeholder={t({ en: "Enter coupon code", zh: "输入优惠码" })}
            />
            <p className="mt-1 text-xs text-gray-500">
              {t({ en: "The discount will be checked securely when you continue to payment.", zh: "继续付款时将安全验证并计算优惠。" })}
            </p>
          </div>
        ) : null}

        {(!event.waiverTextEn || registrationKind === "proxy") && (
          <div>
            <BookingNotice event={event} lang={lang} />
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-snow-600 focus:ring-snow-500"
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  if (errors.consent) setErrors((prev) => ({ ...prev, consent: "" }));
                }}
              />
              <span className="text-sm text-gray-600">
                {t(registrationKind === "proxy" ? {
                  en: "My friend has permitted me to submit these details. They will accept the event terms and sign their own waiver separately. This does not opt them into marketing or photo consent.",
                  zh: "朋友已同意我代为提交这些资料。朋友将独立接受活动条款并签署免责；这不代表同意营销订阅或肖像授权。",
                } : {
                  en: "I agree to the event terms and understand that SnowForce will use my contact information for event communications only.",
                  zh: "我同意活动条款，并了解 SnowForce 仅会将我的联系信息用于本次活动沟通。",
                })} {bookingNotice[lang]}
              </span>
            </label>
            {errors.consent && <p className="mt-1 text-xs text-red-500">{errors.consent}</p>}
          </div>
        )}

        {serverError && (
          <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{serverError}</div>
        )}

        <button type="submit" className="btn-primary flex w-full items-center justify-center gap-2" disabled={isSubmitting}>
          {isSubmitting && (
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          )}
          {isSubmitting
            ? t({ en: "Submitting...", zh: "提交中..." })
            : t({ en: "Submit Registration", zh: "提交报名" })}
        </button>
      </form>

      {showWaiverModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowWaiverModal(false)} />
          <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="border-b px-6 py-4">
              <h2 className="text-lg font-semibold text-gray-900">
                {t({ en: "Waiver & Release of Liability", zh: "免责声明与责任豁免" })}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                {t({ en: "Please read carefully and accept below to complete your registration.", zh: "请仔细阅读并接受以下条款以完成报名。" })}
              </p>
            </div>

            <div
              className="flex-1 overflow-y-auto px-6 py-4 text-sm text-gray-700"
              onScroll={(e) => {
                const el = e.currentTarget;
                if (el.scrollTop + el.clientHeight >= el.scrollHeight - 5) {
                  setWaiverScrolled(true);
                }
              }}
            >
              {event.waiverTextEn!.split("\n").map((line, i) => (
                <p key={i} className="mb-2 last:mb-0">{line || "\u00A0"}</p>
              ))}
            </div>

            <div className="border-t px-6 py-4 space-y-3">
              {!waiverScrolled && (
                <p className="text-xs text-gray-500">
                  {t({ en: "Scroll to the bottom of the waiver to continue.", zh: "请滚动到免责声明底部以继续。" })}
                </p>
              )}

              <BookingNotice event={event} lang={lang} />
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  disabled={!waiverScrolled}
                  checked={waiverAccepted}
                  onChange={(e) => {
                    setWaiverAccepted(e.target.checked);
                    if (errors.waiverAccepted) setErrors((prev) => ({ ...prev, waiverAccepted: "" }));
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-snow-600 focus:ring-snow-500 disabled:opacity-40"
                />
                <span className="text-sm text-gray-600">
                  {t({
                    en: "I have read and understood the terms of this Release Agreement.",
                    zh: "我已阅读并理解本免责声明的条款。",
                  })} {bookingNotice[lang]}
                </span>
              </label>
              {errors.waiverAccepted && <p className="text-xs text-red-500">{errors.waiverAccepted}</p>}

              <div>
                <label className="block text-sm text-gray-600">
                  {t({ en: "Full name (electronic signature)", zh: "全名（电子签名）" })}
                  <input
                    type="text"
                    value={typedName}
                    onChange={(e) => {
                      setTypedName(e.target.value);
                      if (errors.typedName) setErrors((prev) => ({ ...prev, typedName: "" }));
                    }}
                    placeholder={t({ en: "Type your full name", zh: "请键入全名" })}
                    className="mt-1 w-full rounded border border-gray-200 px-3 py-2 text-sm"
                  />
                </label>
                {errors.typedName && <p className="text-xs text-red-500">{errors.typedName}</p>}
              </div>

              <WaiverSignaturePad
                onChange={(value) => {
                  setHandwrittenSignatureDataUrl(value);
                }}
                lang={lang}
                typedName={typedName}
              />
            </div>

            <div className="flex justify-end gap-3 border-t px-6 py-4">
              <button
                type="button"
                onClick={() => setShowWaiverModal(false)}
                className="rounded-full px-5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
              >
                {t({ en: "Cancel", zh: "取消" })}
              </button>
              <button
                type="button"
                onClick={handleConfirmWaiver}
                disabled={isSubmitting}
                className="btn-primary flex items-center gap-2"
              >
                {isSubmitting && (
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                )}
                {isSubmitting
                  ? t({ en: "Submitting...", zh: "提交中..." })
                  : t({ en: "Confirm & Submit", zh: "确认并提交" })}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
