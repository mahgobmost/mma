// هيكل بيظهر فورًا أول ما الكليك يحصل.
//
// Next بيعرض `loading.tsx` في اللحظة اللي الانتقال يبدأ فيها، فالصفحة مابتفضلش ثابتة زي ما هي لحد ما
// البيانات توصل. وجوده كمان بيخلي الـprefetch يجيب هيكل المسار بدل الصفحة كاملة.
export default function Loading() {
  const bar = (width: string, height = 12) => (
    <div style={{ width, height, borderRadius: 6, background: "var(--surface-sunken, #eef0f2)" }} />
  );
  return (
    <div style={{ display: "grid", gap: 16, padding: "20px 4px", maxWidth: 1100 }} aria-busy="true" aria-live="polite">
      <span className="sr-only">بيحمّل…</span>
      {bar("220px", 18)}
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))" }}>
        {[0, 1, 2, 3].map((key) => (
          <div key={key} style={{ display: "grid", gap: 8, padding: 14, borderRadius: 12, border: "1px solid var(--border-hair, #e6e8ec)" }}>
            {bar("45%", 10)}
            {bar("70%", 22)}
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <div key={key} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 12 }}>
            {bar("100%")}
            {bar("80%")}
            {bar("60%")}
          </div>
        ))}
      </div>
    </div>
  );
}
