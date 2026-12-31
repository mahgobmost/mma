"use client";
// المدونة: مقالات بيكتبها التاجر، وبينشرها لما يبقى جاهز.
//
// المقال مش صفحة لاندنج: بيكتبه إنسان، بيتعدّل شهور بعد النشر، وبيتقرا مش بيبيع. الشاشة دي مكان كتابته —
// المحرر نص Markdown، والنشر بيحوّل المسودة لمقال ظاهر على المتجر. المسودة مش ظاهرة للزائر حتى لو عنده اللينك.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Button, Confirm, EmptyState, Input, Modal, PageHeader, Skeleton, Table, Textarea } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { activeWorkspaceId } from "@/lib/workspaces/active";

type Post = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string;
  cover_url: string | null;
  status: string;
  published_at: string | null;
  created_at: string;
};

function stamp(value: string | null): string {
  if (!value) return "مش منشور";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "مش منشور";
  return date.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
}

/** A link a person can read: the title's own words, Arabic included, with no punctuation in the path. */
function slugOf(title: string): string {
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return cleaned || `post-${Date.now().toString(36)}`;
}

export default function BlogPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [editing, setEditing] = useState<Post | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Post | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const read = await supabase()
      .from("store_posts")
      .select("id,title,slug,excerpt,body,cover_url,status,published_at,created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (read.error) {
      setError(humanError(read.error));
      setLoading(false);
      return;
    }
    setPosts((read.data ?? []) as Post[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const published = posts.filter((post) => post.status === "published").length;
    return { published, drafts: posts.length - published };
  }, [posts]);

  async function setStatus(post: Post, status: "draft" | "published") {
    setBusy(post.id);
    setError(null);
    try {
      const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
      // The first publish stamps the date; unpublishing and republishing keeps the original one, so a
      // reader is never told a three-month-old article went up today.
      if (status === "published" && !post.published_at) patch.published_at = new Date().toISOString();
      // Read back: a refused update answers with no rows and no error, and «المقال اتنشر» over an article
      // the storefront still shows as a draft is the merchant telling a customer to look at nothing.
      const { data: written, error: failure } = await supabase().from("store_posts").update(patch).eq("id", post.id).select("id");
      if (failure) throw new Error(humanWriteError(failure));
      if (!((written ?? []) as unknown[]).length) throw new Error("حالة المقال ماتغيّرتش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعدّل المقال ده.");
      setNote(status === "published" ? "المقال اتنشر." : "المقال رجع مسودة — مش ظاهر على المتجر.");
      await load();
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function remove(post: Post) {
    const { data: removed, error: failure } = await supabase().from("store_posts").delete().eq("id", post.id).select("id");
    if (failure) {
      setError(humanError(failure));
      return;
    }
    if (!((removed ?? []) as unknown[]).length) {
      setError("المقال ماتشالش — مفيش صف رجع من القاعدة. يا إما مش من حقك تحذفه، يا إما اتشال قبل كده.");
      return;
    }
    setNote("المقال اتشال.");
    await load();
  }

  return (
    <AuthGuard>
      <Shell title="المدونة">
        <PageHeader
          title="المدونة"
          description="مقالات بيكتبها التاجر وبتظهر على المتجر لما تتنشر. المسودة مش ظاهرة للزائر حتى لو عنده اللينك."
          actions={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Badge tone="info">{`${counts.published} منشور`}</Badge>
              <Badge tone="neutral">{`${counts.drafts} مسودة`}</Badge>
              <Button onClick={() => setCreating(true)}>مقال جديد</Button>
            </div>
          }
        />

        {error ? (
          <div role="alert" style={{ marginBottom: 12, background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-card)", padding: "10px 14px", fontSize: "var(--text-13)" }}>
            {error}{" "}
            <button type="button" onClick={() => void load()} style={{ background: "none", border: 0, color: "var(--accent-text)", cursor: "pointer", font: "inherit", textDecoration: "underline" }}>
              جرّب تاني
            </button>
          </div>
        ) : null}

        {note ? (
          <div role="status" style={{ marginBottom: 12, background: "var(--success-soft)", border: "1px solid var(--success-line)", borderRadius: "var(--radius-card)", padding: "10px 14px", fontSize: "var(--text-13)" }}>
            {note}
          </div>
        ) : null}

        {loading ? (
          <div style={{ display: "grid", gap: 8 }}>
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} height={44} />
            ))}
          </div>
        ) : (
          <Table<Post>
            columns={[
              {
                key: "title",
                label: "المقال",
                render: (post) => (
                  <span style={{ display: "grid", gap: 2, minWidth: 0 }}>
                    <strong>{post.title}</strong>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>/{post.slug}</span>
                  </span>
                ),
              },
              {
                key: "status",
                label: "الحالة",
                render: (post) => <Badge tone={post.status === "published" ? "success" : "neutral"}>{post.status === "published" ? "منشور" : "مسودة"}</Badge>,
              },
              { key: "published", label: "النشر", render: (post) => <span style={{ whiteSpace: "nowrap" }}>{stamp(post.published_at)}</span> },
              {
                key: "action",
                label: "",
                align: "end",
                render: (post) => (
                  <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    <Button kind="secondary" size="sm" onClick={() => setEditing(post)}>تعديل</Button>
                    <Button
                      kind="tertiary"
                      size="sm"
                      loading={busy === post.id}
                      onClick={() => void setStatus(post, post.status === "published" ? "draft" : "published")}
                    >
                      {post.status === "published" ? "رجّعه مسودة" : "انشر"}
                    </Button>
                    <Button kind="tertiary" size="sm" onClick={() => setRemoving(post)}>شيل</Button>
                  </span>
                ),
              },
            ]}
            rows={posts}
            empty={
              <EmptyState
                title="مفيش مقالات لسه"
                description="اكتب أول مقال: عنوان، فكرة في سطرين، وباقي النص. يفضل مسودة لحد ما تنشره، وساعتها بيظهر على المتجر."
                action={<Button onClick={() => setCreating(true)}>مقال جديد</Button>}
              />
            }
          />
        )}

        <PostEditor
          open={creating || editing !== null}
          post={editing}
          takenSlugs={posts.map((post) => post.slug.toLowerCase())}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            setNote("المقال اتحفظ.");
            void load();
          }}
        />

        <Confirm
          open={removing !== null}
          title="تشيل المقال؟"
          body="الحذف نهائي — المقال مش بيرجع. لو مش جاهز، سيبه مسودة بدل ما تشيله."
          confirmLabel="شيله"
          onConfirm={() => {
            const target = removing;
            setRemoving(null);
            if (target) void remove(target);
          }}
          onCancel={() => setRemoving(null)}
        />
      </Shell>
    </AuthGuard>
  );
}

function PostEditor({
  open,
  post,
  takenSlugs,
  onClose,
  onSaved,
}: {
  open: boolean;
  post: Post | null;
  takenSlugs: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [body, setBody] = useState("");
  const [cover, setCover] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(post?.title ?? "");
    setSlug(post?.slug ?? "");
    setExcerpt(post?.excerpt ?? "");
    setBody(post?.body ?? "");
    setCover(post?.cover_url ?? "");
    setProblem(null);
  }, [open, post]);

  async function submit() {
    setProblem(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setProblem("اكتب عنوان للمقال.");
      return;
    }
    if (!body.trim()) {
      setProblem("المقال من غير نص — اكتب حاجة قبل الحفظ.");
      return;
    }
    const cleanSlug = slugOf(slug.trim() || cleanTitle);
    const clash = takenSlugs.some((taken) => taken === cleanSlug.toLowerCase() && taken !== (post?.slug ?? "").toLowerCase());
    if (clash) {
      setProblem("فيه مقال تاني بنفس اللينك — غيّر اللينك.");
      return;
    }

    setSaving(true);
    const sb = supabase();
    try {
      if (post) {
        const { data: written, error: failure } = await sb
          .from("store_posts")
          .update({ title: cleanTitle, slug: cleanSlug, excerpt: excerpt.trim() || null, body, cover_url: cover.trim() || null, updated_at: new Date().toISOString() })
          .eq("id", post.id)
          .select("id");
        if (failure) throw new Error(humanWriteError(failure));
        if (!((written ?? []) as unknown[]).length) throw new Error("التعديل ماتحفظش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعدّل المقال ده.");
      } else {
        // القراية كانت `memberships` بلا فلتر مستخدم: أول صف بيرجع، وممكن يكون صف عضو تاني في مساحة
        // تانية — فالمقال بيتكتب في متجر مش بتاع صاحبه. المساحة بتيجي من نفس الدالة اللي كل الشاشات
        // بتقرا بيها (الكوكي + العضوية + الفلترة).
        const { id: workspaceId, error: memberError } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
        if (memberError || !workspaceId) throw new Error("مفيش مساحة عمل على الحساب ده.");
        const { data: written, error: failure } = await sb.from("store_posts").insert({
          workspace_id: workspaceId,
          title: cleanTitle,
          slug: cleanSlug,
          excerpt: excerpt.trim() || null,
          body,
          cover_url: cover.trim() || null,
        }).select("id");
        if (failure) throw new Error(humanWriteError(failure));
        if (!((written ?? []) as unknown[]).length) throw new Error("المقال ماتضافش — مفيش صف رجع من القاعدة. يا إما مش من حقك تكتب مقال، يا إما البيانات مرفوضة.");
      }
      onSaved();
    } catch (caught) {
      setProblem(humanError(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={post ? `تعديل «${post.title}»` : "مقال جديد"}
      onClose={onClose}
      footer={
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <Button kind="tertiary" onClick={onClose}>إلغاء</Button>
          <Button loading={saving} onClick={() => void submit()}>احفظ</Button>
        </div>
      }
    >
      <div style={{ display: "grid", gap: 14 }}>
        {problem ? (
          <div role="alert" style={{ background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-card)", padding: "10px 12px", fontSize: "var(--text-13)" }}>
            {problem}
          </div>
        ) : null}
        <Input label="العنوان" value={title} onChange={setTitle} placeholder="إزاي تختار مقاس صح" />
        <Input label="اللينك (اختياري)" value={slug} onChange={setSlug} placeholder="ezay-tekhtar-maqas" help="سيبيه فاضي وهيتولد من العنوان. لازم يكون فريد." />
        <Input label="الصورة (اختياري)" value={cover} onChange={setCover} placeholder="https://…" />
        <Input label="السطر اللي تحت العنوان (اختياري)" value={excerpt} onChange={setExcerpt} placeholder="ثلاث حاجات بتفرق لما بتشتري أونلاين." />
        <Textarea label="نص المقال" rows={12} value={body} onChange={setBody} placeholder="اكتب هنا. Markdown مقبول: ## عنوان، **عريض**، - نقطة." />
      </div>
    </Modal>
  );
}
