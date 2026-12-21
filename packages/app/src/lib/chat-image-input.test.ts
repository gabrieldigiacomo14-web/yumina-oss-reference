import assert from "node:assert/strict";
import test from "node:test";
import { CHAT_IMAGE_KEEP_BYTES, CHAT_IMAGE_SEND_BUDGET_BYTES, MAX_CHAT_IMAGE_INPUT_BYTES, readChatImages, shrinkChatImage } from "./chat-image-input";

class Reader {
  result = "";
  onload = () => {};
  onerror = () => {};
  readAsDataURL(file: File) {
    void file.arrayBuffer().then(buffer => {
      this.result = `data:${file.type};base64,${Buffer.from(buffer).toString("base64")}`;
      this.onload();
    });
  }
}

function withReader(run: () => Promise<void>) {
  return async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "FileReader");
    Object.defineProperty(globalThis, "FileReader", { configurable: true, value: Reader });
    try { await run(); } finally {
      if (original) Object.defineProperty(globalThis, "FileReader", original);
      else Reflect.deleteProperty(globalThis, "FileReader");
    }
  };
}

const file = (bytes: number, type: string, name = "photo") => new File([new Uint8Array(bytes)], name, { type });

test("a small picture in a readable format is sent untouched, without decoding", async () => {
  const screenshot = file(CHAT_IMAGE_KEEP_BYTES, "image/png");
  assert.equal(await shrinkChatImage(screenshot), screenshot);
});

test("phone photos are shrunk one at a time and must fit one send request together", withReader(async () => {
  const order: string[] = [];
  let running = 0;
  const shrink = async (input: File) => {
    running++;
    assert.equal(running, 1, "Photos are decoded one after another");
    order.push(input.name);
    await new Promise(resolve => setTimeout(resolve, 5));
    running--;
    return new File([new Uint8Array(700_000)], `${input.name}.jpg`, { type: "image/jpeg" });
  };
  // A 6 MB iPhone photo (HEIC on the device) is no longer refused for its size.
  const photos = [file(6_000_000, "image/heic", "a"), file(9_000_000, "image/jpeg", "b")];
  const images = await readChatImages(photos, [], shrink);
  assert.deepEqual(order, ["a", "b"]);
  assert.deepEqual(images.map(i => [i.name, i.mimeType]), [["a.jpg", "image/jpeg"], ["b.jpg", "image/jpeg"]]);

  // Four shrunk photos fit; what would overflow the 5 MB request is refused before sending.
  const four = await readChatImages([file(1, "image/jpeg", "c"), file(1, "image/jpeg", "d")], images, shrink);
  assert.equal(four.length, 2);
  const big = async () => file(CHAT_IMAGE_SEND_BUDGET_BYTES, "image/jpeg");
  await assert.rejects(readChatImages([file(1, "image/png")], images, big), /total/);
  assert.ok(CHAT_IMAGE_SEND_BUDGET_BYTES * 4 / 3 < 5 * 1024 * 1024, "The budget's base64 fits the server's body limit");
}));

test("what cannot be read is refused with the right reason", withReader(async () => {
  const keep = async (input: File) => input;
  await assert.rejects(readChatImages([file(10, "image/svg+xml")], [], keep), /format/);
  await assert.rejects(readChatImages([file(10, "text/plain")], [], keep), /format/);
  await assert.rejects(readChatImages([file(0, "image/png")], [], keep), /size/);
  await assert.rejects(readChatImages([file(MAX_CHAT_IMAGE_INPUT_BYTES + 1, "image/jpeg")], [], keep), /size/);
  // A HEIC the browser could not turn into JPEG stays unreadable for the models.
  await assert.rejects(readChatImages([file(10, "image/heic")], [], keep), /format/);
  await assert.rejects(readChatImages(Array.from({ length: 5 }, () => file(10, "image/png")), [], keep), /count/);
}));
