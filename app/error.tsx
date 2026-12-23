"use client";

// A screen that throws must say so where the user can see it. Without this boundary a
// render error takes the whole document down, and the browser shows a network error for
// a page that was actually delivered — nothing to read and nothing to do next.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl p-8">
      <h1 className="mb-2 text-lg font-semibold">الشاشة وقعت</h1>
      <p className="mb-4 text-sm text-muted">
        حصل خطأ في عرض الصفحة، وده مش معناه إن التشغيل اتلغى. البيانات محفوظة — جرّب تعيد تحميل الشاشة.
      </p>
      <p className="mb-4 border border-line px-3 py-2 text-xs text-muted" style={{ direction: "ltr", textAlign: "left" }}>
        {error.message}
        {error.digest ? ` · ${error.digest}` : ""}
      </p>
      <button onClick={reset} className="btn btn-primary">إعادة المحاولة</button>
    </div>
  );
}
