"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { APP_NAME } from "@/lib/config";

export function Shell({ children, title, actions }: { children: React.ReactNode; title: string; actions?: React.ReactNode }) {
  const router = useRouter();
  async function signOut() {
    await supabase().auth.signOut();
    router.replace("/login/");
  }
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white dark:bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-4">
            <Link href="/dashboard/" className="font-bold">{APP_NAME}</Link>
            <Link href="/approvals/" className="text-sm text-muted hover:text-accent">الموافقات</Link>
            <Link href="/settings/" className="text-sm text-muted hover:text-accent">الإعدادات</Link>
            <span className="text-sm text-muted">{title}</span>
          </div>
          <div className="flex items-center gap-2">
            {actions}
            <button onClick={signOut} className="rounded-lg border border-line px-3 py-1.5 text-xs">خروج</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-4 md:p-6">{children}</main>
    </div>
  );
}
