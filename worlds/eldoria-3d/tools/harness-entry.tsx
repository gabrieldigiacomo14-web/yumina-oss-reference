// Local test harness: mounts the compiled world exactly the way Yumina's sandbox does
// (the repository's buildComponent + injected scope), with a mock useYumina() that
// stores variables in memory and answers chat messages with canned GM text.
import React from "react";
import { createRoot } from "react-dom/client";
import { buildComponent } from "@/lib/tsx/tsx-component-builder";

declare const window: any;

// Yumina's sandbox (packages/app/sandbox/compat-shims.ts shimFetch, connect-src 'none'): every fetch except /api/* is refused,
// blob: and data: included. Installed once the harness has read its own files; tests that need the real fetch use __realFetch.
const realFetch = window.fetch.bind(window);
function shimFetch() {
  window.__realFetch = realFetch;
  window.fetch = (input: any) => { const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return Promise.reject(new Error("Network requests to '" + String(url).slice(0, 80) + "' are not available in the sandbox. Use useYumina() SDK methods instead.")); };
}

async function main() {
  const world = await (await fetch("./eldoria-3d.json")).json();
  const assets: Record<string, string> = await (await fetch("./assets.json")).json().catch(() => ({}));
  shimFetch();
  const vars: Record<string, unknown> = {};
  for (const v of world.variables) vars[v.id] = JSON.parse(JSON.stringify(v.defaultValue));
  Object.assign(vars, window.__presetVars || {});
  // optional save game: with localStorage.persistVars set, every variable write is mirrored there and reloaded on boot
  const persist = (() => { try { return localStorage.getItem("persistVars") === "1"; } catch { return false; } })();
  if (persist) { try { Object.assign(vars, JSON.parse(localStorage.getItem("savedVars") || "{}")); } catch { /* none yet */ } }
  const listeners = new Set<() => void>();
  const state: any = { vars, messages: [], isStreaming: false, streamingContent: "", pendingChoices: [], toasts: [], audio: [], sent: [] };
  window.__state = state;
  const emit = () => { if (persist) { try { localStorage.setItem("savedVars", JSON.stringify(state.vars)); } catch { /* quota */ } } listeners.forEach((f) => f()); };
  const store: Record<string, any> = (() => { try { return JSON.parse(localStorage.getItem("harnessStore") || "{}"); } catch { return {}; } })();
  window.__storage = store; // what the card put in api.storage, for tests
  function useYumina() {
    const [, setN] = React.useState(0);
    React.useEffect(() => { const f = () => setN((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
    return {
      variables: state.vars, messages: state.messages, isStreaming: state.isStreaming, streamingContent: state.streamingContent, pendingChoices: state.pendingChoices, error: null, readOnly: false, worldName: world.name,
      setVariable(id: string, value: unknown) { state.vars = { ...state.vars, [id]: value }; emit(); },
      async patchVariables(values: Record<string, unknown>) { await new Promise((r) => setTimeout(r, 60)); state.vars = { ...state.vars, ...values }; emit(); },
      sendMessage(text: string) {
        state.sent.push(text); state.messages = [...state.messages, { id: "u" + state.messages.length, role: "user", content: text, createdAt: new Date().toISOString() }];
        state.isStreaming = true; state.streamingContent = ""; emit();
        const reply = "| Morning | 08:20 AM | Dawnday, Dawnswell 3, 1247 AR | Waxing Crescent | Aurelia City | Early Spring | Overcast |\n\nThe clerk looks up from her ledger. *\"Name and business,\"* she says, pen already moving.\n\n[world-time: set 08:20 AM]";
        let i = 0; const t = setInterval(() => { i += 24; state.streamingContent = reply.slice(0, i); emit(); if (i >= reply.length) { clearInterval(t); state.isStreaming = false; state.streamingContent = ""; state.messages = [...state.messages, { id: "a" + state.messages.length, role: "assistant", content: reply, createdAt: new Date().toISOString() }]; state.pendingChoices = ["Register with the Guild", "Ask about work"]; emit(); } }, 30);
      },
      clearPendingChoices() { state.pendingChoices = []; emit(); }, stopGeneration() { state.isStreaming = false; emit(); },
      showToast(m: string, t: string) { state.toasts.push([t, m]); console.log("TOAST", t, m); },
      playAudio(id: string) { state.audio.push(["play", id]); }, stopAudio(id: string) { state.audio.push(["stop", id]); }, setAudioVolume() {}, getAudioVolume() { return 1; },
      // Yumina: the parent tab's localStorage, so values are stored with setItem (strings) and read back as strings
      storage: { async get(k: string) { return k in store ? store[k] : null; }, async set(k: string, v: unknown) { store[k] = String(v); }, async remove(k: string) { delete store[k]; } },
      // Yumina: "@asset:<uuid>" or a bare uuid -> { ok, bytes, contentType } | { ok: false, error }; here served from the harness's
      // folder. Tests can add latency (__assetDelay ms) and failures (__assetFaults[id] = "http-503" | "timeout" | "http-404",
      // or { error, times } to fail only the first times calls), and read __assetLog (calls per id, peak concurrent requests).
      async fetchAsset(ref: string) { const id = String(ref).replace(/^@(asset|rig):/, ""); const log = window.__assetLog = window.__assetLog || { calls: {}, active: 0, peak: 0, total: 0 };
        log.calls[id] = (log.calls[id] || 0) + 1; log.total++; log.active++; log.peak = Math.max(log.peak, log.active);
        try { await new Promise((r) => setTimeout(r, window.__assetDelay || 0));
          const f = (window.__assetFaults || {})[id]; if (f) { const fe = typeof f === "string" ? { error: f, times: Infinity } : f; if ((fe.times || Infinity) >= log.calls[id]) { if (fe.error === "timeout") throw new Error("Asset fetch timed out"); return { ok: false, error: fe.error }; } }
          const file = assets[id] || (/^harness-test-png/.test(id) ? assets["harness-test-png"] : undefined); if (!file) return { ok: false, error: "http-404" };
          const r = await realFetch("./" + file); if (!r.ok) return { ok: false, error: "http-" + r.status }; return { ok: true, bytes: await r.arrayBuffer(), contentType: /\.png$/.test(file) ? "image/png" : "model/gltf-binary" }; }
        finally { log.active--; } },
      resolveAssetUrl(ref: string) { const id = String(ref).replace(/^@asset:/, ""); return assets[id] ? "./" + assets[id] : ref; },
      renderMarkdown(t: string) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\*([^*]+)\*/g, "<em>$1</em>").split(/\n\n+/).map((p) => "<p>" + p + "</p>").join(""); },
    };
  }
  const MessageList = () => { const api = useYumina(); return <div>{api.messages.map((m: any) => <div key={m.id} style={{ margin: "8px 0", whiteSpace: "pre-wrap" }}><b>{m.role}:</b> {m.content}</div>)}</div>; };
  const res = buildComponent(world.rootComponent.compiled.code, useYumina, { MessageList, MessageInput: () => null });
  if (!res.Component) { document.body.textContent = "BUILD ERROR " + res.error; window.__buildError = res.error; return; }
  const App = res.Component;
  class Boundary extends React.Component<any, any> { state = { err: null as any }; static getDerivedStateFromError(e: any) { return { err: e }; } componentDidCatch(e: any) { window.__renderError = String(e && e.stack || e); } render() { return this.state.err ? <pre style={{ color: "red" }}>{String(this.state.err.stack || this.state.err)}</pre> : this.props.children; } }
  createRoot(document.getElementById("root")!).render(<Boundary><App /></Boundary>);
  window.__ready = true;
}
main();
