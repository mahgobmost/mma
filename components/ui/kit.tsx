"use client";
// The product's component kit. One place, one look: every value here is a token from app/globals.css,
// so a screen that uses these cannot drift from the system, and the dark theme needs no second copy.
//
// Rules the components keep so pages do not have to: a label above every field, help text under it, an
// error that replaces the help, a table that says what is missing instead of rendering nothing, and a
// button that shows it is working instead of accepting a second click.
import { useEffect, useId, useState, type CSSProperties, type FocusEvent, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { withoutRepeatedTitle } from "@/lib/ui/error-text";

/* ---------------------------------------------------------------- tokens */

const t = {
  page: "var(--surface-page)",
  card: "var(--surface-card)",
  sunken: "var(--surface-sunken)",
  text: "var(--text-primary)",
  text2: "var(--text-secondary)",
  muted: "var(--text-muted)",
  disabled: "var(--text-disabled)",
  onAccent: "var(--text-on-accent)",
  accent: "var(--accent-solid)",
  accentHover: "var(--accent-solid-hover)",
  accentText: "var(--accent-text)",
  accentSoft: "var(--accent-soft)",
  lineHair: "var(--border-hair)",
  line: "var(--border-default)",
  lineStrong: "var(--border-strong)",
  rField: "var(--radius-field)",
  rCard: "var(--radius-card)",
  rPill: "var(--radius-pill)",
  shadowCard: "var(--shadow-card)",
  shadowRaised: "var(--shadow-raised)",
} as const;

const font = "var(--font-body)";
const fontDisplay = "var(--font-heading)";

/* ---------------------------------------------------------------- button */

type ButtonKind = "primary" | "secondary" | "tertiary" | "destructive";

export function Button({
  children,
  kind = "primary",
  loading = false,
  disabled = false,
  full = false,
  size = "md",
  type = "button",
  onClick,
  title,
  why,
  href,
  prefetch,
}: {
  children: ReactNode;
  kind?: ButtonKind;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  size?: "sm" | "md";
  type?: "button" | "submit";
  onClick?: () => void;
  title?: string;
  /**
   * ليه الزرار مقفول. بيتكتب في الـDOM كـ`data-why` وبيظهر كـ`title`، لأن زرار رمادي من غير سبب
   * معناه «دوس وشوف» — والمستخدم مش عارف يشوف إيه.
   */
  why?: string;
  /** A button that goes somewhere. It renders as a link, never a button inside a link. */
  href?: string;
  prefetch?: boolean;
}) {
  const off = disabled || loading;
  const skin: Record<ButtonKind, CSSProperties> = {
    primary: { background: t.accent, color: t.onAccent, border: `1px solid ${t.accent}` },
    secondary: { background: t.card, color: t.text, border: `1px solid ${t.line}` },
    tertiary: { background: "transparent", color: t.accentText, border: "1px solid transparent" },
    destructive: { background: "var(--error)", color: "#ffffff", border: "1px solid var(--error)" },
  };
  // A link is not a button and a button inside a link is not either: `<a><button>` nests interactive
  // content, which breaks focus order and leaves keyboard and screen-reader users with two stops for one
  // action. The skin is the same either way; only the element changes.
  const skinStyle: CSSProperties = {
    ...skin[kind],
    // A disabled button that keeps its accent colour reads as a working button: the merchant presses it,
    // nothing happens, and the only explanation was a tooltip a phone never shows. Off is grey.
    ...(off ? { background: t.sunken, color: t.muted, border: `1px solid ${t.line}` } : {}),
    fontFamily: font,
    fontSize: size === "sm" ? "var(--text-13)" : "var(--text-sm)",
    fontWeight: "var(--weight-strong)" as unknown as number,
    borderRadius: t.rField,
    padding: size === "sm" ? "6px 12px" : "10px 18px",
    minHeight: size === "sm" ? 32 : 40,
    width: full ? "100%" : undefined,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    cursor: off ? "not-allowed" : "pointer",
    opacity: 1,
    textDecoration: "none",
    transition: "background 150ms ease, opacity 150ms ease, border-color 150ms ease",
  };
  const hover = {
    onMouseEnter: (event: MouseEvent<HTMLElement>) => {
      if (off) return;
      if (kind === "primary") event.currentTarget.style.background = t.accentHover;
      if (kind === "secondary") event.currentTarget.style.background = t.sunken;
    },
    onMouseLeave: (event: MouseEvent<HTMLElement>) => {
      if (off) return;
      if (kind === "primary") event.currentTarget.style.background = t.accent;
      if (kind === "secondary") event.currentTarget.style.background = t.card;
    },
  };
  const inner = (
    <>
      {loading ? (
        <span
          aria-hidden="true"
          style={{ width: 14, height: 14, borderRadius: 999, border: "2px solid currentColor", borderTopColor: "transparent", animation: "kit-spin .7s linear infinite" }}
        />
      ) : null}
      {children}
    </>
  );
  // A closed button that goes somewhere stays closed: a link that still navigates while it looks off is
  // the same lie as a button that looks on and does nothing.
  if (href && off) {
    return (
      <span className="kit-btn" title={title ?? why} data-why={why} aria-disabled="true" style={skinStyle}>
        {inner}
      </span>
    );
  }
  if (href) {
    return (
      <Link href={href} prefetch={prefetch} className="kit-btn" title={title ?? why} data-why={why} style={skinStyle} {...hover}>
        {inner}
      </Link>
    );
  }
  return (
    <button
      className="kit-btn"
      type={type}
      onClick={onClick}
      disabled={off}
      title={title ?? why}
      data-why={why}
      aria-busy={loading || undefined}
      style={skinStyle}
      {...hover}
    >
      {inner}
    </button>
  );
}

/* ---------------------------------------------------------------- fields */

export function Field({
  label,
  help,
  error,
  required,
  htmlFor,
  children,
}: {
  label: string;
  help?: string;
  error?: string | null;
  required?: boolean;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
      <label htmlFor={htmlFor} style={{ fontSize: "var(--text-13)", fontWeight: "var(--weight-strong)" as unknown as number, color: t.text }}>
        {label}
        {required ? <span style={{ color: "var(--error)", marginInlineStart: 3 }}>*</span> : null}
      </label>
      {children}
      {error ? (
        <span id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" style={{ fontSize: "var(--text-xs)", color: "var(--error)", display: "flex", gap: 5, alignItems: "center" }}>
          <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 999, background: "var(--danger-graphic)" }} />
          {error}
        </span>
      ) : help ? (
        // The help line has an id so the field can point at it: a closed field whose reason is written but
        // not associated is a reason a screen reader never reads.
        <span id={htmlFor ? `${htmlFor}-help` : undefined} style={{ fontSize: "var(--text-xs)", color: t.muted }}>{help}</span>
      ) : null}
    </div>
  );
}

const fieldSkin = (invalid: boolean): CSSProperties => ({
  fontFamily: font,
  fontSize: "var(--text-sm)",
  color: t.text,
  background: t.card,
  border: `1px solid ${invalid ? "var(--error)" : t.line}`,
  borderRadius: t.rField,
  padding: "9px 12px",
  minHeight: 40,
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
  outline: "none",
});

export function Input({
  label,
  value,
  onChange,
  placeholder,
  help,
  error,
  invalid,
  required,
  type = "text",
  inputMode,
  min,
  max,
  onFocus,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  /**
   * A field the person can see and read but not change.
   *
   * A hidden field is read as «this product has no such setting», so a member asks where it is instead of
   * learning it is not hers. The field stays, dims, and its `help` says why it is closed.
   */
  disabled?: boolean;
  placeholder?: string;
  help?: string;
  error?: string | null;
  /**
   * The field is wrong, and the sentence is already on the screen somewhere else.
   *
   * A refusal that belongs beside the button was printed twice — once in the banner, once under the field —
   * and reading the same line twice is not twice the information. The field still says it is invalid, to a
   * screen reader and in its own frame; it just does not say the sentence again.
   */
  invalid?: boolean;
  required?: boolean;
  type?: string;
  inputMode?: "text" | "numeric" | "tel" | "email";
  /** حد الحقل الرقمي: من نفس تعريف `RULES` في `lib/validation/range`، مش رقم مكتوب في الشاشة. */
  min?: number;
  max?: number;
  /** سلوك عند دخول المؤشر: حقل متعبّي بقيمة افتراضية بيتحدد كله عشان أول رقم يستبدله. */
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
}) {
  const id = useId();
  const wrong = Boolean(error) || Boolean(invalid);
  return (
    <Field label={label} help={help} error={error} required={required} htmlFor={id}>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        min={min}
        max={max}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        // A field closed because of a permission says why through the line beside it, not only in its colour.
        aria-describedby={disabled && help ? `${id}-help` : undefined}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        // A red frame alone tells a screen reader nothing, and a form that answers only with a colour is a
        // form that answered nobody. The field says it is invalid, and the message is announced.
        aria-invalid={wrong ? true : undefined}
        aria-errormessage={error ? `${id}-error` : undefined}
        style={disabled ? { ...fieldSkin(wrong), background: "var(--surface-sunken, #f4f4f2)", color: "var(--text-muted)", cursor: "not-allowed" } : fieldSkin(wrong)}
      />
    </Field>
  );
}

export function Textarea({
  label,
  value,
  onChange,
  rows = 4,
  help,
  error,
  invalid,
  required,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  rows?: number;
  help?: string;
  error?: string | null;
  /** الحقل غلط والرسالة معروضة في مكان تاني — نفس معنى `invalid` في `Input`. */
  invalid?: boolean;
  required?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  const wrong = Boolean(error) || Boolean(invalid);
  return (
    <Field label={label} help={help} error={error} required={required} htmlFor={id}>
      <textarea
        id={id}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={wrong ? true : undefined}
        aria-errormessage={error ? `${id}-error` : undefined}
        style={{ ...fieldSkin(wrong), resize: "vertical", lineHeight: 1.6 }}
      />
    </Field>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  help,
  error,
  required,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  options: { value: string; label: string }[];
  help?: string;
  error?: string | null;
  required?: boolean;
  /** مقفول بقرار: الاختيار مش من حق اللي قاعد. السبب بيتقال في `help`، مش في `title` بس. */
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} help={help} error={error} required={required} htmlFor={id}>
      <select
        id={id}
        value={value}
        disabled={disabled}
        // السبب مكتوب جنب الحقل (`help`)، والـselect بيشاور عليه — زر/حقل مقفول بلا سبب مش مسموح.
        aria-describedby={disabled && help ? `${id}-help` : undefined}
        onChange={(event) => onChange(event.target.value)}
        style={fieldSkin(Boolean(error))}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/* ---------------------------------------------------------------- surfaces */

export function Card({
  title,
  description,
  actions,
  children,
  padding = "var(--space-6)",
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
  padding?: string;
}) {
  return (
    <section className="kit-card" style={{ background: t.card, border: `1px solid ${t.lineHair}`, borderRadius: t.rCard, boxShadow: t.shadowCard, height: "100%", display: "flex", flexDirection: "column", minWidth: 0 }}>
      {title || actions ? (
        <header style={{ display: "flex", alignItems: "flex-start", gap: 12, justifyContent: "space-between", padding, paddingBottom: children ? 0 : padding, borderBottom: children ? `1px solid ${t.lineHair}` : "none" }}>
          <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
            {title ? <h3 style={{ margin: 0, fontSize: "var(--text-base)", fontWeight: "var(--weight-title)" as unknown as number, color: t.text }}>{title}</h3> : null}
            {description ? <p style={{ margin: 0, fontSize: "var(--text-13)", color: t.muted, lineHeight: 1.6 }}>{description}</p> : null}
          </div>
          {actions ? <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>{actions}</div> : null}
        </header>
      ) : null}
      {children ? <div style={{ padding: title || actions ? "var(--space-5) var(--space-6) var(--space-6)" : padding, flex: 1, minWidth: 0 }}>{children}</div> : null}
    </section>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: ReactNode; eyebrow?: string }) {
  // The hero carries the name of the screen and one line of what it is. Anything you can press sits
  // in a toolbar under it, so a phone never gets a hero that is mostly buttons.
  return (
    <>
      <header className="kit-hero">
        <div className="kit-hero-copy">
          {eyebrow ? <span className="kit-hero-eyebrow">{eyebrow}</span> : null}
          <h1 className="kit-hero-title">{title}</h1>
          {description ? <p className="kit-hero-desc">{description}</p> : null}
        </div>
      </header>
      {actions ? <div className="kit-toolbar">{actions}</div> : null}
    </>
  );
}

type Art = "orders" | "products" | "customers" | "coupons" | "generic";

// Each empty state gets a drawing of the thing that is missing, not one shared outline. Same frame,
// same palette, different subject — so a screen with nothing on it still looks finished.
function EmptyArt({ art }: { art: Art }) {
  const frame = (
    <>
      <circle cx="48" cy="48" r="36" fill="var(--accent-soft)" />
      <circle cx="48" cy="48" r="23" fill="var(--surface-card)" stroke="var(--accent-line)" strokeWidth="1.4" />
    </>
  );
  const sparkle = <path d="M72 26l1.9 4.2 4.2 1.9-4.2 1.9L72 38.2l-1.9-4.2-4.2-1.9 4.2-1.9z" fill="var(--accent)" opacity=".5" />;
  const dots = (
    <>
      <circle cx="24" cy="70" r="2.4" fill="var(--accent)" opacity=".32" />
      <circle cx="70" cy="72" r="1.8" fill="var(--accent)" opacity=".22" />
    </>
  );
  const ink = "var(--accent)";
  const body = {
    orders: (
      <>
        <path d="M38 34h20v28l-4-2.4-4 2.4-4-2.4-4 2.4-4-2.4z" fill="var(--surface-card)" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M42.6 41h10.8M42.6 46h10.8M42.6 51h6.4" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
    products: (
      <>
        <path d="M48 33.5 62 41v14L48 62 34 55V41z" fill="var(--surface-card)" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M34 41l14 7 14-7M48 48v14" stroke={ink} strokeWidth="1.6" strokeLinejoin="round" />
      </>
    ),
    customers: (
      <>
        <circle cx="43" cy="42" r="5.4" fill="var(--surface-card)" stroke={ink} strokeWidth="1.7" />
        <path d="M33.6 60c0-5.2 4.2-9.2 9.4-9.2s9.4 4 9.4 9.2" fill="var(--surface-card)" stroke={ink} strokeWidth="1.7" strokeLinecap="round" />
        <path d="M58 43.4a4.4 4.4 0 0 1 0 8.4M61 58.4c2.4 1 3.8 3 3.8 5.6" stroke={ink} strokeWidth="1.5" strokeLinecap="round" opacity=".65" />
      </>
    ),
    coupons: (
      <>
        <path d="M34 41h28v6a3.4 3.4 0 0 0 0 6.8v6H34v-6a3.4 3.4 0 0 0 0-6.8z" fill="var(--surface-card)" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M50 44v14" stroke={ink} strokeWidth="1.6" strokeLinecap="round" strokeDasharray="2 3" />
      </>
    ),
    generic: (
      <>
        <rect x="37" y="41" width="22" height="15" rx="3.4" fill="var(--surface-card)" stroke={ink} strokeWidth="1.7" />
        <path d="M37 46.6h22" stroke={ink} strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="43.4" cy="51.6" r="1.5" fill={ink} />
      </>
    ),
  }[art];
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">
      {frame}
      {body}
      {sparkle}
      {dots}
    </svg>
  );
}

export function EmptyState({ title, description, action, icon, art = "generic" }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode; art?: Art }) {
  return (
    <div className="kit-empty" style={{ display: "grid", justifyItems: "center", textAlign: "center", gap: 10, padding: "var(--space-10) var(--space-4)" }}>
      <span aria-hidden="true" className="kit-empty-art">{icon ?? <EmptyArt art={art} />}</span>
      <strong style={{ fontSize: "var(--text-base)", color: t.text }}>{title}</strong>
      {description ? <span style={{ fontSize: "var(--text-13)", color: t.muted, maxWidth: "42ch", lineHeight: 1.7 }}>{description}</span> : null}
      {action ? <div style={{ marginTop: 4 }}>{action}</div> : null}
    </div>
  );
}

/* ---------------------------------------------------------------- status */

type Tone = "success" | "warning" | "error" | "info" | "neutral";

const toneSkin: Record<Tone, { soft: string; line: string; dot: string }> = {
  success: { soft: "var(--success-soft)", line: "var(--success-line)", dot: "var(--success)" },
  warning: { soft: "var(--warning-soft)", line: "var(--warning-line)", dot: "var(--warning)" },
  error: { soft: "var(--error-soft)", line: "var(--error-line)", dot: "var(--danger-graphic)" },
  info: { soft: "var(--info-soft)", line: "var(--info-line)", dot: "var(--info)" },
  neutral: { soft: "var(--surface-sunken)", line: "var(--border-hair)", dot: "var(--icon-muted)" },
};

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  const skin = toneSkin[tone];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: skin.soft, border: `1px solid ${skin.line}`, color: "var(--badge-text)", borderRadius: t.rPill, padding: "3px 10px", fontSize: "var(--text-xs)", fontWeight: "var(--weight-strong)" as unknown as number, whiteSpace: "nowrap" }}>
      <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 999, background: skin.dot }} />
      {children}
    </span>
  );
}

/**
 * A message with a life.
 *
 * A banner that never goes away is a banner the next one hides behind: «مش ينفع تنزّل آخر مالك» stayed on
 * the team screen after the owner was made an admin, and «الباسورد الحالي غلط» stayed after the right one was
 * typed. Every banner closes itself — sooner for a note, later for a refusal — and the close button is always
 * there. One rule here instead of a timer on each of forty screens.
 */
/**
 * سطر خطأ جانب الحقل أو الزرار.
 *
 * `Banner` بينطفي بعد ثواني و`role="status"` — مناسب لإشعار، مش لسبب رفض لازم يفضل مقروء طول ما الحقل
 * غلط. وده كان بيخلي الشاشات تكتب الخطأ بنص أحمر عادي في مكانه. السطر ده ثابت، بـ`role="alert"`، وبنفس
 * الشكل في كل شاشة.
 */
export function ErrorLine({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <span
      id={id}
      role="alert"
      data-error-line
      style={{
        display: "inline-block",
        padding: "4px 8px",
        borderRadius: 6,
        border: "1px solid var(--danger-line, #f0b4ae)",
        background: "var(--danger-soft, #fdf1f0)",
        color: "var(--danger-text, #b42318)",
        fontSize: "var(--text-xs)",
        lineHeight: 1.6,
      }}
    >
      {children}
    </span>
  );
}

export function Banner({ tone = "info", title, children, onClose, seconds, sticky = false }: { tone?: Tone; title?: string; children: ReactNode; onClose?: () => void; seconds?: number; sticky?: boolean }) {
  const skin = toneSkin[tone];
  const [gone, setGone] = useState(false);
  // The message itself, not the element identity: a new sentence restarts the clock, a re-render does not.
  const said = typeof children === "string" || typeof children === "number" ? String(children) : "";
  const ttl = seconds ?? (tone === "error" ? 20 : 9);
  useEffect(() => {
    setGone(false);
    // `sticky` is for the sentence that says why the screen cannot work — «مفيش متجر منشور» is a state, not a
    // notification, and a state that removes itself leaves a blank screen and a button that answers nothing.
    if (sticky) return;
    const timer = setTimeout(() => {
      setGone(true);
      onClose?.();
    }, ttl * 1000);
    return () => clearTimeout(timer);
    // `onClose` is deliberately not a dependency: most call sites pass a new arrow each render, and the
    // timer would restart on every keystroke and never fire.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ttl, title, said, sticky]);
  if (gone) return null;
  return (
    <div role="status" style={{ display: "flex", gap: 10, alignItems: "flex-start", background: skin.soft, border: `1px solid ${skin.line}`, borderRadius: t.rCard, padding: "12px 14px" }}>
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: skin.dot, marginTop: 6, flexShrink: 0 }} />
      <div style={{ display: "grid", gap: 3, minWidth: 0, flex: 1 }}>
        {title ? <strong style={{ fontSize: "var(--text-sm)", color: "var(--badge-text)" }}>{title}</strong> : null}
        <span style={{ fontSize: "var(--text-13)", color: "var(--badge-text)", lineHeight: 1.65 }}>
          {typeof children === "string" ? withoutRepeatedTitle(title, children) : children}
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          setGone(true);
          onClose?.();
        }}
        aria-label="إغلاق"
        style={{ background: "none", border: 0, cursor: "pointer", color: "var(--badge-text)", padding: 4, lineHeight: 0 }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}

export function Tabs({ items, value, onChange }: { items: { id: string; label: string; count?: number }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="tablist" style={{ display: "flex", gap: 4, borderBottom: `1px solid ${t.lineHair}`, overflowX: "auto", scrollbarWidth: "none" }}>
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(item.id)}
            style={{
              background: "none",
              border: 0,
              borderBottom: `2px solid ${active ? t.accent : "transparent"}`,
              color: active ? t.text : t.muted,
              fontFamily: font,
              fontSize: "var(--text-sm)",
              fontWeight: (active ? "var(--weight-strong)" : "var(--weight-body)") as unknown as number,
              padding: "10px 12px",
              cursor: "pointer",
              whiteSpace: "nowrap",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {item.label}
            {typeof item.count === "number" ? (
              <span style={{ fontSize: "var(--text-xs)", color: t.muted, background: t.sunken, borderRadius: t.rPill, padding: "1px 7px" }}>{item.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- table */

export type Column<Row> = { key: string; label: string; align?: "start" | "end"; width?: number | string; render?: (row: Row) => ReactNode };

export function Table<Row extends { id: string }>({
  columns,
  rows,
  empty,
  onRowClick,
  page,
}: {
  columns: Column<Row>[];
  rows: Row[];
  empty: ReactNode;
  onRowClick?: (row: Row) => void;
  page?: { label: string; previous?: () => void; next?: () => void };
}) {
  if (rows.length === 0) return <div style={{ border: `1px solid ${t.lineHair}`, borderRadius: t.rCard, background: t.card }}>{empty}</div>;
  return (
    <div style={{ border: `1px solid ${t.lineHair}`, borderRadius: t.rCard, background: t.card, overflow: "hidden" }}>
      <div className="kit-scroll" style={{ overflowX: "auto" }}>
        <table className="kit-table" style={{ width: "100%", borderCollapse: "collapse", fontFamily: font, fontSize: "var(--text-13)" }}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  style={{
                    position: "sticky",
                    top: 0,
                    background: t.sunken,
                    color: t.muted,
                    fontWeight: "var(--weight-strong)" as unknown as number,
                    textAlign: column.align === "end" ? "end" : "start",
                    padding: "11px 14px",
                    borderBottom: `1px solid ${t.lineHair}`,
                    whiteSpace: "nowrap",
                    width: column.width,
                  }}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} onClick={onRowClick ? () => onRowClick(row) : undefined} style={{ cursor: onRowClick ? "pointer" : "default" }}>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    style={{
                      padding: "11px 14px",
                      borderBottom: `1px solid ${t.lineHair}`,
                      color: t.text,
                      textAlign: column.align === "end" ? "end" : "start",
                      verticalAlign: "middle",
                    }}
                  >
                    {column.render ? column.render(row) : String((row as Record<string, unknown>)[column.key] ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {page ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "11px 14px", borderTop: `1px solid ${t.lineHair}`, fontSize: "var(--text-13)", color: t.muted }}>
          <span>{page.label}</span>
          <div style={{ display: "flex", gap: 8 }}>
            <Button kind="secondary" size="sm" disabled={!page.previous} onClick={page.previous}>السابق</Button>
            <Button kind="secondary" size="sm" disabled={!page.next} onClick={page.next}>التالي</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------- overlays */

export function Modal({ open, title, children, onClose, footer }: { open: boolean; title: string; children: ReactNode; onClose: () => void; footer?: ReactNode }) {
  // A dialog belongs to the page, not to the box it was written in. Rendered in place it inherited its
  // ancestors: a fixed overlay at z-index 60, a clipped container, a transformed panel — and a modal that
  // was mounted and invisible, or visible and unreachable, looked exactly like a button that does nothing.
  // A portal puts every dialog in the body, above everything, with no ancestor to fight.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || !mounted) return null;
  const dialog = (
    <div role="dialog" aria-modal="true" aria-label={title} style={{ position: "fixed", inset: 0, zIndex: 80, display: "grid", placeItems: "center", padding: 16 }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(7,10,16,.48)" }} />
      <div style={{ position: "relative", width: "min(100%, 460px)", maxHeight: "min(90vh, 100%)", display: "flex", flexDirection: "column", background: t.card, borderRadius: t.rCard, border: `1px solid ${t.lineHair}`, boxShadow: t.shadowRaised, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "14px 18px", borderBottom: `1px solid ${t.lineHair}` }}>
          <strong style={{ fontSize: "var(--text-base)", color: t.text }}>{title}</strong>
          <button type="button" onClick={onClose} aria-label="إغلاق" style={{ background: "none", border: 0, cursor: "pointer", color: t.muted, lineHeight: 0, padding: 4 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {/* The body scrolls, the footer does not: a form taller than the screen must still end in a
            button a person can reach — on a laptop, and on a phone in landscape. */}
        <div style={{ padding: 18, overflowY: "auto", minHeight: 0, flex: 1 }}>{children}</div>
        {footer ? <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "12px 18px", borderTop: `1px solid ${t.lineHair}`, background: t.sunken }}>{footer}</div> : null}
      </div>
    </div>
  );
  return createPortal(dialog, document.body);
}

export function Toast({ message, tone = "success", onDone }: { message: string; tone?: Tone; onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 3200);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  const skin = toneSkin[tone];
  return (
    <div role="status" style={{ position: "fixed", insetInlineStart: 16, bottom: 16, zIndex: 90, background: t.card, border: `1px solid ${t.lineHair}`, borderInlineStart: `3px solid ${skin.dot}`, borderRadius: t.rField, boxShadow: t.shadowRaised, padding: "11px 14px", fontSize: "var(--text-13)", color: t.text, maxWidth: "min(92vw, 380px)" }}>
      {message}
    </div>
  );
}

export function Skeleton({ width = "100%", height = 12 }: { width?: number | string; height?: number }) {
  return <span style={{ display: "block", width, height, borderRadius: 6, background: t.sunken, animation: "kit-pulse 1.4s ease-in-out infinite" }} />;
}

export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span style={{ position: "relative", display: "inline-flex" }} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      {children}
      {open ? (
        <span role="tooltip" style={{ position: "absolute", bottom: "calc(100% + 6px)", insetInlineStart: 0, background: "var(--surface-inverse)", color: "var(--text-inverse)", fontSize: "var(--text-xs)", padding: "5px 8px", borderRadius: 6, whiteSpace: "nowrap", zIndex: 70 }}>
          {label}
        </span>
      ) : null}
    </span>
  );
}

export function Confirm({ open, title, body, confirmLabel = "أكد", onConfirm, onCancel }: { open: boolean; title: string; body: string; confirmLabel?: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button kind="secondary" onClick={onCancel}>إلغاء</Button>
          <Button kind="destructive" onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      <p style={{ margin: 0, fontSize: "var(--text-sm)", color: t.text2, lineHeight: 1.7 }}>{body}</p>
    </Modal>
  );
}

/** The keyframes the kit's own motion needs. Rendered once by whoever mounts the kit. */
export function KitStyles() {
  return <style>{`@keyframes kit-spin{to{transform:rotate(360deg)}}@keyframes kit-pulse{0%,100%{opacity:.55}50%{opacity:1}}`}</style>;
}
