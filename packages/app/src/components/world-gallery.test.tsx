import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement, type ComponentType, type KeyboardEventHandler, type ReactElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import * as assetUrl from "@/lib/asset-url";
import { isGalleryVideoUrl } from "@/lib/asset-url";
import { loadClientModule } from "@/lib/feed-beacon.test-helpers";
import { galleryMediaList } from "@/lib/world-detail-info";
import * as gallerySwap from "./gallery-swap";
import type { WorldGalleryLabels } from "./world-gallery";

// What the server sends: the storage key, base64url, under /cdn/key/.
const cdn = (key: string) => `https://yumina.io/cdn/key/${Buffer.from(key, "utf-8").toString("base64url")}`;
const video = cdn("worlds/w1/gallery/video/5b0c1d53-2a43-4a53-9a0e-0d8b3c1d2e4f.mp4");
const picture = cdn("worlds/w1/gallery/processed/one.webp");
const labels: WorldGalleryLabels = {
  open: "Open gallery",
  imageAlt: (i, n) => `Gallery image ${i} of ${n}`,
  videoAlt: (i, n) => `Gallery video ${i} of ${n}`,
  previous: "Previous", next: "Next", close: "Close",
};

// The real component; the stylesheet, the dialog shell and the resizer's address are its outside edges.
const resized: string[] = [];
type GalleryProps = { images: string[]; labels: WorldGalleryLabels };
const { GalleryStrip, WorldGallery } = loadClientModule<{ GalleryStrip: ComponentType<GalleryProps>; WorldGallery: ComponentType<GalleryProps> }>(
  new URL("./world-gallery.tsx", import.meta.url), {
    "./world-gallery.css": {},
    "./gallery-swap": gallerySwap,
    "@/lib/asset-url": { ...assetUrl, cardImageUrl: (src: string, width: number) => { resized.push(src); return `https://yumina.io/cdn-cgi/image/width=${width}/${src}`; } },
    "@/components/ui/dialog": {
      Dialog: ({ open, children }: { open: boolean; children?: ReactNode }) => (open ? children : null),
      DialogContent: ({ children, onKeyDown }: { children?: ReactNode; onKeyDown?: KeyboardEventHandler }) =>
        createElement("div", { role: "dialog", onKeyDown }, children),
      DialogTitle: ({ children }: { children?: ReactNode }) => createElement("h2", null, children),
      DialogClose: ({ children }: { children?: ReactNode }) => createElement("button", { type: "button" }, children),
    },
  });

async function withDom(element: ReactElement, check: (doc: Document, window: JSDOM["window"]) => Promise<void>) {
  const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true, url: "https://yumina.io/" });
  const paused: string[] = [];
  // jsdom has no media playback; record the pause the viewer asks for.
  dom.window.HTMLMediaElement.prototype.pause = function pause(this: HTMLMediaElement) { paused.push(this.getAttribute("src") ?? ""); };
  const globals: Record<string, unknown> = {
    window: dom.window, document: dom.window.document, Image: dom.window.Image, Element: dom.window.Element,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const root = createRoot(dom.window.document.getElementById("root")!);
  resized.length = 0;
  try {
    await act(async () => root.render(element));
    (dom.window as unknown as { paused: string[] }).paused = paused;
    await check(dom.window.document, dom.window);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test("a gallery entry is a video by its address or by the storage key inside it", () => {
  assert.equal(isGalleryVideoUrl(video), true);
  assert.equal(isGalleryVideoUrl(`${video}#t=0.1`), true);
  assert.equal(isGalleryVideoUrl("https://example.com/a/trailer.MP4?x=1"), true);
  assert.equal(isGalleryVideoUrl("https://example.com/a/clip.webm#t=2"), true);
  assert.equal(isGalleryVideoUrl(picture), false);
  assert.equal(isGalleryVideoUrl("https://example.com/a.png?name=x.mp4"), false);
  assert.equal(isGalleryVideoUrl(cdn("worlds/w1/cover.motion.anim.image")), false);
  assert.equal(isGalleryVideoUrl(null), false);
  assert.deepEqual(galleryMediaList([video], [picture]), [video, picture], "video first, then pictures");
  assert.deepEqual(galleryMediaList(undefined, [picture]), [picture]);
});

test("a video tile shows its first frame under a play mark and never goes through the image resizer", async () => {
  await withDom(createElement(GalleryStrip, { images: [video, picture], labels }), async (doc) => {
    const tiles = Array.from(doc.querySelectorAll("#root button"));
    assert.equal(tiles.length, 2);
    assert.equal(tiles[0]!.getAttribute("aria-label"), "Gallery video 1 of 2");
    assert.equal(tiles[1]!.getAttribute("aria-label"), "Gallery image 2 of 2");

    const still = tiles[0]!.querySelector("video")!;
    assert.ok(still, "the tile draws a <video>");
    assert.equal(still.getAttribute("src"), `${video}#t=0.1`, "the address as given, at a frame Safari will paint");
    assert.equal(still.getAttribute("preload"), "metadata");
    assert.equal(still.hasAttribute("controls"), false);
    assert.equal(still.hasAttribute("autoplay"), false);
    assert.equal(still.muted, true);
    assert.ok(tiles[0]!.querySelector("svg.lucide-play"), "play mark");
    assert.equal(tiles[0]!.querySelector("img"), null, "no <img> is pointed at a video");
    assert.doesNotMatch(tiles[0]!.innerHTML, /cdn-cgi\/image/);
    assert.deepEqual(resized, [picture], "only the picture is sent to the image resizer");

    assert.equal(tiles[1]!.querySelector("video"), null);
    assert.ok(tiles[1]!.querySelector("img"));
    assert.equal(tiles[1]!.querySelector("svg.lucide-play"), null);
  });
});

test("the viewer plays a video with controls, does not start it, and stops it on a flip", async () => {
  await withDom(createElement(GalleryStrip, { images: [video, picture], labels }), async (doc, window) => {
    const paused = (window as unknown as { paused: string[] }).paused;
    await act(async () => { (doc.querySelector("#root button") as HTMLButtonElement).click(); });
    const dialog = doc.querySelector('[role="dialog"]')!;
    assert.ok(dialog, "viewer open");
    const player = dialog.querySelector("video")!;
    assert.ok(player, "the viewer draws a <video>");
    assert.equal(player.hasAttribute("controls"), true);
    assert.equal(player.hasAttribute("autoplay"), false);
    assert.equal(player.muted, false, "sound is the viewer's to turn on");
    assert.equal(player.getAttribute("aria-label"), "Gallery video 1 of 2");
    assert.match(player.className, /object-contain/);
    assert.match(dialog.textContent ?? "", /1 \/ 2/);

    // Arrow keys inside the player's controls seek; they do not flip.
    await act(async () => { player.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
    assert.match(dialog.textContent ?? "", /1 \/ 2/);
    // Anywhere else they flip, and the video is stopped as it leaves.
    await act(async () => { dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
    assert.match(dialog.textContent ?? "", /2 \/ 2/);
    assert.ok(paused.includes(`${video}#t=0.1`), "pause on flip");
    assert.ok(dialog.querySelector('img[alt="Gallery image 2 of 2"]'));
  });
});

test("the cover thumbnail does not warm a video as a picture", async () => {
  // On the first picture, both neighbours are asked for: the video and the other picture.
  const other = cdn("worlds/w1/gallery/processed/two.webp");
  await withDom(createElement(WorldGallery, { images: [picture, video, other], labels }), async (doc) => {
    assert.deepEqual([...new Set(resized)].sort(), [other, picture].sort(), "the video is never resized or warmed");
    assert.match(doc.querySelector("#root button")!.getAttribute("aria-label") ?? "", /1\/3$/);
  });
});
