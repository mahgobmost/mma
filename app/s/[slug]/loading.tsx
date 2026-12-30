// What a shopper sees in the moment a store page is being read.
//
// The theme is not known yet — it comes from the row being read — so this is drawn in the app's own
// neutral paper rather than guessing a shop's colours and then repainting. It says «بنجهّز الصفحة» in
// words, so a slow connection reads as a shop opening, not as a page that broke.
export default function StoreLoading() {
  const bar = (width: string, height: number, radius = 999) => (
    <span style={{ display: "block", width, height, borderRadius: radius, background: "var(--surface-sunken, #eee)" }} />
  );
  return (
    <div style={{ minHeight: "70vh", display: "grid", alignContent: "start", gap: 18, padding: "48px 20px", maxWidth: 720, margin: "0 auto" }}>
      <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "var(--text-muted, #777)" }}>بنجهّز الصفحة…</p>
      {bar("34%", 12)}
      {bar("72%", 30, 12)}
      {bar("100%", 12)}
      {bar("92%", 12)}
      {bar("64%", 12)}
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 150px), 1fr))", marginTop: 10 }}>
        {[0, 1, 2].map((key) => (
          <div key={key} style={{ display: "grid", gap: 8 }}>
            <span style={{ display: "block", aspectRatio: "4 / 5", borderRadius: 12, background: "var(--surface-sunken, #eee)" }} />
            {bar("80%", 10)}
            {bar("45%", 10)}
          </div>
        ))}
      </div>
    </div>
  );
}
