import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Film, Loader2, X } from "lucide-react";
import { MAX_GALLERY_VIDEOS, MAX_GALLERY_VIDEO_BYTES } from "@yumina/shared";
import { GalleryThumb } from "@/components/world-gallery";
import { TwoTapDeleteButton } from "@/components/ui/two-tap-delete-button";
import { useFeature } from "@/edition/edition";
import { getAssetUploadErrorMessage, uploadAssetWithPresignedUrl } from "@/lib/asset-upload";
import { useEditorStore } from "@/stores/editor";
import { useUserProfileStore } from "@/stores/user-profile";

const apiBase = import.meta.env.VITE_API_URL || "";

/**
 * The card's trailer video, as tiles in the gallery grid ahead of the pictures.
 * Admins only for now: nothing reviews video yet, so creators get this once
 * review covers it. The server applies the change at once; it is not part of a save.
 */
export function GalleryVideoField({ onError }: { onError: (message: string | null) => void }) {
  const { t } = useTranslation("editor");
  const isAdmin = useUserProfileStore((s) => s.profile?.role === "admin");
  const adminRoutes = useFeature("admin");
  const serverWorldId = useEditorStore((s) => s.serverWorldId);
  const saveDraft = useEditorStore((s) => s.saveDraft);
  const videos = useEditorStore((s) => s.galleryVideos) ?? [];
  const setVideos = useEditorStore((s) => s.setGalleryVideos);
  const [progress, setProgress] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!isAdmin || !adminRoutes) return null;

  const upload = async (file: File) => {
    onError(null);
    const mp4 = file.type === "video/mp4" || (!file.type && /\.mp4$/i.test(file.name));
    if (!mp4 || file.size > MAX_GALLERY_VIDEO_BYTES) {
      onError(t("overview.galleryVideoLimit"));
      return;
    }
    setProgress(0);
    try {
      let id = serverWorldId;
      if (!id) {
        await saveDraft();
        id = useEditorStore.getState().serverWorldId;
      }
      if (!id) {
        onError(t("overview.saveWorldForGallery"));
        return;
      }
      const data = await uploadAssetWithPresignedUrl<{ url: string; galleryVideos: string[] }>({
        file,
        preferredType: "video",
        prepareUrl: `${apiBase}/api/admin/worlds/${id}/gallery/video/upload-url`,
        registerUrl: `${apiBase}/api/admin/worlds/${id}/gallery/video/confirm`,
        registerBody: ({ key }) => ({ key }),
        onProgress: ({ fraction }) => setProgress(fraction),
      });
      setVideos(data.galleryVideos);
    } catch (error) {
      onError(getAssetUploadErrorMessage(error));
    } finally {
      setProgress(null);
    }
  };

  const remove = async (index: number) => {
    if (!serverWorldId) return;
    setRemoving(index);
    onError(null);
    try {
      const res = await fetch(`${apiBase}/api/admin/worlds/${serverWorldId}/gallery/video/${index}`, { method: "DELETE", credentials: "include" });
      const body = res.ok ? await res.json().catch(() => null) : null;
      if (!Array.isArray(body?.data?.galleryVideos)) {
        onError(t("overview.galleryVideoRemoveFailed"));
        return;
      }
      setVideos(body.data.galleryVideos);
    } catch {
      onError(t("overview.galleryVideoRemoveFailed"));
    } finally {
      setRemoving(null);
    }
  };

  return (
    <>
      {videos.map((url, index) => (
        <div key={`${index}-${url}`} data-gallery-video className="group relative aspect-video overflow-hidden rounded-lg border border-border bg-card">
          <GalleryThumb src={url} width={560} className="h-full w-full" />
          <TwoTapDeleteButton
            onConfirm={() => remove(index)}
            disabled={removing === index}
            className="touch-reveal absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity hover:bg-red-600 active:bg-red-600 group-hover:opacity-100 disabled:opacity-50 [@media(hover:none)]:h-9 [@media(hover:none)]:w-9"
            armedClassName="opacity-100 bg-red-600"
            armedTitle={t("twoTapConfirm")}
          >
            {removing === index ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
          </TwoTapDeleteButton>
        </div>
      ))}
      {videos.length < MAX_GALLERY_VIDEOS && (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={progress !== null}
          className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-border bg-card text-muted-foreground/40 transition-colors hover:border-primary/50 hover:text-primary/60 disabled:opacity-50"
        >
          <div className="flex flex-col items-center gap-1">
            {progress !== null ? <Loader2 className="h-5 w-5 animate-spin" /> : <Film className="h-5 w-5" />}
            <span className="text-[10px] font-medium tabular-nums">
              {progress !== null ? `${Math.round(progress * 100)}%` : t("overview.galleryVideoAdd")}
            </span>
          </div>
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="video/mp4,.mp4"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = "";
        }}
      />
    </>
  );
}
