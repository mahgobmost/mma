"use client";
// A screen that left the product.
//
// The route stays open so an old link lands on a sentence that says what happened and where the
// work moved, instead of Next's English 404. Nothing here reads or writes anything.
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Button, Card, EmptyState, PageHeader } from "@/components/ui/kit";

export function ScreenClosed({ title, reason, movedTo }: { title: string; reason: string; movedTo?: { href: string; label: string } }) {
  return (
    <AuthGuard>
      <Shell title={title}>
        <PageHeader eyebrow="اتشالت" title={title} description="الشاشة دي مابقتش جزء من التطبيق." />
        <Card>
          <EmptyState
            art="generic"
            title="الشاشة دي اتشالت"
            description={reason}
            action={
              movedTo ? (
                <Link href={movedTo.href} style={{ textDecoration: "none" }}>
                  <Button>{movedTo.label}</Button>
                </Link>
              ) : undefined
            }
          />
        </Card>
      </Shell>
    </AuthGuard>
  );
}
