"use client";
// Server-side ad tracking: the events the shop sends to the ad platforms from the server, not the
// browser. Nothing is switched on until the merchant pastes a pixel id, so the screen states that.
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Card, EmptyState, PageHeader } from "@/components/ui/kit";

function TrackingPage() {
  return (
    <Shell title="تتبع الإعلانات">
      <PageHeader
        eyebrow="التحليلات"
        title="تتبع الإعلانات من السيرفر"
        description="الأحداث اللي المتجر بيبعتها لمنصات الإعلان من السيرفر (شراء، إضافة للسلة) بدل المتصفح، عشان الحجب على الموبايل مياكلهاش."
      />
      <Card>
        <EmptyState
          art="generic"
          title="مفيش منصة إعلان متوصّلة"
          description="مفيش بيكسل ولا توكن منصة مسجّل للمتجر، فمفيش حدث بيتبعت لأي مكان. أول ما تحطي معرّف البيكسل من الإعدادات، الأحداث هتبدأ تظهر هنا واحدة واحدة."
        />
      </Card>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <TrackingPage />
    </AuthGuard>
  );
}
