// The sections under the products: what the shop promises, what shoppers asked, and a banner the
// merchant wrote. Every promise and answer comes from lib/store/sections, which reads only the
// store's own numbers; the reviews block states that there are none rather than inventing any.
import type { StoreTheme } from "../../lib/store/themes";
import { sectionPad } from "../../lib/store/themes";
import { Eyebrow } from "./shell";
import type { Faq, Feature } from "../../lib/store/sections";

const container = (theme: StoreTheme) => ({ maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px`, boxSizing: "border-box" as const });

export function StoreSections({
  theme,
  features,
  faqs,
  reviewsLine,
  offer,
}: {
  theme: StoreTheme;
  features: Feature[];
  faqs: Faq[];
  reviewsLine: string;
  offer: string | null;
}) {
  return (
    <>
      {offer ? (
        <section style={{ background: theme.accent, color: theme.accentInk }}>
          <div style={{ ...container(theme), paddingTop: 18, paddingBottom: 18, textAlign: "center", fontSize: 15, fontWeight: 700, lineHeight: 1.8 }}>{offer}</div>
        </section>
      ) : null}

      {features.length ? (
        <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
          <div style={container(theme)}>
            <Eyebrow theme={theme}>ليه تشتري من هنا</Eyebrow>
            <ul style={{ listStyle: "none", padding: 0, margin: "18px 0 0", display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))" }}>
              {features.map((feature) => (
                <li key={feature.title} style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "18px 18px 20px" }}>
                  <strong style={{ display: "block", fontSize: 16, fontWeight: 700, lineHeight: 1.6 }}>{feature.title}</strong>
                  <span style={{ display: "block", marginTop: 8, fontSize: 14, lineHeight: 1.9, color: theme.muted }}>{feature.body}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {faqs.length ? (
        <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
          <div style={container(theme)}>
            <Eyebrow theme={theme}>أسئلة بتتكرر</Eyebrow>
            <div style={{ marginTop: 18, display: "grid", gap: 10 }}>
              {faqs.map((faq, index) => (
                <details key={faq.q} open={index === 0} style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "14px 16px" }}>
                  <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 700, lineHeight: 1.8 }}>{faq.q}</summary>
                  <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.9, color: theme.muted }}>{faq.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section style={{ padding: sectionPad(true) }}>
        <div style={container(theme)}>
          <Eyebrow theme={theme}>آراء العملاء</Eyebrow>
          <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.9, color: theme.muted }}>{reviewsLine}</p>
        </div>
      </section>
    </>
  );
}
