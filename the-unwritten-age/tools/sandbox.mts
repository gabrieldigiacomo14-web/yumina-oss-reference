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
  /** Mount the bundle's default component with real React and a stand-in for useYumina(). */
  mount?: boolean;
  /** Variables the stand-in useYumina() starts with (a saved game). */
  variables?: Record<string, unknown>;
  /** A stand-in for api.callAi: the answer each declared AI gives, by name. Absent: callAi is not offered. */
  ai?: Record<string, unknown>;
}

export async function runInSandbox(code: string, opts: RunOptions): Promise<any> {
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: opts.viewport ?? { width: 390, height: 844 } });
  const { readFileSync } = require("node:fs");
  const lib = (f: string) => (opts.mount ? readFileSync(new URL("./node_modules/" + f, import.meta.url), "utf8").replace(/<\/script/g, "<\\/script") : "");
  const reactJs = lib("react/umd/react.production.min.js");
  const domJs = lib("react-dom/umd/react-dom.production.min.js");
  const inner = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${CSP}"><style>html,body{margin:0;background:#111;color:#ddd;font:14px system-ui}</style></head><body><div id="root"></div><script>${reactJs}<\/script><script>${domJs}<\/script><script>
  window.addEventListener('message', async (ev) => {
    if (!ev.data || !ev.data.code) return;
    let out;
    try {
      globalThis.__code = ev.data.code;
      globalThis.__name = (f) => f; // helper the TypeScript runner adds to functions passed as text
      if (ev.data.mount) {
        // A stand-in for Yumina's host: keeps variables, records every save request.
        const host = globalThis.__host = { variables: ev.data.variables || {}, saves: [], sessionId: 'local-test' };
        const api = { get variables() { return host.variables; }, sessionId: host.sessionId, patchVariables: async (v) => { host.saves.push({ keys: Object.keys(v), bytes: JSON.stringify(v).length }); host.variables = Object.assign({}, host.variables, JSON.parse(JSON.stringify(v))); }, sendMessage() {}, showToast() {} };
        host.aiCalls = [];
        if (ev.data.ai) api.callAi = async (name, input) => { host.aiCalls.push({ name, input }); return ev.data.ai[name] ?? null; };
        const App = new Function('React','useYumina', ev.data.code)(React, () => api);
        ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(App));
        await new Promise(r => setTimeout(r, 300));
        out = await (new Function('host', 'return (' + ev.data.call + ')(host)'))(host);
      } else {
        const React = { createElement(){ return null; } };
        new Function('React','useYumina', ev.data.code)(React, () => ({}));
        out = await globalThis[ev.data.call](ev.data.args);
      }
    } catch (e) { out = { error: String(e && e.stack || e).slice(0, 1500) }; }
    parent.postMessage({ result: out }, '*');
  });
  parent.postMessage('ready','*');
  <\/script></body></html>`;
  await page.setContent(`<style>html,body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe id="f" sandbox="allow-scripts allow-forms"></iframe>`);
  const result = await Promise.race([
    page.evaluate(
      ({ inner, code, call, args, mount, variables, ai }: any) =>
        new Promise((resolve) => {
          const f = document.getElementById("f") as HTMLIFrameElement;
          window.addEventListener("message", (ev) => {
            if (ev.data === "ready") f.contentWindow!.postMessage({ code, call, args, mount, variables, ai }, "*");
            else if (ev.data && "result" in ev.data) resolve(ev.data.result);
          });
          f.srcdoc = inner;
        }),
      { inner, code, call: opts.call, args: opts.args, mount: !!opts.mount, variables: opts.variables, ai: opts.ai },
    ),
    new Promise((r) => setTimeout(() => r({ error: "timeout" }), opts.timeoutMs ?? 120000)),
  ]);
  if (opts.screenshot) await page.screenshot({ path: opts.screenshot });
  await browser.close();
  return result;
}
