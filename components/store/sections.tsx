// The sections under the products: what the shop promises, what shoppers asked, and a banner the
// merchant wrote. Every promise and answer comes from lib/store/sections, which reads only the
// store's own numbers; the reviews block states that there are none rather than inventing any.
import type { StoreTheme } from "../../lib/store/themes";
import { sectionPad } from "../../lib/store/themes";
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
        <section style={{ padding: sectionPad(), background: theme.soft, borderBlock: `1px solid ${theme.line}` }}>
          <div style={container(theme)}>
            <Eyebrow theme={theme}>Why buy here</Eyebrow>
            <ul style={{ listStyle: "none", padding: 0, margin: "18px 0 0", display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))" }}>
              {features.map((feature) => (
                <li key={feature.title} style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "18px 18px 20px", boxShadow: theme.shadow }}>
                  <strong style={{ display: "block", fontSize: 16, fontWeight: 700, lineHeight: 1.6 }}>{feature.title}</strong>
                  <span style={{ display: "block", marginTop: 8, fontSize: 14, lineHeight: 1.9, color: theme.muted }}>{feature.body}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {faqs.length ? (
        <section style={{ padding: sectionPad(), background: theme.paper, borderBottom: `1px solid ${theme.line}` }}>
          {/* Questions are read, not scanned: a full-width row with the question pinned to one edge
              and a metre of empty space beside it reads as a broken table, so the column narrows. */}
          <div style={{ maxWidth: 840, margin: "0 auto", padding: `0 ${theme.gutter}px`, boxSizing: "border-box" }}>
            <Eyebrow theme={theme}>Common questions</Eyebrow>
            <div style={{ marginTop: 18, display: "grid", gap: 10 }}>
              {faqs.map((faq, index) => (
                <details key={faq.q} open={index === 0} style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "14px 16px", boxShadow: theme.shadow }}>
                  <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 700, lineHeight: 1.8 }}>{faq.q}</summary>
                  <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.9, color: theme.muted }}>{faq.a}</p>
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
      <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
        <div style={container(theme)}>
          <Eyebrow theme={theme}>{section.title ?? "ليه تشتري من هنا"}</Eyebrow>
          <ul style={{ listStyle: "none", padding: 0, margin: "18px 0 0", display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))" }}>
            {features.map((feature) => (
              <li key={feature.title} style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "18px 18px 20px", boxShadow: theme.shadow }}>
                <strong style={{ display: "block", fontSize: 16, fontWeight: 700, lineHeight: 1.6 }}>{feature.title}</strong>
                <span style={{ display: "block", marginTop: 8, fontSize: 14, lineHeight: 1.9, color: theme.muted }}>{feature.body}</span>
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
      <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
        <div style={{ maxWidth: 840, margin: "0 auto", padding: `0 ${theme.gutter}px`, boxSizing: "border-box" }}>
          <Eyebrow theme={theme}>{section.title ?? "أسئلة بتتكرر"}</Eyebrow>
          <div style={{ marginTop: 18, display: "grid", gap: 10 }}>
            {faqs.map((faq, index) => (
              <details key={faq.q} open={index === 0} style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "14px 16px", boxShadow: theme.shadow }}>
                <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 700, lineHeight: 1.8 }}>{faq.q}</summary>
                <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.9, color: theme.muted }}>{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    );
  }

  // `rich`: the merchant's own words, and a picture if they gave one.
  if (!section.title && !section.body && !section.image) return null;
  return (
    <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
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
