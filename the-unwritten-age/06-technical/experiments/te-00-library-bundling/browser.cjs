const { chromium } = require('playwright');
const fs = require('fs');
const CSP = ["default-src https: 'unsafe-inline' 'unsafe-eval'","img-src https: data: blob:","font-src https: data:","media-src https: data: blob:","connect-src 'none'","worker-src blob:","form-action 'none'"].join("; ");
const code = fs.readFileSync('assembled.js','utf8');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  const inner = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${CSP}"></head><body><script>
  window.addEventListener('message', async (ev) => {
    const out = {};
    try {
      const t0 = performance.now();
      const React = { createElement(){ return null; } };
      new Function('React','useYumina', ev.data)(React, () => ({}));
      out.loadMs = Math.round(performance.now()-t0);
      out.probe = globalThis.__probe();
      try { out.pixiRender = await globalThis.__pixi(); } catch(e){ out.pixiRender='error: '+String(e).slice(0,300); }
      try { const r = await fetch('https://example.com'); out.fetch='allowed'; } catch(e){ out.fetch='blocked'; }
      try { const w = new Worker(URL.createObjectURL(new Blob(['postMessage(1)']))); out.worker = await new Promise(r=>{w.onmessage=()=>r('ok'); setTimeout(()=>r('timeout'),2000);}); } catch(e){ out.worker='blocked: '+e.message; }
      const c = document.createElement('canvas'); out.webgl = !!c.getContext('webgl2'); 
      try { localStorage.setItem('a','1'); out.localStorage='ok'; } catch(e){ out.localStorage='blocked'; }
    } catch (e) { out.error = String(e && e.stack || e).slice(0,500); }
    parent.postMessage(out, '*');
  });
  parent.postMessage('ready','*');
  <\/script></body></html>`;
  await p.setContent(`<iframe id="f" sandbox="allow-scripts allow-forms"></iframe>`);
  const res = await p.evaluate(({inner, code}) => new Promise(resolve => {
    const f = document.getElementById('f');
    window.addEventListener('message', ev => { if (ev.data === 'ready') f.contentWindow.postMessage(code, '*'); else resolve(ev.data); });
    f.srcdoc = inner;
  }), { inner, code });
  console.log(JSON.stringify(res, null, 1));
  await b.close();
})();
