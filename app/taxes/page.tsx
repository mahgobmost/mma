"use client";
// Taxes: a screen that exists because the merchant's other tools have one, and says the true thing.
//
// The shop sells with the price as the price: no tax line is added at checkout, and none is hidden in
// it either. When that changes, this is where the rate and the registration number will live.
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Card, EmptyState, PageHeader } from "@/components/ui/kit";

function TaxesPage() {
  return (
    <Shell title="الضرائب">
      <PageHeader
        eyebrow="الإعدادات"
        title="الضرائب"
        description="سطر الضريبة على الأوردر: النسبة، ورقم التسجيل، وهل السعر شامل ولا بتتضاف عند الدفع."
      />
      <Card>
        <EmptyState
          art="generic"
          title="مفيش ضريبة منفصلة على الأوردر"
          description="الأسعار عندك دلوقتي هي اللي العميل بيدفعه بالظبط، ومفيش سطر ضريبة بيتضاف في الشيك أوت. لما تحتاجي ضريبة منفصلة، النسبة ورقم التسجيل بيتسجلوا هنا."
        />
      </Card>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <TaxesPage />
    </AuthGuard>
  );
}
