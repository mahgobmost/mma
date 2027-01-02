"use client";
// المشاهدة مابتكتبش — والقرار ده بيتاخد في مكان واحد.
//
// القاعدة في القاعدة (RLS) بترفض كتابة المشاهدة، فالشاشة اللي بتعرض لها زرار بتعلّمها تضغط حاجة
// هترجع مرفوضة. الشاشات بتسأل هنا بدل ما كل واحدة تكتب شرطها: `readOnly` = الدور اتقرا وجاله
// مشاهد. طول ما الدور مش مقروء (تحميل · مفيش متجر · خطأ) الشاشة مابتغيّرش حاجة، والسيرفر لسه بيرفض.
import { useEffect, useState } from "react";
import { useTeamRole } from "@/lib/auth/role";
import { activeWorkspaceId, chosenWorkspace } from "@/lib/workspaces/active";
import { supabase } from "@/lib/supabase";

/** السبب اللي بيتقال جنب الزرار المعطّل — سبب مكتوب، مش «مش مسموح». */
export const NO_WRITE_WHY = "دورك مشاهد — الشاشة دي بتتقرا بس. عشان تكتب، خلّي المالك يرفع دورك لتعديل.";

export function useWrite(workspaceId?: string | null) {
  const [id, setId] = useState<string | null>(workspaceId ?? chosenWorkspace() ?? null);

  useEffect(() => {
    if (workspaceId) {
      setId(workspaceId);
      return;
    }
    if (id) return;
    let alive = true;
    void activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0])
      .then((res) => {
        if (alive && res && res.id) setId(res.id);
      })
      .catch(() => {
        // مفيش متجر مقروء: الدور هيفضل مش معروف، والشاشة بتسيب أزرارها زي ما هي والسيرفر بيرفض.
      });
    return () => {
      alive = false;
    };
  }, [workspaceId, id]);

  const { canEdit, loading, status, message } = useTeamRole(id);
  return {
    /** الدور اتقرا وجاله مشاهد (أو أي دور مش بيكتب). */
    readOnly: status === "ready" && !canEdit,
    why: NO_WRITE_WHY,
    loading,
    status,
    message,
  };
}
