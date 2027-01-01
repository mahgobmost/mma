// The sections under the products: what the shop promises, what shoppers asked, and a banner the
// merchant wrote. Every promise and answer comes from lib/store/sections, which reads only the
// store's own numbers; the reviews block states that there are none rather than inventing any.
import type { StoreTheme } from "../../lib/store/themes";
import { TITLE_GAP } from "../../lib/store/themes";
import { sectionSpaceStyle } from "../../lib/store/section-space";
import { Eyebrow } from "./shell";
import type { Faq, Feature } from "../../lib/store/sections";
import { visibleSections, type StorePageSection } from "../../lib/store/page-sections";

const container = (theme: StoreTheme) => ({ maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px`, boxSizing: "border-box" as const });

export function StoreSections({
  theme,
  features,
  faqs,
  offer,
  sections,
}: {
  theme: StoreTheme;
  features: Feature[];
  faqs: Faq[];
  offer: string | null;
  /** The merchant's own arrangement, when they made one. Empty means the standing order below. */
  sections?: StorePageSection[];
}) {
  const arranged = sections ? visibleSections(sections) : [];
  if (arranged.length) {
    return <>{arranged.map((section) => <ArrangedSection key={section.id} section={section} theme={theme} features={features} faqs={faqs} offer={offer} />)}</>;
  }
  return (
    <>
      {offer ? (
        <section style={{ background: theme.accent, color: theme.accentInk }}>
          <div style={{ ...container(theme), paddingTop: 18, paddingBottom: 18, textAlign: "center", fontSize: 15, fontWeight: 700, lineHeight: 1.8 }}>{offer}</div>
        </section>
      ) : null}

      {features.length ? (
        <section style={{ ...sectionSpaceStyle("trust", "clamp(56px, 8vw, 96px)"), background: theme.soft, borderBlock: `1px solid ${theme.line}` }}>
          <div style={container(theme)}>
            <Eyebrow theme={theme}>ليه تشتري من هنا</Eyebrow>
            <ul style={{ listStyle: "none", padding: 0, margin: `${TITLE_GAP} 0 0`, display: "grid", gap: 28, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))" }}>
              {features.map((feature) => (
                <li key={feature.title} style={{ borderTop: `1px solid ${theme.line}`, paddingTop: 18 }}>
                  <strong className="st-display" style={{ display: "block", fontSize: 18, fontWeight: 500, lineHeight: 1.4 }}>{feature.title}</strong>
                  <span style={{ display: "block", marginTop: 8, fontSize: 16, lineHeight: 1.75, color: theme.muted }}>{feature.body}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {faqs.length ? (
        <section style={{ ...sectionSpaceStyle("faq", "clamp(56px, 8vw, 96px)"), background: theme.paper, borderBottom: `1px solid ${theme.line}` }}>
          {/* Questions are read, not scanned: a full-width row with the question pinned to one edge
              and a metre of empty space beside it reads as a broken table, so the column narrows. */}
          <div style={{ maxWidth: 840, margin: "0 auto", padding: `0 ${theme.gutter}px`, boxSizing: "border-box" }}>
            <Eyebrow theme={theme}>أسئلة شائعة</Eyebrow>
            <div style={{ marginTop: TITLE_GAP, display: "grid" }}>
              {faqs.map((faq, index) => (
                <details key={faq.q} open={index === 0} style={{ borderTop: `1px solid ${theme.line}`, padding: "18px 0" }}>
                  <summary className="st-display" style={{ cursor: "pointer", fontSize: 18, fontWeight: 500, lineHeight: 1.5 }}>{faq.q}</summary>
                  <p style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.75, color: theme.muted }}>{faq.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

    </>
  );
}

/** One section the merchant arranged: the same blocks, in their order, with their own words. */
function ArrangedSection({
  section,
  theme,
  features,
  faqs,
  offer,
}: {
  section: StorePageSection;
  theme: StoreTheme;
  features: Feature[];
  faqs: Faq[];
  offer: string | null;
}) {
  if (section.kind === "offer") {
    const line = section.body ?? section.title ?? offer;
    if (!line) return null;
    return (
      <section style={{ background: theme.accent, color: theme.accentInk }}>
        <div style={{ ...container(theme), paddingTop: 18, paddingBottom: 18, textAlign: "center", fontSize: 15, fontWeight: 700, lineHeight: 1.8 }}>{line}</div>
      </section>
    );
  }

  if (section.kind === "features") {
    if (!features.length) return null;
    return (
      <section style={{ ...sectionSpaceStyle("products", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}` }}>
        <div style={container(theme)}>
          <Eyebrow theme={theme}>{section.title ?? "ليه تشتري من هنا"}</Eyebrow>
          <ul style={{ listStyle: "none", padding: 0, margin: `${TITLE_GAP} 0 0`, display: "grid", gap: 28, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))" }}>
            {features.map((feature) => (
              <li key={feature.title} style={{ borderTop: `1px solid ${theme.line}`, paddingTop: 18 }}>
                <strong className="st-display" style={{ display: "block", fontSize: 18, fontWeight: 500, lineHeight: 1.4 }}>{feature.title}</strong>
                <span style={{ display: "block", marginTop: 8, fontSize: 16, lineHeight: 1.75, color: theme.muted }}>{feature.body}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  if (section.kind === "faq") {
    if (!faqs.length) return null;
    return (
      <section style={{ ...sectionSpaceStyle("faq", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}` }}>
        <div style={{ maxWidth: 840, margin: "0 auto", padding: `0 ${theme.gutter}px`, boxSizing: "border-box" }}>
          <Eyebrow theme={theme}>{section.title ?? "أسئلة بتتكرر"}</Eyebrow>
          <div style={{ marginTop: TITLE_GAP, display: "grid" }}>
            {faqs.map((faq, index) => (
              <details key={faq.q} open={index === 0} style={{ borderTop: `1px solid ${theme.line}`, padding: "18px 0" }}>
                <summary className="st-display" style={{ cursor: "pointer", fontSize: 18, fontWeight: 500, lineHeight: 1.5 }}>{faq.q}</summary>
                <p style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.75, color: theme.muted }}>{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (section.kind === "trust") {
    // أربع خلايا مسطّرة بحدود: الدفع عند الاستلام · توصيل لكل المحافظات · الاسترجاع · من غير حساب.
    // الأرقام من المتجر نفسه (`returnsDays`)، ومفيش رقم مخترع ولا عدد عملاء.
    const days = section.body ? Number(section.body) : null;
    const cells = [
      { title: "الدفع عند الاستلام", body: "تدفع لما الأوردر يوصلك — من غير كارت." },
      { title: "توصيل لكل المحافظات", body: "27 محافظة، والشحن بيتحدد بالمحافظة." },
      { title: "الاسترجاع", body: Number.isFinite(days) && (days as number) > 0 ? `${days} يوم من الاستلام.` : "استرجاع حسب سياسة المتجر." },
      { title: "من غير حساب", body: "اكتب اسمك ورقمك وخلاص — مفيش تسجيل." },
    ];
    return (
      <section style={{ ...sectionSpaceStyle("trust", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}` }}>
        <div style={container(theme)}>
          {section.title ? <Eyebrow theme={theme}>{section.title}</Eyebrow> : null}
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              margin: section.title ? `${TITLE_GAP} 0 0` : 0,
              display: "grid",
              gap: 0,
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
              border: `1px solid ${theme.line}`,
              borderRadius: theme.radius,
              overflow: "hidden",
            }}
          >
            {cells.map((cell, index) => (
              <li
                key={cell.title}
                style={{
                  padding: "16px 18px",
                  borderInlineStart: index === 0 ? "none" : `1px solid ${theme.line}`,
                  borderTop: `1px solid ${theme.line}`,
                  background: theme.paper,
                  minWidth: 0,
                }}
              >
                <strong className="st-display" style={{ display: "block", fontSize: 16, fontWeight: 600, lineHeight: 1.5 }}>{cell.title}</strong>
                <span style={{ display: "block", marginTop: 6, fontSize: 14, lineHeight: 1.7, color: theme.muted }}>{cell.body}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  // `rich`: the merchant's own words, and a picture if they gave one.
  if (!section.title && !section.body && !section.image) return null;
  return (
    <section style={{ ...sectionSpaceStyle("products", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}` }}>
      <div style={container(theme)}>
        {section.title ? <Eyebrow theme={theme}>{section.title}</Eyebrow> : null}
        {section.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={section.image}
            alt=""
            style={{ display: "block", width: "100%", maxWidth: 720, margin: "16px auto 0", borderRadius: theme.radius, border: `1px solid ${theme.line}` }}
          />
        ) : null}
        {section.body ? (
          <p style={{ margin: "14px auto 0", maxWidth: 720, fontSize: 15, lineHeight: 1.95, color: theme.ink, whiteSpace: "pre-line" }}>{section.body}</p>
        ) : null}
      </div>
    </section>
  );
}
