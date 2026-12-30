"use client";
// The design system, on one page: every component the product has, shown with its states.
// This is the reference a screen is reviewed against, so it shows the awkward cases too — the field
// with an error, the table with nothing in it, the button that is working.
import { useState } from "react";
import { Badge, Banner, Button, Card, Confirm, EmptyState, Field, Input, KitStyles, Modal, PageHeader, Select, Skeleton, Table, Tabs, Textarea, Toast, Tooltip, type Column } from "@/components/ui/kit";

type Row = { id: string; name: string; status: string; total: string };

const rows: Row[] = [
  { id: "1", name: "T Ultra", status: "مؤكد", total: "٦٩٩ ج.م" },
  { id: "2", name: "T3000", status: "قيد الشحن", total: "١٬٣٠٠ ج.م" },
];

const columns: Column<Row>[] = [
  { key: "name", label: "المنتج" },
  { key: "status", label: "الحالة", render: (row) => <Badge tone={row.status === "مؤكد" ? "success" : "info"}>{row.status}</Badge> },
  { key: "total", label: "الإجمالي", align: "end" },
];

export default function DesignSystemPage() {
  const [tab, setTab] = useState("overview");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("010");
  const [notes, setNotes] = useState("");
  const [governorate, setGovernorate] = useState("cairo");
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [toast, setToast] = useState(false);

  return (
    <div style={{ minHeight: "100vh", background: "var(--surface-page)", color: "var(--text-primary)", padding: "var(--space-6) var(--space-4) var(--space-16)" }}>
      <KitStyles />
      <div style={{ maxWidth: 1080, margin: "0 auto", display: "grid", gap: "var(--space-6)" }}>
        <PageHeader
          eyebrow="نظام التصميم"
          title="المكوّنات وحالاتها"
          description="كل مكوّن في المنتج، بحالاته: عادي، تحميل، معطّل، خطأ، وفاضي. أي شاشة تُراجع مقابل الصفحة دي."
          actions={<><Button kind="secondary" onClick={() => setModal(true)}>مودال</Button><Button onClick={() => setToast(true)}>توست</Button></>}
        />

        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: "overview", label: "نظرة", count: 6 },
            { id: "forms", label: "الحقول" },
            { id: "tables", label: "الجداول" },
            { id: "feedback", label: "التنبيهات" },
          ]}
        />

        {tab === "overview" ? (
          <div style={{ display: "grid", gap: "var(--space-6)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", alignItems: "stretch" }}>
            <Card title="الأزرار" description="أربع أنواع، وحالة تحميل، وحالة معطّلة.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Button>أساسي</Button>
                <Button kind="secondary">ثانوي</Button>
                <Button kind="tertiary">نصي</Button>
                <Button kind="destructive">حذف</Button>
                <Button loading>بيتحفظ</Button>
                <Button disabled>معطّل</Button>
              </div>
            </Card>
            <Card title="الشارات" description="كلمة محايدة على خلفية دلالية ونقطة لون — النسبة المقاسة ١٦+.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Badge tone="success">مؤكد</Badge>
                <Badge tone="warning">متأخر</Badge>
                <Badge tone="error">مرفوض</Badge>
                <Badge tone="info">قيد الشحن</Badge>
                <Badge>مسودة</Badge>
              </div>
            </Card>
            <Card title="البطاقة الفارغة" description="حالة فاضية بعنوان وسطر وزرار.">
              <EmptyState title="مفيش أوردرات" description="أول أوردر هيظهر هنا أول ما ييجي." action={<Button size="sm">أنشئي أوردر</Button>} />
            </Card>
            <Card title="تحميل" description="هياكل بدل فراغ أبيض.">
              <div style={{ display: "grid", gap: 8 }}>
                <Skeleton width="70%" height={14} />
                <Skeleton height={12} />
                <Skeleton width="45%" height={12} />
              </div>
            </Card>
          </div>
        ) : null}

        {tab === "forms" ? (
          <Card title="الحقول" description="label فوق، وhelp تحت، والخطأ بيحل محل الـhelp.">
            <div style={{ display: "grid", gap: "var(--space-5)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))" }}>
              <Input label="الاسم" value={name} onChange={setName} placeholder="اسم العميلة" required help="زي ما تحبي يوصلك الأوردر." />
              <Input label="الموبايل" value={phone} onChange={setPhone} inputMode="tel" error={phone.length < 11 ? "الرقم لازم ١١ رقم" : null} />
              <Select label="المحافظة" value={governorate} onChange={setGovernorate} options={[{ value: "cairo", label: "القاهرة" }, { value: "giza", label: "الجيزة" }]} help="الشحن بيتحسب على حسب المحافظة." />
              <Textarea label="ملاحظات" value={notes} onChange={setNotes} help="اختياري." />
              <Field label="حقل معطّل" help="مقفول لحد ما تختاري عميلة.">
                <input disabled value="—" style={{ fontFamily: "inherit", fontSize: "var(--text-sm)", padding: "9px 12px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-sunken)", color: "var(--text-disabled)", minHeight: 40 }} readOnly />
              </Field>
            </div>
          </Card>
        ) : null}

        {tab === "tables" ? (
          <div style={{ display: "grid", gap: "var(--space-6)" }}>
            <Card title="جدول فيه صفوف" description="هيدر ثابت، أرقام على الشمال، وشارة حالة.">
              <Table columns={columns} rows={rows} empty={<EmptyState title="مفيش صفوف" />} page={{ label: "١–٢ من ٢" }} />
            </Card>
            <Card title="جدول فاضي" description="بيقول إيه الناقص بدل ما يرندر فراغ.">
              <Table columns={columns} rows={[]} empty={<EmptyState title="مفيش أوردرات في الفترة دي" description="جرّبي توسّعي الفترة أو تشيلي الفلتر." action={<Button size="sm" kind="secondary">شيلي الفلتر</Button>} />} />
            </Card>
          </div>
        ) : null}

        {tab === "feedback" ? (
          <div style={{ display: "grid", gap: "var(--space-5)" }}>
            <Banner tone="success" title="اتحفظ">الأوردر اتسجل وظهر في القايمة.</Banner>
            <Banner tone="warning" title="محتاج مراجعة">فيه ٣ منتجات من غير صورة.</Banner>
            <Banner tone="error" title="فشل الحفظ">الخادم رفض الطلب — جرّبي تاني.</Banner>
            <Banner tone="info" title="معلومة">الشحن بيتحسب بعد اختيار المحافظة.</Banner>
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <Tooltip label="بيظهر عند المرور"><Button kind="secondary" size="sm">فوقي هنا</Button></Tooltip>
              <Button kind="destructive" size="sm" onClick={() => setConfirm(true)}>حذف (تأكيد)</Button>
            </div>
          </div>
        ) : null}
      </div>

      <Modal open={modal} title="مودال" onClose={() => setModal(false)} footer={<><Button kind="secondary" onClick={() => setModal(false)}>إلغاء</Button><Button onClick={() => setModal(false)}>حفظ</Button></>}>
        <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.7 }}>أي مودال بيقفل بـEscape وبالضغط على الخلفية المعتمة.</p>
      </Modal>
      <Confirm open={confirm} title="تحذف الأوردر؟" body="ده مش هيترجع." confirmLabel="احذف" onConfirm={() => setConfirm(false)} onCancel={() => setConfirm(false)} />
      {toast ? <Toast message="اتحفظ التغيير" onDone={() => setToast(false)} /> : null}
    </div>
  );
}
