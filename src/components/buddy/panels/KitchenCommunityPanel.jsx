// 厨房搭子 · 心得广场 / 创意发明 / 商家后厨：用户分享实操心得、创意菜，商家展示后厨；
// 所有登录用户可浏览、点赞、学习（收藏式学习计数），视频和图片都可直接展示。
import React, { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen, ChefHat, Heart, ImagePlus, Loader2, Plus, Send, Trash2, Upload, Video, X,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard } from "./shared";
import { uploadTutorAttachment } from "./tutorAttachments";
import { formatShanghai } from "@/lib/timeCore";

const KIND_META = {
  insight: {
    label: "心得广场",
    badge: "实操心得",
    empty: "还没有人分享心得",
    titlePlaceholder: "给这次实操起个标题（可选）",
    dishPlaceholder: "做的菜名，例如：西红柿炒蛋",
    contentPlaceholder: "写下这次实操的心得：火候、调味、哪一步容易翻车、下次怎么改进…",
  },
  invention: {
    label: "创意发明",
    badge: "创意发明",
    empty: "还没有创意发明",
    titlePlaceholder: "给你的创意发明起个名字",
    dishPlaceholder: "创意菜名（可选）",
    contentPlaceholder: "它是什么、为什么这样搭配、吃起来怎么样、适合什么场景…",
  },
  merchant: {
    label: "商家后厨",
    badge: "商家后厨",
    empty: "还没有商家展示后厨",
    titlePlaceholder: "商家名称",
    dishPlaceholder: "招牌菜（可选）",
    contentPlaceholder: "介绍一下你的后厨、食材来源、招牌菜和想让大家知道的特色…",
  },
};

async function uploadCommunityMedia(file) {
  if (!file) return null;
  const isImage = /^image\//i.test(file.type || "") || /\.(png|jpe?g|webp|gif|heic|heif)$/i.test(file.name || "");
  if (isImage) {
    const uploaded = await uploadTutorAttachment(file);
    return { url: uploaded.url, name: uploaded.name || file.name, type: uploaded.type || file.type, kind: "image" };
  }
  if (file.size > 100 * 1024 * 1024) throw new Error("视频不要超过 100MB");
  const formData = new FormData();
  formData.append("file", file);
  const uploaded = await httpRequest("/api/uploads", { method: "POST", body: formData });
  return {
    url: uploaded.file_url,
    name: uploaded.file_name || file.name,
    type: uploaded.file_type || file.type || "video/mp4",
    kind: "video",
  };
}

function MediaGallery({ media = [] }) {
  if (!media.length) return null;
  return (
    <div className={`mt-2 grid gap-1.5 ${media.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
      {media.map((item, index) => (
        item.kind === "video" || String(item.type || "").startsWith("video/") ? (
          <video key={`${item.url}-${index}`} src={item.url} controls playsInline preload="metadata" className="max-h-64 w-full rounded-xl border border-stone-100 bg-black object-contain" />
        ) : (
          <a key={`${item.url}-${index}`} href={item.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-stone-100 bg-[#FAF9F7]">
            <img src={item.url} alt={item.name || "厨房图片"} className="max-h-64 w-full object-cover" loading="lazy" />
          </a>
        )
      ))}
    </div>
  );
}

function PostCard({ post, tint, onLike, onLearn, onDelete, busy }) {
  const accent = tint?.[2] || "#384877";
  return (
    <article className="rounded-2xl border border-stone-200 bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FAF9F7] text-[#384877]">
            <ChefHat className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-[11.5px] font-semibold text-stone-800">{post.title}</span>
              {post.cuisine && <span className="rounded-full bg-[#eef2fb] px-1.5 py-0.5 text-[8px] text-[#384877]">{post.cuisine}</span>}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[8.5px] text-stone-400">
              <span>{post.author_name}</span>
              {post.dish_name && post.dish_name !== post.title && <span>· {post.dish_name}</span>}
              <span>· {formatShanghai(post.created_at, "MM-dd HH:mm")}</span>
            </div>
          </div>
        </div>
        {post.is_mine && (
          <button type="button" onClick={() => onDelete(post)} disabled={busy} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-300 hover:bg-rose-50 hover:text-rose-500 disabled:opacity-40" aria-label="删除分享">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {post.merchant?.name && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
          <span className="text-[11px] font-semibold text-stone-800">{post.merchant.name}</span>
          {post.merchant.location && <span className="text-[9px] text-stone-500">{post.merchant.location}</span>}
          {post.merchant.contact && <span className="text-[9px] text-stone-500">联系：{post.merchant.contact}</span>}
        </div>
      )}

      {post.content && <p className="mt-2 whitespace-pre-wrap text-[10.5px] leading-relaxed text-stone-700">{post.content}</p>}
      <MediaGallery media={post.media || []} />

      {post.merchant?.signature_dishes?.length > 0 && (
        <div className="mt-2">
          <div className="text-[8.5px] text-stone-400">招牌菜</div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {post.merchant.signature_dishes.map((dish) => (
              <span key={dish} className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9px] text-amber-800">{dish}</span>
            ))}
          </div>
        </div>
      )}

      {post.ingredients?.length > 0 && (
        <div className="mt-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
          <div className="text-[8.5px] font-medium text-stone-500">食材 / 配方</div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {post.ingredients.map((item) => <span key={item} className="rounded-full bg-white px-2 py-0.5 text-[9px] text-stone-600">{item}</span>)}
          </div>
        </div>
      )}

      {post.steps?.length > 0 && (
        <div className="mt-2 rounded-xl border border-stone-100 px-2.5 py-2">
          <div className="text-[8.5px] font-medium text-stone-500">做法步骤</div>
          <ol className="mt-1 space-y-1">
            {post.steps.map((step, index) => (
              <li key={index} className="flex gap-1.5 text-[9.5px] leading-relaxed text-stone-600">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-semibold text-white" style={{ backgroundColor: accent }}>{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onLike(post)}
          disabled={busy}
          className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 text-[9.5px] transition-colors disabled:opacity-50 ${post.liked ? "border-rose-200 bg-rose-50 text-rose-600" : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"}`}
        >
          <Heart className={`h-3 w-3 ${post.liked ? "fill-current" : ""}`} /> {post.liked ? "已点赞" : "点赞"} {post.likes_count > 0 ? post.likes_count : ""}
        </button>
        {post.kind === "invention" && (
          <button
            type="button"
            onClick={() => onLearn(post)}
            disabled={busy}
            className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 text-[9.5px] transition-colors disabled:opacity-50 ${post.learned ? "border-[#c9d5ef] bg-[#f6f8fd] text-[#384877]" : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"}`}
          >
            <BookOpen className="h-3 w-3" /> {post.learned ? "已学习" : "学习这个做法"} {post.learns_count > 0 ? post.learns_count : ""}
          </button>
        )}
      </div>
    </article>
  );
}

export default function KitchenCommunityPanel({ buddy, tint, kind = "insight" }) {
  const queryClient = useQueryClient();
  const meta = KIND_META[kind] || KIND_META.insight;
  const accent = tint?.[2] || "#384877";
  const mediaRef = useRef(null);
  const [form, setForm] = useState({
    title: "",
    dishName: "",
    cuisine: "",
    content: "",
    ingredients: "",
    steps: "",
    merchantName: "",
    location: "",
    contact: "",
    signatureDishes: "",
  });
  const [media, setMedia] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);

  const queryKey = ["kitchen", "community", kind, buddy?.id || "all"];
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => httpRequest(`/api/kitchen/community?kind=${encodeURIComponent(kind)}&limit=80`),
    staleTime: 20 * 1000,
  });
  const posts = data?.posts || [];
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const uploadMedia = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const remaining = 6 - media.length;
    if (remaining <= 0) {
      toast.info("最多上传 6 个图片或视频");
      return;
    }
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of files.slice(0, remaining)) {
        try {
          const item = await uploadCommunityMedia(file);
          if (item) uploaded.push(item);
        } catch (error) {
          toast.error(`${file.name || "文件"}：${error?.message || "上传失败"}`);
        }
      }
      if (uploaded.length > 0) setMedia((current) => [...current, ...uploaded].slice(0, 6));
    } finally {
      setUploading(false);
    }
  };

  const submitPost = async (event) => {
    event.preventDefault();
    if (posting) return;
    const content = form.content.trim();
    const title = String(kind === "merchant" ? form.merchantName : form.title || form.dishName).trim();
    if (kind === "merchant" && !form.merchantName.trim()) {
      toast.info("请填写商家名称");
      return;
    }
    if (kind === "invention" && !form.title.trim()) {
      toast.info("请给创意发明起个名字");
      return;
    }
    if (!content && media.length === 0) {
      toast.info("写一点内容，或上传图片/视频");
      return;
    }
    setPosting(true);
    try {
      const payload = {
        kind,
        title,
        dish_name: form.dishName.trim(),
        cuisine: form.cuisine.trim(),
        content,
        media,
        ingredients: kind === "invention" ? form.ingredients.split(/[\n,，、;；]+/).map((item) => item.trim()).filter(Boolean).slice(0, 20) : [],
        steps: kind === "invention" ? form.steps.split(/\n+/).map((item) => item.replace(/^\d+[.、]\s*/, "").trim()).filter(Boolean).slice(0, 20) : [],
        merchant: kind === "merchant" ? {
          name: form.merchantName.trim(),
          location: form.location.trim(),
          story: content,
          signature_dishes: form.signatureDishes.split(/[,，、;；]+/).map((item) => item.trim()).filter(Boolean).slice(0, 10),
          contact: form.contact.trim(),
        } : null,
      };
      await httpRequest("/api/kitchen/community", { method: "POST", body: payload });
      setForm({
        title: "", dishName: "", cuisine: "", content: "", ingredients: "", steps: "",
        merchantName: "", location: "", contact: "", signatureDishes: "",
      });
      setMedia([]);
      setComposerOpen(false);
      refresh();
      toast.success(kind === "merchant" ? "后厨已展示" : kind === "invention" ? "创意发明已发布" : "心得已分享");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "发布失败，请稍后再试");
    } finally {
      setPosting(false);
    }
  };

  const interact = async (post, action) => {
    if (!post?.id || busyId) return;
    setBusyId(post.id);
    try {
      const result = await httpRequest(`/api/kitchen/community/${post.id}/${action}`, { method: "POST" });
      queryClient.setQueryData(queryKey, (old) => ({
        ...(old || {}),
        posts: (old?.posts || []).map((item) => (item.id === post.id ? result.post : item)),
      }));
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "操作失败");
    } finally {
      setBusyId("");
    }
  };

  const removePost = async (post) => {
    if (!post?.id || busyId) return;
    if (!window.confirm("确定删除这条分享吗？")) return;
    setBusyId(post.id);
    try {
      await httpRequest(`/api/kitchen/community/${post.id}`, { method: "DELETE" });
      queryClient.setQueryData(queryKey, (old) => ({
        ...(old || {}),
        posts: (old?.posts || []).filter((item) => item.id !== post.id),
      }));
      toast.success("已删除");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "删除失败");
    } finally {
      setBusyId("");
    }
  };

  const title = useMemo(() => meta.label, [meta]);
  const inputClass = "mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-2 text-[11px] text-stone-700 outline-none focus:border-[#384877] focus:bg-white";

  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-stone-900">
              <ChefHat className="h-4 w-4" style={{ color: accent }} /> {title}
            </div>
            <p className="mt-0.5 text-[9px] text-stone-400">
              {kind === "insight" ? "分享你的实操心得，也能看看别人怎么做" : kind === "invention" ? "上传自己的创意发明，让其他厨友学习与点赞" : "商家展示后厨环境与招牌菜，让食客更了解你"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setComposerOpen((value) => !value)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-3.5 text-[10.5px] font-medium text-white transition-opacity active:opacity-80"
            style={{ backgroundColor: accent }}
          >
            {composerOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {composerOpen ? "取消" : kind === "merchant" ? "展示后厨" : kind === "invention" ? "发布发明" : "分享心得"}
          </button>
        </div>

        {composerOpen && (
          <form onSubmit={submitPost} className="mt-3 space-y-2 rounded-2xl border border-stone-100 bg-white p-3">
            {kind === "merchant" ? (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[9px] text-stone-500">商家名称 *</span>
                    <input value={form.merchantName} onChange={(event) => setField("merchantName", event.target.value.slice(0, 60))} placeholder="例如：老街砂锅粥" className={inputClass} />
                  </label>
                  <label className="block">
                    <span className="text-[9px] text-stone-500">所在区域</span>
                    <input value={form.location} onChange={(event) => setField("location", event.target.value.slice(0, 60))} placeholder="例如：广州 · 越秀区" className={inputClass} />
                  </label>
                  <label className="block">
                    <span className="text-[9px] text-stone-500">招牌菜</span>
                    <input value={form.signatureDishes} onChange={(event) => setField("signatureDishes", event.target.value.slice(0, 120))} placeholder="用逗号分隔，如：砂锅粥、啫啫煲" className={inputClass} />
                  </label>
                  <label className="block">
                    <span className="text-[9px] text-stone-500">联系方式（可选）</span>
                    <input value={form.contact} onChange={(event) => setField("contact", event.target.value.slice(0, 60))} placeholder="门店电话 / 公众号" className={inputClass} />
                  </label>
                </div>
              </>
            ) : (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[9px] text-stone-500">{kind === "invention" ? "创意名称 *" : "标题（可选）"}</span>
                    <input value={form.title} onChange={(event) => setField("title", event.target.value.slice(0, 60))} placeholder={meta.titlePlaceholder} className={inputClass} />
                  </label>
                  <label className="block">
                    <span className="text-[9px] text-stone-500">菜名 / 菜系</span>
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      <input value={form.dishName} onChange={(event) => setField("dishName", event.target.value.slice(0, 40))} placeholder="菜名" className="w-full rounded-xl border border-stone-200 bg-[#FAF9F7] px-2.5 py-2 text-[11px] outline-none focus:border-[#384877] focus:bg-white" />
                      <input value={form.cuisine} onChange={(event) => setField("cuisine", event.target.value.slice(0, 16))} placeholder="如 川菜" className="w-full rounded-xl border border-stone-200 bg-[#FAF9F7] px-2.5 py-2 text-[11px] outline-none focus:border-[#384877] focus:bg-white" />
                    </div>
                  </label>
                </div>
                {kind === "invention" && (
                  <>
                    <label className="block">
                      <span className="text-[9px] text-stone-500">食材 / 配方（可换行或用逗号分隔）</span>
                      <textarea value={form.ingredients} onChange={(event) => setField("ingredients", event.target.value.slice(0, 600))} rows={2} placeholder="例如：土豆 2 个，芝士 50g，黑胡椒少许" className={`${inputClass} resize-none`} />
                    </label>
                    <label className="block">
                      <span className="text-[9px] text-stone-500">做法步骤（一行一步）</span>
                      <textarea value={form.steps} onChange={(event) => setField("steps", event.target.value.slice(0, 1200))} rows={3} placeholder={"1. 土豆蒸熟压泥\n2. 包入芝士煎到金黄"} className={`${inputClass} resize-none`} />
                    </label>
                  </>
                )}
              </>
            )}
            <label className="block">
              <span className="text-[9px] text-stone-500">{kind === "merchant" ? "后厨介绍 / 特色故事" : kind === "invention" ? "创意说明" : "实操心得"}</span>
              <textarea value={form.content} onChange={(event) => setField("content", event.target.value.slice(0, 1200))} rows={3} placeholder={meta.contentPlaceholder} className={`${inputClass} resize-none`} />
            </label>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[9px] text-stone-500">图片 / 视频（最多 6 个）</span>
                <div className="flex items-center gap-1.5">
                  <label className={`inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[9px] text-stone-500 hover:border-stone-300 ${media.length >= 6 || uploading ? "pointer-events-none opacity-50" : ""}`}>
                    {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImagePlus className="h-3 w-3" />} 图片
                    <input type="file" accept="image/*" multiple className="hidden" onChange={(event) => { uploadMedia(event.target.files); event.target.value = ""; }} />
                  </label>
                  <label className={`inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[9px] text-stone-500 hover:border-stone-300 ${media.length >= 6 || uploading ? "pointer-events-none opacity-50" : ""}`}>
                    <Video className="h-3 w-3" /> 视频
                    <input type="file" accept="video/*" multiple className="hidden" onChange={(event) => { uploadMedia(event.target.files); event.target.value = ""; }} />
                  </label>
                </div>
              </div>
              {media.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {media.map((item, index) => (
                    <div key={`${item.url}-${index}`} className="relative h-16 w-16 overflow-hidden rounded-lg border border-stone-200 bg-[#FAF9F7]">
                      {item.kind === "video" ? (
                        <video src={item.url} className="h-full w-full object-cover" muted playsInline />
                      ) : (
                        <img src={item.url} alt={item.name || "附件"} className="h-full w-full object-cover" />
                      )}
                      <button type="button" onClick={() => setMedia((current) => current.filter((_, i) => i !== index))} aria-label="移除" className="absolute right-0.5 top-0.5 rounded-full bg-white/90 p-0.5 text-stone-500 shadow-sm">
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button type="submit" disabled={posting || uploading} className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full text-[11px] font-semibold text-white transition-opacity active:opacity-80 disabled:opacity-50" style={{ backgroundColor: accent }}>
              {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : kind === "merchant" ? <Upload className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
              {posting ? "发布中…" : kind === "merchant" ? "发布后厨展示" : kind === "invention" ? "发布创意发明" : "分享心得"}
            </button>
          </form>
        )}
      </PanelCard>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white py-8 text-[10px] text-stone-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> 正在加载{title}…
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-200 bg-white px-4 py-8 text-center">
          <ChefHat className="mx-auto h-5 w-5 text-stone-300" />
          <p className="mt-2 text-[11px] text-stone-500">{meta.empty}</p>
          <button type="button" onClick={() => setComposerOpen(true)} className="mt-2 rounded-full px-3 py-1.5 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}>
            {kind === "merchant" ? "展示我的后厨" : kind === "invention" ? "发布第一个创意" : "分享第一条心得"}
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              tint={tint}
              busy={busyId === post.id}
              onLike={(item) => interact(item, "like")}
              onLearn={(item) => interact(item, "learn")}
              onDelete={removePost}
            />
          ))}
        </div>
      )}
    </div>
  );
}
