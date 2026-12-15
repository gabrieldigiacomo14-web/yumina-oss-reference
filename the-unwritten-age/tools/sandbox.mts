// Runs assembled card code in headless Chromium inside an iframe that carries
// Yumina's sandbox attributes and Content-Security-Policy (copied from
// packages/server/src/index.ts). This is a local stand-in, NOT hosted Yumina.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

export const CSP = ["default-src https: 'unsafe-inline' 'unsafe-eval'", "img-src https: data: blob:", "font-src https: data:", "media-src https: data: blob:", "connect-src 'none'", "worker-src blob:", "form-action 'none'"].join("; ");

export interface RunOptions {
  /** global async function the card code defines; its result is returned */
  call: string;
  viewport?: { width: number; height: number };
  screenshot?: string;
  timeoutMs?: number;
  args?: unknown;
}

export async function runInSandbox(code: string, opts: RunOptions): Promise<any> {
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: opts.viewport ?? { width: 390, height: 844 } });
  const inner = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${CSP}"><style>html,body{margin:0;background:#111;color:#ddd;font:14px system-ui}</style></head><body><div id="root"></div><script>
  window.addEventListener('message', async (ev) => {
    if (!ev.data || !ev.data.code) return;
    let out;
    try {
      const React = { createElement(){ return null; } };
      globalThis.__code = ev.data.code;
      new Function('React','useYumina', ev.data.code)(React, () => ({}));
      out = await globalThis[ev.data.call](ev.data.args);
    } catch (e) { out = { error: String(e && e.stack || e).slice(0, 1500) }; }
    parent.postMessage({ result: out }, '*');
  });
  parent.postMessage('ready','*');
  <\/script></body></html>`;
  await page.setContent(`<style>html,body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe id="f" sandbox="allow-scripts allow-forms"></iframe>`);
  const result = await Promise.race([
    page.evaluate(
      ({ inner, code, call, args }: any) =>
        new Promise((resolve) => {
          const f = document.getElementById("f") as HTMLIFrameElement;
          window.addEventListener("message", (ev) => {
            if (ev.data === "ready") f.contentWindow!.postMessage({ code, call, args }, "*");
            else if (ev.data && "result" in ev.data) resolve(ev.data.result);
          });
          f.srcdoc = inner;
        }),
      { inner, code, call: opts.call, args: opts.args },
    ),
    new Promise((r) => setTimeout(() => r({ error: "timeout" }), opts.timeoutMs ?? 120000)),
  ]);
  if (opts.screenshot) await page.screenshot({ path: opts.screenshot });
  await browser.close();
  return result;
}
