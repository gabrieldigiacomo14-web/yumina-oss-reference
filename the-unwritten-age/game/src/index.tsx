// The Unwritten Age, prototype P0: the card interface. React is global in Yumina's sandbox.
import { drawPos } from "../../uwe/src/space.ts";
import type { GridMap } from "../../uwe/src/space.ts";
import { BURNING, FROZEN, tempWord } from "../../uwe/src/env.ts";
import { calendar } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import type { Contract } from "../../uwe/src/contracts.ts";
import { fnv1a } from "../../uwe/src/hash.ts";
import { BAND_WORDS, rankOf, SKILL_NAMES, TERRAINS } from "./data.ts";
import { titlesOf, traitWords } from "./self.ts";
import { LOCK_PRICE, openTheft } from "./thefts.ts";
import { atOwnShop, BELLOWS, createGame, emberCost, FORGE_FORMS, ITEM_GOODS, makePlan, manaCap, MAP_ID, newWorld, odds, player, sellPrice, skillOf, spareItem, castPlan, START_YEAR, unlikelihood, upgrade } from "./rules.ts";
import { capacityOf, describe, FORMS, INTENTS, loadOf, MATERIALS, QUALITY, warmthOf, weaponOf } from "./items.ts";
import { AI_VIEW_VAR, changedVars, loadWorld } from "./store.ts";
import { costOfNext } from "./character.ts";
import { speciesOf, woundsText, wornItems } from "./encounter.ts";
import { lessonFee, lessonsFor, recognised, repute, REQUESTS, requestOdds, requestsFor, standing, topicsFor } from "./people.ts";
import { GOOD, GOODS, isMarketDay, money, priceIn, purse, quote, region } from "./market.ts";
import { journalOf, showOdds, stageOf, TOPICS } from "./knowledge.ts";
import { INTENSITY_NAMES, strainWord, VERBS, WORK_FORMS } from "./magic.ts";
import { holderOf, officeOf } from "./offices.ts";
import { keeperOf } from "./theft.ts";
import { movables } from "./motion.ts";
import { changerCut, FARE, neighbour, PORT_SPREAD, trade, TRADED } from "./trade.ts";
import { LEVY } from "./moot.ts";
import { PORT_MAP, portHolder } from "./port.ts";
import { HOLLIN_GATE, HOLT_GATE, HOLT_MAP } from "./holt.ts";
import { checkWords, CHRONICLER, JUDGE, judgeInput } from "./voice.ts";
import { BUY_AFTER_KEPT, FIT_COST, FIT_HOURS, fitted, HAND_WAGE, LEAVE, SHOP_ANVIL, SHOP_PRICE, SHOP_RENT } from "./shop.ts";
import { FAIR_HOURS, FAIR_PRIZE, festivalOn } from "./festivals.ts";
import { chaptersFor } from "./origins.ts";

declare const React: any;
declare const useYumina: any;

const VIEW_W = 15;
const VIEW_H = 13;
const LIVE_SPEED = 12; // game seconds per real second while walking
const FAST_SPEED = 900; // while working or resting
const SAVE_EVERY_MS = 4000;
// Varran month names (03-world/world-bible.md §3).
const MONTHS = ["Icebreak", "Seedfall", "Fenbloom", "Longlight", "Haying", "Sheaf", "Windfall", "Mast", "Smoke", "Rime", "Deepnight", "Hollow"];

const S: Record<string, any> = {
  root: { display: "flex", flexDirection: "column", height: "100vh", maxWidth: 560, margin: "0 auto", background: "#14161a", color: "#e6e1d6", fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 14, userSelect: "none", WebkitUserSelect: "none" },
  hud: { display: "flex", justifyContent: "space-between", gap: 8, padding: "6px 10px", background: "#1d2026", borderBottom: "1px solid #33363d", fontSize: 13 },
  canvas: { display: "block", width: "100%", touchAction: "none", background: "#000" },
  log: { flex: "1 1 0", minHeight: 70, overflowY: "auto", padding: "6px 10px", lineHeight: 1.35, fontSize: 13.5, borderTop: "1px solid #33363d" },
  row: { display: "flex", alignItems: "center", gap: 6, padding: "2px 0" },
  grow: { flex: 1 },
  bar: { display: "flex", flexWrap: "wrap", gap: 6, padding: "6px 8px", background: "#1d2026", borderTop: "1px solid #33363d" },
  btn: { padding: "8px 10px", minHeight: 36, background: "#2b3038", color: "#e6e1d6", border: "1px solid #4a4f59", borderRadius: 6, fontFamily: "inherit", fontSize: 13.5 },
  btnOn: { padding: "8px 10px", minHeight: 36, background: "#7a5a2a", color: "#fff", border: "1px solid #b98a45", borderRadius: 6, fontFamily: "inherit", fontSize: 13.5 },
  card: { margin: 8, padding: 10, background: "#22262d", border: "1px solid #b98a45", borderRadius: 8, lineHeight: 1.4, maxHeight: "36vh", overflowY: "auto" },
  dim: { color: "#9a958a" },
  warn: { color: "#e0a060" },
  hint: { color: "#e8c98a" },
  h: { fontWeight: "bold", marginBottom: 4, color: "#e8c98a" },
};

function hhmm(t: number): string {
  const c = calendar(t, START_YEAR);
  return (c.hour < 10 ? "0" : "") + c.hour + ":" + (c.minute < 10 ? "0" : "") + c.minute;
}

/** The style of the box for the player's own words (kept out of the JSX: card code must not hold double braces). */
/** Who hears a speech at the moot, for the judge: the gathered town, of no one temper. */
const MOOT_CROWD = { name: "The people of Hollin at the moot", short: "The green" };
const WORDS_BOX = { width: "100%", boxSizing: "border-box", margin: "6px 0", padding: "6px", background: "#1c1c1c", color: "#ddd", border: "1px solid #444", borderRadius: 4 };

export default function App() {
  const api = useYumina();
  const ref = React.useRef(null as any);
  const canvasRef = React.useRef(null as any);
  const [, setTick] = React.useState(0);
  const [mode, setMode] = React.useState("live");
  const [target, setTarget] = React.useState(null as string | null);
  const [leapWork, setLeapWork] = React.useState("forge");
  const [sheet, setSheet] = React.useState(false);
  const [stall, setStall] = React.useState(false);
  const [quayMarket, setQuayMarket] = React.useState(false);
  const [answers, setAnswers] = React.useState([] as number[]);
  const [people, setPeople] = React.useState(null as null | "human" | "oshen");
  const [forge, setForge] = React.useState(null as string | null);
  const [journal, setJournal] = React.useState(false);
  // A working being composed: its parts, and the place chosen for it once tapped.
  const [spell, setSpell] = React.useState(null as null | { verb: string; form: string; n: number; x?: number; y?: number; store?: boolean });
  const [talkTo, setTalkTo] = React.useState(null as string | null);
  const [notice, setNotice] = React.useState("" as string);
  const [said, setSaid] = React.useState("");
  const refresh = () => setTick((n: number) => n + 1);

  // ----- load once; reload if the platform replaced our state (revert, branch, restore) -----
  if (!ref.current && api && api.variables) {
    const game = createGame();
    const saved = loadWorld(api.variables);
    if (saved) upgrade(saved);
    const w = saved ?? newWorld(fnv1a(String(api.sessionId || "local")));
    // A new life begins with the quick start: eight questions about the childhood before Hollin (DEC-0061).
    if (!saved) (w.ents.player as any).pending = "origin";
    ref.current = { game, w, clock: w.core.now, last: {}, sent: new Set([w.core.done]), dirty: !saved, lastSave: 0, mode: "live", api };
  }
  const st = ref.current;
  if (st) {
    st.api = api;
    const ext = api.variables && (api.variables.uw_core as any);
    if (ext && typeof ext.done === "number" && !st.sent.has(ext.done) && ext.done !== st.w.core.done) {
      const again = loadWorld(api.variables);
      if (again) upgrade(again);
      if (again) {
        st.w = again;
        st.clock = again.core.now;
        st.last = {};
        st.sent = new Set([again.core.done]);
        st.dirty = false;
      }
    }
  }

  function save(force?: boolean) {
    const s = ref.current;
    if (!s || !s.api || !s.api.patchVariables) return;
    const now = Date.now();
    if (!force && now - s.lastSave < SAVE_EVERY_MS) return;
    const vars = changedVars(s.w, s.last);
    if (Object.keys(vars).length === 0) return;
    s.lastSave = now;
    s.sent.add(s.w.core.done);
    const p = player(s.w);
    const c = calendar(s.w.core.now, START_YEAR);
    vars[AI_VIEW_VAR] = `It is ${hhmm(s.w.core.now)} on day ${c.day} of ${MONTHS[c.month - 1]}, ${c.year} UA, at the east edge of Hollin by the Greyfen. Weather: ${region(s.w).com ? region(s.w).com.wx.kind : "fog"}. The player character wears ${wornItems(p).map((i: any) => FORMS[i.form].name).join(", ") || "nothing"} and holds ${p.wield ? FORMS[p.items.find((i: any) => i.id === p.wield).form].name : "nothing"}${(p.cold ?? 0) >= 40 ? "; they are cold" : ""}${(p.wet ?? 0) >= 20 ? "; they are wet" : ""}. Recent events: ` + s.w.log.filter((e: any) => e.k === "say").slice(-4).map((e: any) => e.d).join(" ");
    Promise.resolve(s.api.patchVariables(vars)).catch(() => {
      s.last = {}; // send everything again next time
    });
  }

  function exec(cmd: any) {
    const s = ref.current;
    const r = s.game.engine.exec(s.w, cmd);
    if (!r.ok) setNotice(String(r.error).replace(/-/g, " "));
    else {
      setNotice("");
      if (cmd.type !== "go" && cmd.type !== "move") save(true); // committed outcomes are saved at once
      if (s.mode === "stop") setModeBoth("live");
    }
    refresh();
    return r;
  }
  /**
   * A talk with the player's own words (DEC-0065): the declared judge reads them and answers checked
   * fields, which go to the engine with the command. No AI, a refusal or a failure: the plain command.
   */
  async function talk(cmd: any, n: any, situation: string) {
    const s = ref.current;
    const text = said.trim();
    setSaid("");
    if (!text || !s.api || typeof s.api.callAi !== "function") return exec(cmd);
    setNotice("…");
    let res: any = null;
    try {
      res = await s.api.callAi(JUDGE, judgeInput(s.w, n, situation, text));
    } catch {
      res = null;
    }
    const words = res && !res.fallback && res.fields ? checkWords({ approach: res.fields.approach, fit: res.fields.fit }) : null;
    const r = exec(words ? { ...cmd, words } : cmd);
    if (r.ok && words && typeof res.fields.gist === "string" && res.fields.gist) setNotice(`${n.short ?? n.name.split(" ")[0]} hears: ${String(res.fields.gist).slice(0, 120)}`);
    return r;
  }
  /** At the end of days lived plainly, the declared Chronicler may write a journal line from the summary. */
  function chronicle(summary: string) {
    const s = ref.current;
    if (!s.api || typeof s.api.callAi !== "function" || !summary) return;
    Promise.resolve(s.api.callAi(CHRONICLER, { days: summary.slice(0, 1200) }))
      .then((res: any) => {
        if (res && !res.fallback && typeof res.text === "string" && res.text.trim()) exec({ type: "diary", text: res.text.trim().slice(0, 800) });
      })
      .catch(() => {});
  }
  function restart() {
    const s = ref.current;
    s.w = newWorld(fnv1a(String(s.api.sessionId || "local") + ":" + s.w.core.done));
    s.clock = s.w.core.now;
    s.last = {};
    s.dirty = true;
    save(true);
    refresh();
  }
  function setModeBoth(m: string) {
    if (ref.current) ref.current.mode = m;
    setMode(m);
  }

  // ----- the frame loop: advance the clock, draw with interpolation -----
  React.useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastHud = 0;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const s = ref.current;
      const canvas = canvasRef.current;
      if (!s || !canvas) return;
      const dt = Math.min(100, now - last);
      last = now;
      const p = player(s.w);
      // The world never moves while a decision is waiting for the player (DEC-0005), whatever the mode,
      // including straight after loading a game saved in the middle of a choice.
      const waiting = !!p.pending && !p.act;
      if (s.mode !== "stop" && !waiting && !document.hidden) {
        // Time the character spends busy (working, talking, eating, gathering) passes quickly for the player;
        // walking and fighting are watched at the live speed.
        const busy = !!p.activity || (!!p.act && p.act.k !== "move" && p.act.k !== "fight" && p.act.k !== "idle");
        const speed = busy ? FAST_SPEED : LIVE_SPEED;
        s.clock = Math.max(s.clock, s.w.core.now) + (dt / 1000) * speed * 10;
        // Days aboard a barge pass at once: the clock runs on to the landing (DEC-0050).
        if (p.act && p.act.k === "journey") s.clock = Math.max(s.clock, p.act.t1);
        // A leap runs the days fast (DEC-0064): two hours of the world each frame.
        if (p.routine) s.clock = Math.max(s.clock, s.w.core.now + 72000);
        const r = s.game.engine.advanceTo(s.w, Math.floor(s.clock), 20000);
        // In a leap, a finished shift or a night's rest is part of the round; anything else stops it.
        if (r.halt && p.routine && r.halt.reason === "activity-ended") s.clock = s.w.core.now;
        else if (r.halt) {
          if (player(s.w).routine && r.halt.reason !== "leap-done") s.game.engine.exec(s.w, { type: "leap", stop: true });
          if (r.halt.reason === "leap-done" || r.halt.reason === "year-turned") chronicle(String(s.w.log.filter((e: any) => e.k === "say").slice(-1)[0]?.d ?? ""));
          s.clock = s.w.core.now;
          s.mode = "stop";
          setMode("stop");
          save(true);
          refresh();
        }
      } else s.clock = s.w.core.now;
      draw(canvas, s.w, s.clock, targetRef.current);
      if (now - lastHud > 250) {
        lastHud = now;
        refresh();
        save(false);
      }
    }
    raf = requestAnimationFrame(frame);
    const vis = () => {
      if (document.hidden) save(true);
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);
  const targetRef = React.useRef(null as string | null);
  targetRef.current = target;

  if (!st) return <div style={S.root}>Loading…</div>;
  const w: World = st.w;
  const p = player(w);
  const m = w.maps[p.map] as GridMap;
  const cal = calendar(w.core.now, START_YEAR);

  function onTap(ev: any) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const [ox, oy] = camera(w, st.clock);
    const x = Math.floor(ox + ((ev.clientX - rect.left) / rect.width) * VIEW_W);
    const y = Math.floor(oy + ((ev.clientY - rect.top) / rect.height) * VIEW_H);
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
    if (target === "cast" && spell) {
      // The place is chosen; the terms are shown before anything is spent.
      setTarget(null);
      setSpell({ ...spell, x, y });
      return;
    }
    if (target) {
      const t = target;
      setTarget(null);
      exec({ type: t, x, y });
      return;
    }
    for (const id in w.ents) {
      const e = w.ents[id] as any;
      if (e.kind === "npc" && !e.dead && e.map === p.map && e.x === x && e.y === y && Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1) {
        const hurt = (p.body && (p.body.bleeding > 0 || p.body.wounds.some((x: any) => x.severity >= 3 && !x.tended))) || (p.sick && p.tended !== Math.floor(w.core.now / 864000));
        if (e.heals && hurt) return void exec({ type: "treat", npc: id });
        setStall(false);
        setSheet(false);
        return void setTalkTo(id);
      }
    }
    if (p.activity || p.pending) return void setNotice(p.pending ? "decide first" : "you are busy; stop first");
    exec({ type: "go", actor: "player", x, y });
  }

  // Places named by coordinates below are Hollin's; on the Sallowmouth quay they are nowhere (DEC-0057).
  const nearTo = (x: number, y: number) => p.map === MAP_ID && Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1;
  const besideEnt = (e: any, r = 1) => !!e && e.map === p.map && Math.abs(p.x - e.x) <= r && Math.abs(p.y - e.y) <= r;
  const onQuay = p.map === PORT_MAP;
  const offered = Object.values(w.contracts).find((c) => (c as Contract).state === "offered") as Contract | undefined;
  const active = Object.values(w.contracts).filter((c) => (c as Contract).state === "active") as Contract[];
  const lines = w.log.filter((e) => e.k === "say" || e.k === "diary").slice(-7);
  const btn = (label: string, on: () => void, key?: string, lit?: boolean) => (
    <button key={key ?? label} style={lit ? S.btnOn : S.btn} onClick={on}>
      {label}
    </button>
  );
  const pct = (o: number[]) => `great ${o[4]}% · success ${o[3]}% · partial ${o[2]}% · failure ${o[1]}% · disaster ${o[0]}%`;

  let panel: any = null;
  const fv = st.game.fightView(w);
  const fe = p.fight ? (w.ents[p.fight.foe] as any) : null;
  const beast = !fe || fe.kind === "beast";
  // The player's own words for a talk (DEC-0065): weighed by the declared judge where the platform offers one.
  const wordsBox = st.api && typeof st.api.callAi === "function" ? (
    <input value={said} onChange={(e: any) => setSaid(e.target.value)} maxLength={400} placeholder="Your own words (optional)" style={WORDS_BOX} />
  ) : null;
  const foeStage = beast ? stageOf(p, speciesOf(fe ?? {}).fact) : 2;
  const her = fe?.foe === "wolf" ? "its" : "her"; // people are known well enough to judge roughly
  if (p.pending === "dead") {
    panel = (
      <div style={S.card}>
        <div style={S.h}>You have died</div>
        <div>Your Thread is cut. The world goes on without you: the forge is lit tomorrow, the market meets on the sixth day.</div>
        <div style={S.dim}>The platform's own rewind restores an earlier moment, with everything as it was then. Or begin another life.</div>
        <div style={S.bar}>{btn("Begin another life", () => restart())}</div>
      </div>
    );
  } else if (fv) {
    const busy = !!p.act;
    panel = (
      <div style={S.card}>
        <div style={S.h}>{fv.foeName} · {fv.foeLooks}</div>
        <div>You: {fv.you}.</div>
        {!beast && !busy ? wordsBox : null}
        <div style={S.dim}>If you guard, {beast ? her : "their"} strike: {showOdds(fv.guardOdds, foeStage)}</div>
        <div style={S.dim}>If you strike: {showOdds(fv.strikeOdds, foeStage)}</div>
        <div style={S.dim}>{beast ? (fe?.foe === "wolf" ? "Backing away, face to it, takes two seconds. It will snap at you as you go." : "Backing away takes two seconds to get clear of her ground. She will strike as you go.") : (fe?.intruding ? "Backing away or yielding lets them go with what they took. Talking takes longer than a blow, and they keep swinging meanwhile." : "Backing away takes two seconds to get out of reach; they will strike as you go. Talking takes longer than a blow. Yielding ends it at once: they take what is owed, and say so to everyone.")}</div>
        {busy ? <div style={S.hint}>…</div> : (
          <div style={S.bar}>
            {btn("Guard", () => exec({ type: "fight", choice: "guard" }))}
            {btn("Strike", () => exec({ type: "fight", choice: "strike" }))}
            {btn("Back away", () => exec({ type: "fight", choice: "back" }))}
            {fv.options.includes("talk") ? btn("Talk them down", () => talk({ type: "fight", choice: "talk" }, fe, fe?.intruding ? "A fight in the dark of your room with someone you caught stealing from you. You are trying to talk them out of it." : "A brawl in the lane. You are trying to talk them out of fighting.")) : null}
            {fv.options.includes("yield") ? btn("Yield", () => exec({ type: "fight", choice: "yield" })) : null}
          </div>
        )}
      </div>
    );
  } else if (offered) {
    const d = st.game.contracts.disclose(offered);
    panel = (
      <div style={S.card}>
        <div style={S.h}>{d.title}</div>
        <div style={S.dim}>Bound by {d.binding}</div>
        {d.grant.map((t: string) => <div key={"g" + t}>You receive: {t}</div>)}
        {d.price.map((t: string) => <div key={"p" + t}>You pay: {t}</div>)}
        {d.reward.map((t: string) => <div key={"r" + t}>On completion: {t}</div>)}
        {d.conditions.map((t: string) => <div key={"c" + t} style={S.dim}>{t}</div>)}
        <div style={S.bar}>
          {btn("Accept", () => exec({ type: "contract.accept", id: offered.id }))}
          {btn("Decline", () => exec({ type: "contract.decline", id: offered.id }))}
        </div>
      </div>
    );
  } else if (p.pending === "intruder" && p.intruder && w.ents[p.intruder.id]) {
    const n = w.ents[p.intruder.id] as any;
    panel = (
      <div style={S.card}>
        <div style={S.h}>{n.name}, in your room in the night</div>
        <div>{`They have ${p.intruder.coins ? money(p.intruder.coins) + " of yours" : "nothing yet"}${p.intruder.bread ? " and your bread" : ""}.`}</div>
        {wordsBox}
        <div style={S.dim}>Talk, and they may put it back and say why they came. Take hold of them, and it is a fight with someone who only wants to get away. Let them go, and they go with it. Shout, and the lane wakes: they may drop it, and everyone will know who.</div>
        <div style={S.bar}>
          {btn("Talk", () => talk({ type: "intruder", choice: "talk" }, n, "You woke in the night to find them in your room with your purse in their hand. You are trying to talk them into putting it back."))}
          {btn("Take hold of them", () => exec({ type: "intruder", choice: "seize" }))}
          {btn("Let them go", () => exec({ type: "intruder", choice: "let-go" }))}
          {btn("Shout", () => exec({ type: "intruder", choice: "shout" }))}
        </div>
      </div>
    );
  } else if (p.pending === "reckoning" && p.reckoning && w.ents[p.reckoning]) {
    const n = w.ents[p.reckoning] as any;
    const g = n.grudge;
    const cost = g ? ((p.inv[g.good] ?? 0) > 0 ? g.owed : 2 * g.owed) : 0;
    panel = (
      <div style={S.card}>
        <div style={S.h}>{n.name} has caught you out</div>
        <div>{g && (p.inv[g.good] ?? 0) > 0 ? `Put the ${GOOD[g.good].name} back and pay its price, ${money(cost)}.` : `The ${g ? GOOD[g.good].name : "good"} is gone: pay twice its price, ${money(cost)}.`} You have {money(p.coins)}.</div>
        {wordsBox}
        <div style={S.dim}>{g && g.saw ? "They saw it with their own eyes." : "Someone told them; they did not see it themselves."} Deny it, and they may shout it to the lane, or come at you. Fight, and it is a fight.</div>
        <div style={S.bar}>
          {p.coins >= cost ? btn("Pay", () => exec({ type: "reckon", choice: "pay" })) : null}
          {btn("Deny it", () => talk({ type: "reckon", choice: "deny" }, n, `They keep the stall and say you took ${g ? GOOD[g.good].name : "something"} without paying${g && g.saw ? "; they saw it themselves" : "; someone told them"}. You are denying it.`))}
          {btn("Fight", () => exec({ type: "reckon", choice: "fight" }))}
        </div>
      </div>
    );
  } else if (p.pending === "port" && p.away) {
    const n = neighbour(w, p.away.to);
    const cut = changerCut(w, p.away.to);
    const pr = (g: string, buy: boolean) => { const v = priceIn(n as any, g); return buy ? Math.ceil((v * (100 + PORT_SPREAD) * (100 + cut)) / 10000) : Math.floor((v * (100 - PORT_SPREAD) * (100 - cut)) / 10000); };
    const goods = ["bread", "ale", ...TRADED];
    panel = (
      <div style={S.card}>
        <div style={S.h}>{n.name}</div>
        <div style={S.dim}>You have {money(p.coins)}. Prices here are the town's, not Hollin's.{cut ? ` They deal in Vessarine coin: a changer takes ${cut} in the hundred on your Compact money, each way.` : ""}{(n as any).toll ? ` Goods for the vale pay ${(n as any).toll} in the hundred at Tolbridge.` : ""}</div>
        {goods.map((g) => (
          <div key={"pg" + g} style={S.bar}>
            <span style={S.grow}>{GOOD[g].name}</span>
            {(n.stock[g] ?? 0) > 0 ? btn("Buy " + money(pr(g, true)), () => exec({ type: "port", choice: "buy", good: g }), "pb" + g) : null}
            {(p.inv[g] ?? 0) > 0 || (ITEM_GOODS[g] && spareItem(p as any, ITEM_GOODS[g])) ? btn("Sell " + money(pr(g, false)), () => exec({ type: "port", choice: "sell", good: g }), "ps" + g) : null}
          </div>
        ))}
        {(n.teachers ?? []).filter((t: any) => !t.dead).map((t: any) => (
          <div key={"pt" + t.fact} style={S.bar}>
            <span style={S.grow}>{t.name}: {TOPICS[t.fact].title.toLowerCase()}</span>
            {stageOf(p, t.fact) < t.to ? btn(`Be taught (${money(t.fee)}, a day)`, () => exec({ type: "port", choice: "learn", fact: t.fact }), "pl" + t.fact) : <span style={S.dim}>you know as much</span>}
          </div>
        ))}
        {(n.books ?? 0) > 0 ? <div style={S.bar}><span style={S.grow}>A copyist's stall: the Lector's primer of the four laws</span>{btn("Buy " + money(200), () => exec({ type: "port", choice: "book" }), "pbook")}</div> : null}
        <div style={S.bar}>{btn("Take a barge home to Hollin", () => exec({ type: "port", choice: "home" }), "home")}</div>
      </div>
    );
  } else if (p.pending === "moot") {
    const c = region(w).com as any;
    const day = Math.floor(w.core.now / 864000);
    const spec = { skill: "persuasion", difficulty: 30, verb: "moot", target: "drain" + day, window: 0 };
    const known = repute(w).score >= 10;
    panel = (
      <div style={S.card}>
        <div style={S.h}>The moot on the green</div>
        <div>{c?.moot?.matter?.by ?? "Someone"} asks for a levy of {money(LEVY)} from every household to mend the Sevrin Drain.</div>
        <div style={S.dim}>The water is {Math.floor((c?.fen?.level ?? 0) / 10)} mm above where it stood before the drain broke{c?.fen?.pool === "drowned" ? ", and the Standing Pool is drowned" : ""}.</div>
        <div style={S.dim}>If you speak (Persuasion {skillOf(p, "persuasion")} against 30): {pct(odds(w, spec))}{known ? "" : ". You are not known here yet: you will be heard by half."}</div>
        {wordsBox}
        <div style={S.bar}>
          {btn("Speak for the levy", () => talk({ type: "moot", choice: "for" }, MOOT_CROWD, "The town moot on the green: you are speaking for a levy on every household to mend the broken drain while the fen water rises."))}
          {btn("Speak against", () => talk({ type: "moot", choice: "against" }, MOOT_CROWD, "The town moot on the green: you are speaking against a levy on every household to mend the broken drain."))}
          {btn("Hold your tongue", () => exec({ type: "moot", choice: "silent" }))}
        </div>
      </div>
    );
  } else if (p.pending === "bellows") {
    panel = (
      <div style={S.card}>
        <div style={S.h}>The bellows have split</div>
        <div>Patch the seam yourself (Smithing {skillOf(p, "smithing")} against difficulty {BELLOWS.difficulty}{p.edge ? ", with the Sure Hand" : ""}).</div>
        <div style={S.dim}>{pct(odds(w, BELLOWS))}</div>
        <div style={S.dim}>The same attempt gives the same result. Change your preparation, not your luck.</div>
        <div style={S.bar}>
          {btn("Patch it", () => exec({ type: "patch" }))}
          {btn("Tell the smith", () => exec({ type: "leave-it" }))}
        </div>
      </div>
    );
  } else if (p.pending === "origin" && !people) {
    // Who your people are (DEC-0067), before the questions about the childhood.
    panel = (
      <div style={S.card}>
        <div style={S.h}>Before Hollin</div>
        <div>You were born</div>
        <div style={S.bar}>{btn("human, in a river hamlet below Tolbridge", () => setPeople("human"), "phuman")}</div>
        <div style={S.bar}>{btn("Oshen, in a nursery pool of the lower fens", () => setPeople("oshen"), "poshen")}</div>
        <div style={S.dim}>Oshen swim as easily as they walk and feel the flow of water, are quick and sharp-eyed but slighter than humans, and must soak their skin every day. Most of Withy End is Oshen; the rest of Hollin is human, and a little wary of them.</div>
        <div style={S.bar}>{btn("Begin as the usual newcomer", () => exec({ type: "origin", usual: true }), "ousual0")}</div>
      </div>
    );
  } else if (p.pending === "origin") {
    const CHAPTERS = chaptersFor(people ?? "human");
    const i = answers.length;
    panel = (
      <div style={S.card}>
        <div style={S.h}>Before Hollin{i < CHAPTERS.length ? ` (${i + 1} of ${CHAPTERS.length})` : ""}</div>
        {i < CHAPTERS.length ? (
          <div>
            <div>{CHAPTERS[i].title}</div>
            {CHAPTERS[i].answers.map((a, k) => <div key={"o" + i + k} style={S.bar}>{btn(a.text, () => setAnswers([...answers, k]), "o" + i + "-" + k)}</div>)}
            <div style={S.bar}>
              {btn("Back", () => (i > 0 ? setAnswers(answers.slice(0, -1)) : setPeople(null)), "oback")}
              {btn("Decide for me", () => exec({ type: "origin", answers: "seed", people }), "oseed")}
              {btn("Begin as the usual newcomer", () => exec({ type: "origin", usual: true, people }), "ousual")}
            </div>
          </div>
        ) : (
          <div style={S.bar}>
            {btn("Begin", () => exec({ type: "origin", answers, people }), "obegin", true)}
            {btn("Back", () => setAnswers(answers.slice(0, -1)), "oback2")}
          </div>
        )}
      </div>
    );
  } else if (onQuay && quayMarket && besideEnt(w.ents["p-market"], 2) && portHolder(w, "dealer")) {
    const n = neighbour(w, "sallowmouth");
    const cut = changerCut(w, "sallowmouth");
    const pr = (g: string, buy: boolean) => { const v = priceIn(n as any, g); return buy ? Math.ceil((v * (100 + PORT_SPREAD) * (100 + cut)) / 10000) : Math.floor((v * (100 - PORT_SPREAD) * (100 - cut)) / 10000); };
    panel = (
      <div style={S.card}>
        <div style={S.h}>The quay market</div>
        <div style={S.dim}>You have {money(p.coins)}. {portHolder(w, "dealer").name} deals in Vessarine coin; the changer takes {cut} in the hundred on your Compact money, each way.</div>
        {["bread", "ale", ...TRADED].map((g) => (
          <div key={"qg" + g} style={S.bar}>
            <span style={S.grow}>{GOOD[g].name}</span>
            {(n.stock[g] ?? 0) > 0 ? btn("Buy " + money(pr(g, true)), () => exec({ type: "port", choice: "buy", good: g }), "qb" + g) : null}
            {(p.inv[g] ?? 0) > 0 || (ITEM_GOODS[g] && spareItem(p as any, ITEM_GOODS[g])) ? btn("Sell " + money(pr(g, false)), () => exec({ type: "port", choice: "sell", good: g }), "qs" + g) : null}
          </div>
        ))}
        <div style={S.bar}>{btn("Done", () => setQuayMarket(false))}</div>
      </div>
    );
  } else if (talkTo && w.ents[talkTo] && (w.ents[talkTo] as any).port && besideEnt(w.ents[talkTo])) {
    // The people of the quay: what they do, and what they will do for a stranger's coin.
    const n = w.ents[talkTo] as any;
    const town = neighbour(w, "sallowmouth");
    const heard = town.chron.filter((e: any) => Math.floor(w.core.now / 864000) - e.day <= 30).slice(-2).map((e: any) => e.text);
    const cut = changerCut(w, "sallowmouth");
    panel = (
      <div style={S.card}>
        <div style={S.h}>{n.name}{n.sick ? " (sick)" : ""}</div>
        <div>{n.line}</div>
        {heard.length ? <div style={S.dim}>On the quay they are saying: {heard.join(" ")}</div> : null}
        {n.port === "changer" ? <div style={S.dim}>The cut today is {cut} in the hundred each way, on everything bought or sold at the market.</div> : null}
        {n.port === "teacher"
          ? (town.teachers ?? []).filter((t: any) => !t.dead).map((t: any) => (
              <div key={"qt" + t.fact} style={S.bar}>
                <span style={S.grow}>{TOPICS[t.fact].title}</span>
                {stageOf(p, t.fact) < t.to ? btn(`Be taught (${money(t.fee)}, a day)`, () => exec({ type: "port", choice: "learn", fact: t.fact }), "ql" + t.fact) : <span style={S.dim}>you know as much</span>}
              </div>
            ))
          : null}
        {n.port === "copyist" ? ((town.books ?? 0) > 0 && besideEnt(w.ents["p-copyist"]) ? <div style={S.bar}><span style={S.grow}>The Lector's primer of the four laws</span>{btn("Buy " + money(200), () => exec({ type: "port", choice: "book" }), "qbook")}</div> : <div style={S.dim}>{(town.books ?? 0) > 0 ? "Stand at the desk to look at the copies." : "No copies are finished just now."}</div>) : null}
        {n.port === "dealer" && besideEnt(w.ents["p-market"], 2) ? <div style={S.bar}>{btn("See what is for sale", () => { setTalkTo(null); setQuayMarket(true); })}</div> : null}
        <div style={S.bar}>{btn("Leave", () => setTalkTo(null))}</div>
      </div>
    );
  } else if (talkTo && w.ents[talkTo] && besideEnt(w.ents[talkTo])) {
    const n = w.ents[talkTo] as any;
    const debt = (p.debts ?? []).find((d: any) => d.to === talkTo);
    panel = (
      <div style={S.card}>
        <div style={S.h}>{n.name}</div>
        <div style={S.dim}>{standing(n)}</div>
        <div style={S.bar}>
          {topicsFor(w, n).map((t) => btn("Ask: " + t.label, () => exec({ type: "ask", npc: talkTo, topic: t.id }), "t" + t.id))}
        </div>
        {requestsFor(p as any, n).length ? wordsBox : null}
        {requestsFor(p as any, n).map((id) => (
          <div key={"r" + id}>
            <div style={S.bar}>{btn(REQUESTS[id].label, () => talk({ type: "request", npc: talkTo, what: id }, n, `You are asking them a favour: ${REQUESTS[id].label.toLowerCase()}.`), "q" + id)}</div>
            <div style={S.dim}>{n.rel.fam >= 8 ? pct(requestOdds(p as any, n, id)) : "You do not know them well enough to judge how they would take it."}</div>
          </div>
        ))}
        {holderOf(w, "reeve")?.id === talkTo && !p.shop ? (
          <div>
            <div style={S.bar}>{btn(`Ask leave to work a trade in the tollhouse back room (${money(SHOP_RENT)} a week)`, () => exec({ type: "lease" }), "lease")}</div>
            <div style={S.dim}>{n.rel.trust >= LEAVE.trust || repute(w).score >= LEAVE.repute ? "The reeve knows enough of you to say yes." : "The reeve gives leave to people the town has reason to trust. You are not one yet."}</div>
          </div>
        ) : null}
        {holderOf(w, "reeve")?.id === talkTo && p.shop && !p.shop.owned ? (
          <div>
            <div style={S.bar}>{btn(`Buy the back room outright (${money(SHOP_PRICE)})`, () => exec({ type: "buy-shop" }), "buyshop")}</div>
            <div style={S.dim}>{p.shop.kept >= BUY_AFTER_KEPT ? "No more rent once it is yours." : "The moot sells to someone who has kept their word to customers a few times first."}</div>
          </div>
        ) : null}
        {talkTo === "dorn" && !p.lock ? <div style={S.bar}>{btn(`Have a lock fitted to your door (${money(LOCK_PRICE)})`, () => exec({ type: "fit-lock" }), "lock")}</div> : null}
        {openTheft(p as any, Math.floor(w.core.now / 864000)) ? <div style={S.bar}>{btn("Say they robbed you", () => exec({ type: "accuse", npc: talkTo }), "accuse")}</div> : null}
        {n.hh && fitted(p.shop) && !p.shop.hand && !n.hired ? <div style={S.bar}>{btn(`Offer them work at the tollhouse (${money(HAND_WAGE)} a week)`, () => exec({ type: "hire", npc: talkTo }), "hire")}</div> : null}
        {lessonsFor(p as any, n).length ? (
          <div style={S.bar}>
            {lessonsFor(p as any, n).map((f) => btn(`Be taught: ${TOPICS[f].title}${lessonFee(n) ? " (" + money(lessonFee(n)) + ")" : ""}`, () => exec({ type: "lesson", npc: talkTo, fact: f }), "l" + f))}
          </div>
        ) : null}
        <div style={S.bar}>
          {GOODS.filter((g) => g.food && (p.inv[g.id] ?? 0) > 0).map((g) => btn("Give a " + g.name, () => exec({ type: "give", npc: talkTo, item: g.id }), "g" + g.id))}
          {debt ? btn("Repay " + money(debt.amount), () => exec({ type: "repay", npc: talkTo })) : null}
          {btn("Leave", () => setTalkTo(null))}
        </div>
      </div>
    );
  } else if (stall && nearTo(16, 9)) {
    const day = Math.floor(w.core.now / 864000);
    const keeper = keeperOf(w) as any;
    const near = (e: any, r: number) => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= r;
    panel = (
      <div style={S.card}>
        <div style={S.h}>The crossroads stall {isMarketDay(day) ? "· market day" : ""}</div>
        <div style={S.dim}>You have {money(p.coins)}. Prices follow what the valley holds.{keeper ? ` ${keeper.name} keeps the stall${near(keeper, 6) ? " and is watching the crossroads" : ", and is not here"}.` : " Nobody keeps the stall now; the dealers' boy comes at market."}</div>
        {keeper && (keeper.refuses ?? 0) > w.core.now ? <div style={S.hint}>{keeper.name.split(" ")[0]} will not deal with you.</div> : null}
        {GOODS.map((g) => {
          const q = quote(w, g.id, day);
          const isItem = !!ITEM_GOODS[g.id];
          const have = isItem ? (spareItem(p, ITEM_GOODS[g.id]) ? 1 : 0) : (p.inv[g.id] ?? 0);
          if (isItem) q.sell = sellPrice(w, g.id);
          return (
            <div key={g.id} style={S.row}>
              <span style={S.grow}>{g.name}{have ? (isItem ? " (you have one to spare)" : ` (you have ${have})`) : ""}</span>
              {btn(`Buy ${money(q.buy)}`, () => exec({ type: "buy", good: g.id }), "b" + g.id)}
              {have > 0 && q.sell > 0 ? btn(`Sell ${money(q.sell)}`, () => exec({ type: "sell", good: g.id }), "s" + g.id) : null}
              {!isItem ? btn("Pocket one", () => exec({ type: "steal", good: g.id }), "t" + g.id) : null}
            </div>
          );
        })}
      </div>
    );
  } else if (forge && (nearTo(14, 3) || atOwnShop(p as any))) {
    const kg = (g: number) => (g >= 1000 ? `${Math.floor(g / 100) / 10} kg` : `${g} g`);
    const mendable = p.items.filter((i: any) => MATERIALS[i.mats[0]].metal && i.cond < i.max);
    panel = (
      <div style={S.card}>
        <div style={S.h}>{officeOf(w, "smith")?.holder === "player" ? "Your forge" : `The second anvil at ${(holderOf(w, "smith")?.name ?? "the smith").split(" ")[0]}'s forge`}</div>
        <div style={S.dim}>Smithing {skillOf(p, "smithing")} ({rankOf(skillOf(p, "smithing"))}). You have {money(p.coins)}{p.metal ? `, ${kg(p.metal)} of iron offcuts` : ""}{p.inv.iron ? `, ${p.inv.iron} bar iron` : ""}. Two operations decide a piece: the forging and the quench. The worse of the two sets its quality.</div>
        {p.unfinished ? <div style={S.bar}>{btn(`Take up the half-made ${FORMS[p.unfinished.form].name} (${p.unfinished.done}/${p.unfinished.parts})`, () => { setForge(null); exec({ type: "resume-make" }); }, "resume")}{btn("Scrap it", () => exec({ type: "scrap" }), "scrap")}</div> : null}
        <div style={S.bar}>
          {FORGE_FORMS.map((f) => btn(FORMS[f].name, () => setForge(f), "f" + f, forge === f))}
        </div>
        {forge !== "open" ? (["quick", "careful", "masterwork"] as const).map((intent) => {
          const plan = makePlan(w, forge, intent);
          return (
            <div key={intent}>
              <div style={S.row}>
                <span style={S.grow}>{INTENTS[intent].name}: {plan.parts >= 60 ? `${Math.round(plan.parts / 6)} hours` : `${plan.parts * 10} min`}, {money(plan.fee + plan.metalCost)}{plan.usesBar ? " and a bar from your pack" : ""}; at best {QUALITY[plan.cap]}</span>
                {btn("Begin", () => { setForge(null); exec({ type: "make", form: forge, intent }); }, "m" + intent)}
              </div>
              <div style={S.dim}>each operation: {pct(plan.odds)}</div>
            </div>
          );
        }) : <div style={S.dim}>Choose what to make.</div>}
        {mendable.map((i: any) => (
          <div key={"mend" + i.id} style={S.row}>
            <span style={S.grow}>{describe(i)} ({i.cond}/{i.max})</span>
            {btn("Mend", () => { setForge(null); exec({ type: "mend", item: i.id }); }, "mb" + i.id)}
          </div>
        ))}
        <div style={S.bar}>{btn("Close", () => setForge(null))}</div>
      </div>
    );
  } else if (spell) {
    const verbs = (Object.keys(VERBS) as (keyof typeof VERBS)[]).filter((v) => (p.skills[VERBS[v].principle] ?? 0) >= 1);
    const placed = spell.x !== undefined;
    // A full store in the pack is spent first if the player chooses it (DEC-0044).
    const phial = p.items.find((i: any) => i.form === "phial" && (i.mana ?? 0) > 0);
    const useStore = !!phial && spell.store !== false;
    const plan = castPlan(w, spell.verb as any, spell.form as any, spell.n, placed ? spell.x! : p.x, placed ? spell.y! : p.y, useStore ? phial.mana : 0);
    const cast = (over?: boolean) => { setSpell(null); exec({ type: "cast", verb: spell.verb, form: spell.form, n: spell.n, x: spell.x, y: spell.y, ...(useStore ? { store: phial.id } : {}), ...(over ? { overdraw: true } : {}) }); };
    const tooFar = plan.dist > WORK_FORMS[spell.form as keyof typeof WORK_FORMS].range;
    panel = (
      <div style={S.card}>
        <div style={S.h}>Compose a working</div>
        <div style={S.bar}>{verbs.map((v) => btn(VERBS[v].name, () => setSpell({ verb: v, form: spell.form, n: spell.n }), "v" + v, spell.verb === v))}</div>
        <div style={S.bar}>{(Object.keys(WORK_FORMS) as (keyof typeof WORK_FORMS)[]).map((f) => btn(WORK_FORMS[f].name, () => setSpell({ verb: spell.verb, form: f, n: spell.n }), "f" + f, spell.form === f))}</div>
        <div style={S.bar}>{[1, 2, 3].map((n) => btn(INTENSITY_NAMES[n], () => setSpell({ verb: spell.verb, form: spell.form, n }), "n" + n, spell.n === n))}</div>
        <div>
          {plan.known ? "A technique you have." : "Untaught: dearer and harder until you have done it cleanly three times."} {placed ? "There" : "Where you stand"}: {plan.cost} mana (you have {p.mana}{useStore ? `, and ${phial.mana} in the phial, spent first` : ""}); the ground is {plan.why}{plan.mult > 1 ? `, ×${plan.mult}` : ""}.
        </div>
        <div style={S.dim}>{pct(plan.odds)}</div>
        {plan.over.short > 0 ? (
          <div style={S.warn}>
            This is {plan.over.short} more than you hold. Taking it out of yourself: strain {plan.over.strain} of 100{plan.over.capLoss > 0 ? `; your reserve would shrink by ${plan.over.capLoss} for good` : ""}{plan.over.fatal ? "; IT WOULD KILL YOU" : ""}. Nothing returns to your reserve until the strain has mended.
          </div>
        ) : null}
        {placed && tooFar ? <div style={S.warn}>Too far for a working {WORK_FORMS[spell.form as keyof typeof WORK_FORMS].name}.</div> : null}
        <div style={S.bar}>
          {!placed ? btn("Choose where", () => setTarget("cast"), "where", target === "cast") : null}
          {phial ? btn(useStore ? "Keep the phial sealed" : "Use the phial", () => setSpell({ ...spell, store: !useStore }), "store", useStore) : null}
          {placed && !tooFar && plan.over.short === 0 ? btn("Do it", () => cast(), "do") : null}
          {placed && !tooFar && plan.over.short > 0 ? btn("Overdraw and do it", () => cast(true), "over") : null}
          {placed ? btn("Another place", () => { setSpell({ verb: spell.verb, form: spell.form, n: spell.n }); setTarget("cast"); }, "again") : null}
          {btn("Leave it", () => { setSpell(null); setTarget(null); }, "leave")}
        </div>
      </div>
    );
  } else if (journal) {
    const known = journalOf(p);
    panel = (
      <div style={S.card}>
        <div style={S.h}>What you know</div>
        <div style={S.dim}>Each thing is marked by how you came by it. What you were told may be wrong; what you have tested is yours.</div>
        {known.map((j) => (
          <div key={j.id}>
            <b>{j.title}</b> <span style={S.dim}>({j.stage}; {j.how}{j.from ? " by " + j.from : ""})</span>
            <div>{j.text}</div>
          </div>
        ))}
        {(p.journal ?? []).length ? <div style={S.h}>Heard lately</div> : null}
        {(p.journal ?? []).slice(-5).reverse().map((j: any) => <div key={"j" + j.topic + j.from} style={S.dim}>{j.from}: {j.text}</div>)}
      </div>
    );
  } else if (sheet) {
    panel = (
      <div style={S.card}>
        <div style={S.h}>What you have become so far</div>
        {recognised(w) ? <div>Known in Hollin as {recognised(w)}</div> : null}
        {titlesOf(p).length ? <div>Called: {titlesOf(p).map((t) => t.name).join(" · ")}</div> : null}
        {traitWords(p).length ? <div>{traitWords(p).slice(0, 4).map((t) => (t.named ? t.word : "a little " + t.word)).join(", ")}</div> : <div style={S.dim}>Nothing you have done has settled what kind of person you are.</div>}
        {(p.years ?? []).length ? <div style={S.dim}>At the year's turn: {p.years[p.years.length - 1].lines.join(" ")}</div> : null}
        {Object.keys(SKILL_NAMES).map((k) => (
          <div key={k}>
            {SKILL_NAMES[k]}: {skillOf(p, k)} ({rankOf(skillOf(p, k))}) <span style={S.dim}>learning {p.lu[k] ?? 0}/{costOfNext(p.skills[k] ?? 0)}</span>
          </div>
        ))}
        {(p.strain ?? 0) > 0 ? <div style={S.warn}>You are {strainWord(p.strain)} (strain {p.strain}). Your reserve will not refill until it mends.</div> : null}
        <div>Mana {p.mana}/{manaCap(p)} · Fatigue {p.fatigue} · Fed {p.nourish} · Spirits {p.spirits}</div>
        <div>Body: {p.body ? woundsText(p.body) : "unhurt"}{p.body && p.body.blood < 100 ? ` · blood ${p.body.blood}` : ""}</div>
        <div>Purse {purse(p.coins)}</div>
        {region(w).com ? <div>Weather: {region(w).com.wx.kind}{(p.wet ?? 0) >= 20 ? " · you are wet through" : ""}</div> : null}
        <div>Warmth of your clothes {warmthOf(wornItems(p), p.wet ?? 0)}°{(p.wet ?? 0) >= 20 ? " (wet)" : ""} · cold {p.cold ?? 0} · load {Math.floor(loadOf(p) / 100) / 10} of {capacityOf(p) / 1000} kg</div>
        {p.items.map((i: any) => {
          const f = FORMS[i.form];
          const on = p.worn.includes(i.id);
          const held = p.wield === i.id;
          return (
            <div key={i.id} style={S.row}>
              <span style={S.grow}>{describe(i, stageOf(p, "mat." + i.mats[0]) >= 2)}{stageOf(p, "mat." + i.mats[0]) >= 3 && FORMS[i.form].weapon && weaponOf(i) ? ` (force ${weaponOf(i).force})` : ""}{held ? " · in hand" : on ? " · worn" : ""}{i.maker ? " · your work" : ""}</span>
              {f.weapon ? btn(held ? "Put away" : "Take in hand", () => exec(held ? { type: "wield" } : { type: "wield", item: i.id }), "w" + i.id) : null}
              {f.wear ? btn(on ? "Take off" : "Put on", () => exec({ type: "wear", item: i.id }), "p" + i.id) : null}
            </div>
          );
        })}
        <div>Carrying: {Object.keys(p.inv).filter((k) => p.inv[k] > 0).map((k) => `${p.inv[k]} ${GOOD[k] ? GOOD[k].name : k}`).join(", ") || "nothing"}</div>
        {(p.debts ?? []).map((d: any) => <div key={"d" + d.to}>You owe {(w.ents[d.to] as any).name} {money(d.amount)}, due in {Math.max(0, Math.ceil((d.due - w.core.now) / 864000))} days.</div>)}
        {p.tutor ? <div>Taught lately: {p.tutor.skill} learning +{p.tutor.bonus}%</div> : null}
        {(p.journal ?? []).slice(-3).map((j: any) => <div key={"j" + j.topic + j.from} style={S.dim}>Heard from {j.from}: {j.text}</div>)}
        {p.shop?.hand && w.ents[p.shop.hand.id] ? <div>Your hand, {(w.ents[p.shop.hand.id] as any).name}: {rankOf(p.shop.hand.skill ?? 5)} at the forge, {p.shop.hand.made} pieces made</div> : null}
        {p.edge ? <div>Held: +{p.edge.add} to your next {p.edge.skill} attempt</div> : null}
        {active.map((c) => (
          <div key={c.id}>
            Bound: {c.title} {c.need ? `(${c.done ?? 0}/${c.need} ${c.qualifies})` : ""}
          </div>
        ))}
        <div style={S.dim}>Ground here: {tempWord(m.env ? m.env.temp[p.y * m.w + p.x] : m.ambient)}, {unlikelihood(m, p.x, p.y).why}. {unlikelihood(m, p.x, p.y).mult === 1 || stageOf(p, "law.tendency.wet") >= 3 ? `Ember Hand here would cost ${emberCost(m, p.x, p.y)} mana.` : stageOf(p, "law.tendency.wet") >= 1 ? "Ember Hand would cost more here than on dry ground; you do not yet know how much." : "You do not know what this ground would ask of the Ember Hand."}</div>
      </div>
    );
  }

  const acts: any[] = [];
  if (!p.pending && !offered && p.body && p.body.bleeding > 0 && !p.activity) acts.push(btn("Bind your wounds", () => exec({ type: "bandage" }), "bandage", true));
  if (p.routine && !p.pending) acts.push(btn(`Living plainly until ${p.routine.label}: stop now`, () => exec({ type: "leap", stop: true }), "leapstop", true));
  else if (!p.pending && !offered) {
    if (p.activity) acts.push(btn("Stop " + (p.activity.kind === "work" || p.activity.kind === "make" ? "working" : "resting"), () => exec({ type: "halt-activity" })));
    else {
      if (nearTo(14, 3)) acts.push(btn("Work a shift (2 h)", () => exec({ type: "work" })));
      // Your own workshop in the tollhouse back room (DEC-0059).
      if (p.shop && p.map === MAP_ID && Math.abs(p.x - SHOP_ANVIL[0]) <= 2 && Math.abs(p.y - SHOP_ANVIL[1]) <= 2) {
        // Pieces on the nail by the door, and the hand (DEC-0066).
        for (const it of p.items.filter((i: any) => i.maker && i.id !== p.wield && !p.worn.includes(i.id)))
          acts.push(btn(`${(p.shop.forSale ?? []).includes(it.id) ? "Take down" : "Hang on the nail for sale"}: ${QUALITY[it.q]} ${FORMS[it.form].name}`, () => exec({ type: "offer", item: it.id }), "offer" + it.id));
        if (p.shop.hand && w.ents[p.shop.hand.id]) acts.push(btn(`Let ${(w.ents[p.shop.hand.id] as any).name} go`, () => exec({ type: "dismiss" }), "dismiss"));
        for (const part of ["hearth", "anvil"] as const) if (!p.shop[part]) acts.push(btn(`${part === "hearth" ? "Build a forge hearth" : "Buy and set an anvil"} (${money(FIT_COST[part])}, ${FIT_HOURS[part]} h)`, () => exec({ type: "fit", part }), "fit" + part));
        if (atOwnShop(p as any)) acts.push(btn(forge ? "Leave your anvil" : "Make at your own anvil", () => setForge(forge ? null : "open"), "ownforge", !!forge));
        for (const o of p.shop.orders) acts.push(btn(`Deliver the ${o.form} to ${o.who.replace(/^One of /, "")} (${money(o.price)}, ${Math.max(0, o.due - Math.floor(w.core.now / 864000))} days left)`, () => exec({ type: "deliver", order: o.id }), "ord" + o.id));
      }
      if (nearTo(14, 3)) acts.push(btn(forge ? "Leave the anvil" : "Make or mend", () => setForge(forge ? null : "open"), "forge", !!forge));
      if (nearTo(27, 6)) {
        acts.push(btn("Stone: ask a bargain", () => exec({ type: "ask-stone", form: "bargain" })));
        acts.push(btn("Stone: ask a trial", () => exec({ type: "ask-stone", form: "trial" })));
        acts.push(btn("Stone: ask to borrow", () => exec({ type: "ask-stone", form: "borrowing" })));
        const empty = p.items.find((i: any) => i.form === "phial" && (i.mana ?? 0) < 10);
        if (empty) acts.push(btn("Fill the phial here (the ground pays)", () => exec({ type: "draw-store", item: empty.id })));
      }
      for (const t of movables(w)) if ((t as any).map === p.map && Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y)) === 1) acts.push(btn("Push " + t.name.replace(/^a /, "the "), () => exec({ type: "push", thing: t.id }), "push" + t.id));
      if (p.map === MAP_ID && Math.abs(p.x - 1) <= 2 && Math.abs(p.y - 8) <= 2)
        for (const f of trade(w)?.fleets ?? []) if (f.lastIn === Math.floor(w.core.now / 864000) && w.core.now % 864000 < 14 * 36000) acts.push(btn(`Take passage with ${f.name} (${money(FARE[f.far])})`, () => exec({ type: "passage", to: f.far }), "pass" + f.far));
      if (p.map === MAP_ID && Math.abs(p.x - 28) <= 3 && Math.abs(p.y - 32) <= 3 && stageOf(p, "hist.way") >= 1) {
        if (stageOf(p, "hist.terms") >= 2) acts.push(btn("Go out to the drowned hall: the door (pour a full store)", () => exec({ type: "hall", way: "door" }), "hall-door"));
        acts.push(btn("Go out to the drowned hall: another way in", () => exec({ type: "hall", way: "side" }), "hall-side"));
      }
      // The smiths' table at the Wool Fair (DEC-0060).
      const fest = festivalOn(Math.floor(w.core.now / 864000));
      const hourNow = Math.floor((w.core.now % 864000) / 36000);
      if (fest?.id === "wool-fair" && hourNow >= FAIR_HOURS[0] && hourNow < FAIR_HOURS[1] && p.shownDay !== Math.floor(w.core.now / 864000) && p.map === MAP_ID && Math.abs(p.x - 9) <= 4 && Math.abs(p.y - 13) <= 4)
        for (const it of p.items.filter((i: any) => i.maker === "you" && i.id !== p.wield && !p.worn.includes(i.id))) acts.push(btn(`Show your ${QUALITY[it.q]} ${FORMS[it.form].name} at the smiths' table (prize ${money(FAIR_PRIZE)})`, () => exec({ type: "show-piece", item: it.id }), "show" + it.id));
      if (onQuay) {
        const hour = Math.floor((w.core.now % 864000) / 36000);
        if (besideEnt(w.ents["p-mooring"], 2)) acts.push(hour >= 6 && hour < 14 ? btn("Take a barge home to Hollin", () => exec({ type: "port", choice: "home" }), "qhome") : <span key="qnb" style={S.dim}>The Hollin barges go up between dawn and the early afternoon.</span>);
        if (besideEnt(w.ents["p-market"], 2) && portHolder(w, "dealer")) acts.push(btn(quayMarket ? "Leave the market" : "Trade at the quay market", () => setQuayMarket(!quayMarket), "qmarket", quayMarket));
      }
      for (const b of p.items.filter((i: any) => i.form === "primer" && i.cond > 0)) acts.push(btn("Read the primer (6 h)", () => exec({ type: "read", item: b.id }), "read" + b.id));
      acts.push(btn("Compose a working", () => setSpell({ verb: "heat", form: "touch", n: 1 }), "compose"));
      acts.push(btn("Ember Hand", () => setTarget(target === "cast-ember" ? null : "cast-ember"), "ember", target === "cast-ember"));
      if (p.tech && p.tech.quench) acts.push(btn("Quenching Palm", () => setTarget(target === "cast-quench" ? null : "cast-quench"), "quench", target === "cast-quench"));
      if ((p.inv.tinder ?? 0) > 0) acts.push(btn("Lay tinder", () => setTarget(target === "lay-tinder" ? null : "lay-tinder"), "tinder", target === "lay-tinder"));
      if (p.map === MAP_ID && Math.abs(p.x - HOLLIN_GATE[0]) <= 1 && Math.abs(p.y - HOLLIN_GATE[1]) <= 1) acts.push(btn("Walk up to the Holt (1 h)", () => exec({ type: "walk", to: "holt" }), "walkholt"));
      if (p.map === HOLT_MAP && Math.abs(p.x - HOLT_GATE[0]) <= 1 && Math.abs(p.y - HOLT_GATE[1]) <= 1) acts.push(btn("Walk back to Hollin (1 h)", () => exec({ type: "walk", to: "hollin" }), "walkhome"));
      acts.push(btn("Gather tinder", () => setTarget(target === "forage" ? null : "forage"), "forage", target === "forage"));
      acts.push(btn("Rest", () => exec({ type: "rest" })));
      if (p.map === MAP_ID && !p.away) {
        // What the plain days are spent on (DEC-0073): tap to change.
        const works = fitted(p.shop) ? ["forge", "forage", "shop"] : ["forge", "forage"];
        const work = works.includes(leapWork) ? leapWork : "forge";
        const workName: Record<string, string> = { forge: "shifts at the forge", forage: "the reeds", shop: "your own anvil" };
        acts.push(btn(`Days spent at: ${workName[work]}`, () => setLeapWork(works[(works.indexOf(work) + 1) % works.length]), "leapwork"));
        acts.push(btn("Live plainly until market day", () => exec({ type: "leap", to: "market", work }), "leapm"));
        acts.push(btn("… for a week", () => exec({ type: "leap", to: "week", work }), "leapw"));
        acts.push(btn("… until the next festival", () => exec({ type: "leap", to: "festival", work }), "leapf"));
        acts.push(btn("… until the season turns", () => exec({ type: "leap", to: "season", work }), "leaps"));
      }
      for (const g of GOODS) if (g.food && (p.inv[g.id] ?? 0) > 0) acts.push(btn("Eat " + g.name, () => exec({ type: "eat", what: g.id }), "eat" + g.id));
      if (nearTo(16, 9)) acts.push(btn(stall ? "Close stall" : "Trade at the stall", () => setStall(!stall), "stall", stall));
    }
  }

  return (
    <div style={S.root}>
      <div style={S.hud}>
        <span>
          {hhmm(w.core.now)} · {cal.day} {MONTHS[cal.month - 1]} {cal.year}
        </span>
        <span>
          Mana {p.mana} · Tired {p.fatigue} · Fed {p.nourish}{p.sick ? " · Sick" : ""}{(p.strain ?? 0) > 0 ? " · Strained" : ""}{(p.cold ?? 0) >= 100 ? " · Freezing" : (p.cold ?? 0) >= 70 ? " · Shivering" : (p.cold ?? 0) >= 40 ? " · Cold" : ""} · {money(p.coins)}
        </span>
      </div>
      <canvas ref={canvasRef} width={VIEW_W * 32} height={VIEW_H * 32} style={S.canvas} onPointerDown={onTap} />
      {panel}
      <div style={S.log}>
        {lines.map((e, i) => (
          <div key={e.t + "-" + i} style={i === lines.length - 1 ? undefined : S.dim}>
            <span style={S.dim}>{hhmm(e.t)} </span>
            {e.k === "diary" ? <i>{String(e.d)}</i> : String(e.d)}
          </div>
        ))}
        {notice ? <div style={S.warn}>({notice})</div> : null}
        {target ? <div style={S.hint}>Tap a tile next to you.</div> : null}
      </div>
      <div style={S.bar}>
        {btn(mode === "stop" ? "▶ Resume" : "⏸ Pause", () => setModeBoth(mode === "stop" ? "live" : "stop"), "clock", mode === "stop")}
        {btn(sheet ? "Close sheet" : "Sheet", () => { setJournal(false); setSheet(!sheet); }, "sheet", sheet)}
        {btn(journal ? "Close journal" : "Journal", () => { setSheet(false); setJournal(!journal); }, "journal", journal)}
        {acts}
      </div>
    </div>
  );
}

function camera(w: World, t: number): [number, number] {
  const p = player(w);
  const m = w.maps[p.map] as GridMap;
  const [px, py] = drawPos(p, t);
  return [Math.max(0, Math.min(m.w - VIEW_W, px + 0.5 - VIEW_W / 2)), Math.max(0, Math.min(m.h - VIEW_H, py + 0.5 - VIEW_H / 2))];
}

function draw(canvas: any, w: World, t: number, target: string | null) {
  const g = canvas.getContext("2d");
  const m = w.maps[player(w).map] as GridMap;
  const T = canvas.width / VIEW_W;
  const [ox, oy] = camera(w, t);
  const cal = calendar(w.core.now);
  const dark = cal.slot === "night" ? 0.45 : cal.slot === "dawn" || cal.slot === "evening" ? 0.18 : 0;
  g.fillStyle = "#000";
  g.fillRect(0, 0, canvas.width, canvas.height);
  const x0 = Math.floor(ox);
  const y0 = Math.floor(oy);
  for (let y = y0; y <= y0 + VIEW_H && y < m.h; y++) {
    for (let x = x0; x <= x0 + VIEW_W && x < m.w; x++) {
      const i = y * m.w + x;
      const sx = (x - ox) * T;
      const sy = (y - oy) * T;
      g.fillStyle = TERRAINS[m.tiles[i]].colour;
      g.fillRect(sx, sy, T + 1, T + 1);
      const e = m.env;
      if (e) {
        if (e.st[i] === FROZEN) {
          g.fillStyle = "rgba(200,230,255,0.7)";
          g.fillRect(sx, sy, T + 1, T + 1);
        } else if (e.moist[i] >= 10 && !TERRAINS[m.tiles[i]].liquid) {
          g.fillStyle = "rgba(40,70,110,0.35)";
          g.fillRect(sx, sy, T + 1, T + 1);
        }
        if (e.fuel[i] === 0 && (TERRAINS[m.tiles[i]].fuel ?? 0) > 0) {
          g.fillStyle = "rgba(20,18,16,0.75)";
          g.fillRect(sx, sy, T + 1, T + 1);
        }
        if (e.st[i] === BURNING) {
          g.fillStyle = (Math.floor(t / 3) + i) % 2 ? "#f08a2b" : "#f6c445";
          g.fillRect(sx + 2, sy + 2, T - 3, T - 3);
        }
        if (e.vap[i] > 0) {
          g.fillStyle = "rgba(225,225,225," + Math.min(0.85, e.vap[i] / 60) + ")";
          g.fillRect(sx, sy, T + 1, T + 1);
        }
      }
    }
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  const ids = Object.keys(w.ents).sort((a, b) => (w.ents[a].kind === "thing" ? 0 : 1) - (w.ents[b].kind === "thing" ? 0 : 1));
  for (const id of ids) {
    const e = w.ents[id] as any;
    const [ex, ey] = drawPos(e, t);
    const sx = (ex - ox) * T;
    const sy = (ey - oy) * T;
    if (sx < -T || sy < -T || sx > canvas.width || sy > canvas.height) continue;
    if (e.dead || (e.map !== undefined && e.map !== (w.ents.player as any).map)) continue;
    if (e.kind === "beast") {
      // Seen only once its signs have been read and it is close.
      const pl = w.ents.player as any;
      if (!e.warned || Math.abs(pl.x - e.x) > 6 || Math.abs(pl.y - e.y) > 6 || e.body.dead) continue;
      g.fillStyle = e.foe === "wolf" ? "#8c8c84" : "#5a3b2a";
      g.beginPath();
      g.ellipse(sx + T / 2, sy + T / 2, T * 0.45, T * 0.3, 0, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    if (e.kind === "thing") {
      g.fillStyle = e.type === "threshold" ? "#b9b2d6" : e.type === "forge" ? "#c2552d" : e.type === "stall" ? "#c9a24a" : e.type === "cart" ? "#9a7a4e" : e.type === "log" ? "#4e3a26" : e.type === "portmarket" ? "#c9a24a" : e.type === "changer" ? "#b08d57" : e.type === "copyist" ? "#8d7a5c" : e.type === "mooring" ? "#3b2c1c" : e.type === "shop-hearth" ? "#c2552d" : e.type === "shop-anvil" ? "#55595e" : e.type === "path" ? "#c8b98a" : "#6b5a44";
      if (e.type === "log") g.fillRect(sx + T * 0.05, sy + T * 0.35, T * 0.9, T * 0.3);
      else g.fillRect(sx + T * 0.2, sy + T * 0.15, T * 0.6, T * 0.7);
    } else {
      g.fillStyle = id === "player" ? "#f3ead2" : "#e0b64a";
      g.beginPath();
      g.arc(sx + T / 2, sy + T / 2, T * 0.36, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#1a1a1a";
      g.font = "bold " + Math.floor(T * 0.42) + "px Georgia";
      g.fillText(id === "player" ? "@" : String(e.name)[0], sx + T / 2, sy + T / 2 + 1);
    }
  }
  if (dark > 0) {
    g.fillStyle = "rgba(8,10,30," + dark + ")";
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (target) {
    const p = player(w);
    g.strokeStyle = "#e8c98a";
    g.lineWidth = 2;
    g.strokeRect((p.x - 1 - ox) * T, (p.y - 1 - oy) * T, T * 3, T * 3);
  }
}
