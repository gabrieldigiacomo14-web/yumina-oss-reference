/**
 * A YouTube or Bilibili link on a line of its own plays where it is written: in a community post, a reply, a card's
 * description (JM, 2026-12-17: a trailer for a world). The video stays on its own site, so it costs us no storage or
 * traffic. Only the id is taken from the link, and only in the exact shape each site uses, so nothing the writer
 * typed reaches the player's address but those few letters and digits.
 */
export type VideoEmbed =
  | { site: "youtube"; id: string; vertical: boolean }
  | { site: "bilibili"; bvid: string; page: number };

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const BV_ID = /^BV[0-9A-Za-z]{10}$/;

/** The video a link points at, or null for any other link. Accepts a bare address, `<address>` and `[text](address)`. */
export function videoFromLine(line: string): VideoEmbed | null {
  const trimmed = line.trim();
  const m = /^(?:\[[^\]]*\]\((\S+?)\)|<(\S+)>|(\S+))$/.exec(trimmed);
  const raw = m?.[1] ?? m?.[2] ?? m?.[3];
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0] ?? "";
    return YT_ID.test(id) ? { site: "youtube", id, vertical: false } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    const id = parts[0] === "watch" ? url.searchParams.get("v") ?? ""
      : ["shorts", "embed", "live", "v"].includes(parts[0] ?? "") ? parts[1] ?? "" : "";
    return YT_ID.test(id) ? { site: "youtube", id, vertical: parts[0] === "shorts" } : null;
  }
  if (host === "bilibili.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    const bvid = parts[0] === "video" ? parts[1] ?? "" : "";
    if (!BV_ID.test(bvid)) return null;
    const p = Number(url.searchParams.get("p") ?? "1");
    return { site: "bilibili", bvid, page: Number.isInteger(p) && p >= 1 && p <= 999 ? p : 1 };
  }
  return null;
}

/** The player, as HTML. Lazy: nothing loads from the video site until the reader scrolls near it. */
export function renderVideoEmbedHtml(video: VideoEmbed): string {
  const src = video.site === "youtube"
    ? `https://www.youtube-nocookie.com/embed/${video.id}`
    : `https://player.bilibili.com/player.html?bvid=${video.bvid}&p=${video.page}&autoplay=0&high_quality=1`;
  const vertical = video.site === "youtube" && video.vertical;
  const box = vertical ? "aspect-ratio:9/16;max-width:min(100%,360px);" : "aspect-ratio:16/9;max-width:min(100%,720px);";
  return `<div data-video-embed="${video.site}" style="${box}width:100%;margin:12px 0;border-radius:12px;overflow:hidden;background:#000;">`
    + `<iframe src="${src}" title="${video.site === "youtube" ? "YouTube" : "Bilibili"}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" `
    + `allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen `
    + `style="display:block;width:100%;height:100%;border:0;"></iframe></div>`;
}
