import { CHAT_IMAGE_MIME_TYPES, MAX_CHAT_IMAGES, type ChatImageInput } from "@yumina/shared";

/** Longest side a chat picture keeps. The image models shrink pictures to about this size anyway. */
export const CHAT_IMAGE_MAX_SIDE = 2048;
/** A picture in a format the models read and at most this size is sent as it is. */
export const CHAT_IMAGE_KEEP_BYTES = 1_000_000;
/** Each shrunk picture aims at this size, so four still fit in one message. */
const CHAT_IMAGE_TARGET_BYTES = 800_000;
/**
 * All pictures of one message together. The send request carries them as base64 (4/3 larger) and the
 * server reads at most 5 MB of body (MAX_REQUEST_BODY_BYTES), so the old 16 MB total failed past ~3.7 MB.
 */
export const CHAT_IMAGE_SEND_BUDGET_BYTES = 3_300_000;
/** The largest file we try to shrink: a 48-megapixel phone photo is well under it. */
export const MAX_CHAT_IMAGE_INPUT_BYTES = 40 * 1024 * 1024;

/** Only consume an image paste. Plain text/HTML pastes keep native behavior. */
export function pastedImageFiles(items: ArrayLike<Pick<DataTransferItem, "kind" | "type" | "getAsFile">>): File[] {
  return Array.from(items).filter(item => item.kind === "file" && item.type.startsWith("image/"))
    .map(item => item.getAsFile()).filter((file): file is File => !!file);
}

/** Turns a picked file into one the models read and the send request can carry. */
export type ChatImageShrinker = (file: File) => Promise<File>;

const sendable = (type: string) => CHAT_IMAGE_MIME_TYPES.includes(type as typeof CHAT_IMAGE_MIME_TYPES[number]);

interface Decoded { width: number; height: number; source: CanvasImageSource; close: () => void }

/** An <img> applies the photo's own rotation (EXIF) in every current browser; createImageBitmap is the fallback. */
async function decode(file: File): Promise<Decoded> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    if (img.naturalWidth && img.naturalHeight) return { width: img.naturalWidth, height: img.naturalHeight, source: img, close: () => URL.revokeObjectURL(url) };
  } catch { /* try the bitmap below */ }
  URL.revokeObjectURL(url);
  if (typeof createImageBitmap !== "function") throw new Error("format");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("format"); });
  return { width: bitmap.width, height: bitmap.height, source: bitmap, close: () => bitmap.close() };
}

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("read")), "image/jpeg", quality));
}

/**
 * Phone photos are 3 to 10 MB: shrink them on the device to at most 2048 px as JPEG (usually under 800 KB).
 * Small pictures in a readable format go untouched, so a screenshot or a GIF stays exactly as it was.
 */
export const shrinkChatImage: ChatImageShrinker = async (file) => {
  if (sendable(file.type) && file.size <= CHAT_IMAGE_KEEP_BYTES) return file;
  const image = await decode(file);
  try {
    const name = `${(file.name || "image").replace(/\.[^.]+$/, "")}.jpg`;
    let best: Blob | null = null;
    for (const [side, quality] of [[CHAT_IMAGE_MAX_SIDE, 0.85], [CHAT_IMAGE_MAX_SIDE, 0.72], [1600, 0.72]] as const) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("read");
      // JPEG has no transparency: a see-through PNG gets white behind it, not black.
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image.source, 0, 0, canvas.width, canvas.height);
      best = await encode(canvas, quality);
      canvas.width = canvas.height = 0; // iOS keeps canvas memory until it is resized away
      if (best.size <= CHAT_IMAGE_TARGET_BYTES) break;
    }
    // A small readable original that shrinking could not beat is kept as it is.
    if (sendable(file.type) && file.size <= best!.size) return file;
    return new File([best!], name, { type: "image/jpeg" });
  } finally {
    image.close();
  }
};

const readBase64 = (file: File) => new Promise<ChatImageInput>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error("read"));
  reader.onload = () => resolve({ type: "image", mimeType: file.type, name: file.name || "image", data: String(reader.result).split(",")[1]! });
  reader.readAsDataURL(file);
});

export async function readChatImages(files: File[], current: ChatImageInput[], shrink: ChatImageShrinker = shrinkChatImage): Promise<ChatImageInput[]> {
  if (files.length + current.length > MAX_CHAT_IMAGES) throw new Error("count");
  for (const file of files) {
    if (!file.type.startsWith("image/") || file.type === "image/svg+xml") throw new Error("format");
    if (!file.size || file.size > MAX_CHAT_IMAGE_INPUT_BYTES) throw new Error("size");
  }
  // One at a time: four full-size photos decoded at once can run an iPhone out of memory.
  const ready: File[] = [];
  for (const file of files) ready.push(await shrink(file));
  if (ready.some(file => !sendable(file.type))) throw new Error("format");
  const bytes = current.reduce((n, a) => n + a.data.length * 3 / 4, 0) + ready.reduce((n, file) => n + file.size, 0);
  if (bytes > CHAT_IMAGE_SEND_BUDGET_BYTES) throw new Error("total");
  return Promise.all(ready.map(readBase64));
}

export function chatImageCopy(language: string, key: string): string {
  const zh = language.startsWith("zh");
  const copy: Record<string, [string, string]> = {
    add: ["Add images", "添加图片"], remove: ["Remove image", "移除图片"],
    unsupported: ["This model cannot read images. Your draft is saved.", "当前模型不支持图片，图片和文字已保留。"],
    choose: ["Choose an image model", "选择读图模型"],
    count: ["Up to 4 images per message.", "每条消息最多 4 张图片。"],
    size: ["This image is too large to open.", "这张图片太大了，打不开。"],
    total: ["These images are too large to send together. Remove one and try again.", "这几张图片加起来太大了，去掉一张再试试。"],
    format: ["This image format can't be opened. Try a PNG or JPEG.", "这种图片格式打不开，换成 PNG 或 JPEG 试试。"],
    read: ["Could not read this image. Try again.", "图片读取失败，请重试。"],
  };
  return (copy[key] ?? copy.read)![zh ? 1 : 0];
}
