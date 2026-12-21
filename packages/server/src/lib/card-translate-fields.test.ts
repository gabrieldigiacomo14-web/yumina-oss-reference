import assert from "node:assert/strict";
import test from "node:test";
import { worldDefinitionSchema } from "@yumina/engine";
import { translateCard, type ChatFn } from "./card-translate.js";
import { FIELD_TABLE, coversBelow, fieldRule, partOfPath, sentenceValue } from "./card-translate-fields.js";
import { leftoverScan } from "./card-translate-leftover.js";
import { cardParts, diffParts, mergeUpdate, partFingerprints, partOfUnit, translationSourceFor, TRANSLATION_SOURCE_VERSION } from "./card-translate-parts.js";

// ---------------------------------------------------------------------------
// The tripwire: every free-text field of the engine's world schema has a row in the table. A new schema field with
// no row fails here, so somebody has to say whether it is translated, a state value, an id, a link, code, or private.

/** Every path of a zod (v4) schema that holds free text ("string") or anything at all ("open"). */
function textPaths(schema: unknown): Array<{ path: string[]; kind: "string" | "open" }> {
  const out = new Map<string, { path: string[]; kind: "string" | "open" }>();
  const add = (path: string[], kind: "string" | "open") => out.set(`${kind}:${path.join(".")}`, { path, kind });
  const lazies = new WeakSet<object>();
  const walk = (s: any, path: string[], depth: number): void => {
    const def = s?._zod?.def ?? s?.def;
    if (!def || depth > 16) { add(path, "open"); return; }
    switch (def.type) {
      case "string": add(path, "string"); return;
      case "optional": case "default": case "nullable": case "readonly": case "catch": case "prefault": case "nonoptional": walk(def.innerType, path, depth); return;
      case "pipe": walk(def.in, path, depth); return;
      case "lazy": { const inner = def.getter(); if (lazies.has(inner)) { add(path, "open"); return; } lazies.add(inner); walk(inner, path, depth + 1); return; }
      case "object":
        for (const [k, v] of Object.entries(def.shape ?? {})) walk(v, [...path, k], depth + 1);
        if (def.catchall && def.catchall._zod?.def?.type !== "never") add(path, "open");
        return;
      case "array": walk(def.element, [...path, "*"], depth + 1); return;
      case "tuple": (def.items ?? []).forEach((x: unknown, i: number) => walk(x, [...path, String(i)], depth + 1)); return;
      case "record": case "map": walk(def.valueType, [...path, "*"], depth + 1); return;
      case "union": for (const o of def.options ?? []) walk(o, path, depth + 1); return;
      case "intersection": walk(def.left, path, depth + 1); walk(def.right, path, depth + 1); return;
      case "unknown": case "any": case "custom": add(path, "open"); return;
      default: return; // numbers, booleans, enums, literals: not free text
    }
  };
  walk(schema, [], 0);
  return [...out.values()];
}

test("every text field of the world schema is classified in the translator's field table", () => {
  const paths = textPaths(worldDefinitionSchema);
  assert.ok(paths.length > 300, `the schema walk found only ${paths.length} paths: zod internals changed?`);
  assert.ok(paths.some((p) => p.path.join(".") === "reactions.*.elseMessage"), "the walk no longer reaches reactions");
  const missing = paths.filter((p) => (p.kind === "string" ? !fieldRule(p.path) : !coversBelow(p.path)))
    .map((p) => `${p.path.join(".")}${p.kind === "open" ? ".**" : ""}`);
  assert.deepEqual(missing, [], `Add a row to FIELD_TABLE (card-translate-fields.ts) for each: is it text a player or an AI reads, a state value, an id, a link, code, or private?`);
});

test("field rows: first match wins, a part is found from a path", () => {
  assert.equal(fieldRule(["reactions", 2, "then", 0, "event", "message"])?.cls, "text");
  assert.equal(fieldRule(["reactions", 2, "then", 0, "event", "style"])?.cls, "state");
  assert.equal(fieldRule(["reactions", 2, "when", "match", "content", "value"])?.cls, "match");
  assert.equal(fieldRule(["reactions", 2, "when", "match", "variableId", "value"])?.cls, "state");
  assert.equal(fieldRule(["rules", 0, "conditions", 1, "value"])?.cls, "state");
  assert.equal(fieldRule(["worldbooks", 0, "station", "pieces", 0, "conditions", 0, "value"])?.cls, "state");
  assert.equal(fieldRule(["entries", 0, "sealed", "club", "rankName"])?.cls, "id");
  assert.equal(fieldRule(["nothingLikeThis", 0, "x"]), null);
  const schema = { reactions: [{ id: "r1" }, {}], entries: [{ id: "e1" }], rootComponent: { files: {} } };
  assert.equal(partOfPath(["reactions", 0, "name"], schema), "reaction:r1");
  assert.equal(partOfPath(["reactions", 1, "name"], schema), "reaction#1");
  assert.equal(partOfPath(["entries", 0, "initialVariables", "note"], schema), "preset:e1");
  assert.equal(partOfPath(["settings", "playerName"], schema), "playerName");
  assert.equal(partOfUnit("x.reactions.0.then.1.event.message", schema), "reaction:r1");
  // every text row names its part and what the creator is told
  for (const r of FIELD_TABLE) if (r.cls === "text" || r.cls === "value" || r.cls === "match") assert.ok(r.part && r.field, `row ${r.path} needs a part and a field`);
});

test("a value reads as a sentence or as a state", () => {
  assert.equal(sentenceValue("吞噬消化", "zh"), false);
  assert.equal(sentenceValue("校门", "zh"), false);
  assert.equal(sentenceValue("【死亡结局已触发】玩家已精气耗尽、身体彻底无力反抗。", "zh"), true);
  assert.equal(sentenceValue("出去了，一小时后回来", "zh"), true);
  assert.equal(sentenceValue("Safe House", "en"), false);
  assert.equal(sentenceValue("The player has entered the cellar tonight.", "en"), true);
  assert.equal(sentenceValue("@asset:4fb6df28", "zh"), false);
});

// ---------------------------------------------------------------------------
// A card that fills every translatable field, through the translator with a stand-in model.

const STATE = ["开心", "害羞", "学校", "未定"];
/** Every run of Chinese becomes "Tr", except the card's state values and protected spans. */
const tr = (s: string) => s.split(/(⟦[^⟧]*⟧|\{\{[^}]*\}\}|\[[^\]]*\])/).map((p, i) => (i % 2 ? p : p.replace(/[一-鿿]+/g, (m) => (STATE.includes(m) ? m : "Tr")))).join("");
const sentToModel: string[] = [];
const standIn: ChatFn = async (messages) => {
  const system = messages[0]!.content, user = messages[messages.length - 1]!.content;
  sentToModel.push(user);
  let text: string;
  if (system.startsWith("You build a translation glossary")) {
    const names = user.includes("NAMES: [") ? (JSON.parse(user.slice(user.lastIndexOf("NAMES: [") + 7)) as string[]) : [];
    text = JSON.stringify({ terms: Object.fromEntries(names.map((n, i) => [n, `Name${i}`])) });
  } else if (user.startsWith("File ")) text = "I cannot return the file."; // forces the string-by-string pass
  else {
    const body = JSON.parse(user.slice(user.indexOf("{"), user.lastIndexOf("}") + 1)) as Record<string, unknown>;
    text = JSON.stringify(Object.fromEntries(Object.entries(body).map(([k, v]) => [k, Array.isArray(v) ? v.map((_, i) => `word${i}`) : typeof v === "string" ? tr(v) : v])));
  }
  return { text, costUsd: 0.001, model: "stand-in" };
};

const INTERFACE = `export default function Panel() {
  const api = useYumina();
  const mood = api.variables.mood;
  const day = api.variables.day;
  const rows = [{ name: "织音", note: "住在地窖里的人" }];
  return (
    <div className="panel">
      <h1>今日状态</h1>
      <p>{"第 " + day + " 天"}</p>
      <p>第 {day} 天</p>
      <span>{mood === "开心" ? "她看起来很高兴" : "她躲开了你的视线"}</span>
      {rows.map((r) => <b key={r.name}>{r.name}：{r.note}</b>)}
    </div>
  );
}
`;

function fullCard(): Record<string, any> {
  return {
    id: "w1", version: "20.0.0", name: "地窖之夜", description: "一个关于地窖的故事。", author: "a",
    entries: [
      { id: "sys", name: "叙事引擎", role: "system", content: "用自然的中文写作。心情只写 开心 或 害羞。", alwaysSend: true, keywords: [], section: "system-presets" },
      { id: "open", name: "开场", role: "greeting", content: "雨下了一整夜，你站在地窖门口。", keywords: [], section: "system-presets", initialVariables: { place: "学校", note: "今天的天气非常好，适合出门散步。" } },
      { id: "lore", name: "地窖", role: "lore", content: "地窖里又冷又暗，墙上挂着旧油灯。", keywords: ["地窖"], secondaryKeywords: [], section: "system-presets", tags: ["地点"] },
    ],
    entryFolders: [{ id: "f1", name: "世界设定", section: "system-presets", order: 0 }],
    variables: [
      { id: "mood", name: "心情", type: "string", defaultValue: "开心", options: ["开心", "害羞"], behaviorRules: "她高兴的时候写 开心，躲开的时候写 害羞。" },
      { id: "place", name: "地点", type: "string", defaultValue: "学校" },
      { id: "log", name: "记录", type: "string", defaultValue: "未定" },
      { id: "day", name: "天数", type: "number", defaultValue: 1 },
      { id: "stats", name: "属性", type: "json", defaultValue: { hp: 10 }, updateHints: "每个回合更新一次属性。", fields: [{ path: "hp", label: "生命值", description: "角色还剩多少生命。" }] },
    ],
    variableSets: [{ id: "vs1", name: "基础属性", note: "最常用的几个属性。" }],
    memories: [{ id: "m1", name: "地窖的记忆", note: "记下地窖里发生过的事。" }],
    rules: [{
      id: "r1", name: "走进地窖", description: "玩家提到地窖时触发。", trigger: { type: "keyword", keywords: ["地窖"] }, conditions: [{ variableId: "mood", operator: "eq", value: "开心" }], conditionLogic: "all", priority: 0, enabled: true,
      actions: [
        { type: "modify-variable", variableId: "mood", operation: "set", value: "害羞" },
        { type: "modify-variable", variableId: "log", operation: "set", value: "玩家已经走进了地窖，接下来的剧情都围绕地窖展开。" },
        { type: "notify-player", message: "你推开了地窖的门。", style: "info" },
        { type: "inject-directive", directiveId: "d1", content: "从现在起，描写地窖里的气味和声音。", position: "auto" },
      ],
    }],
    reactions: [{
      id: "re1", name: "提到织音", description: "旁白写到织音时提醒玩家。", elseMessage: "现在还进不了地下城。",
      when: { eventType: "message:ai", match: { content: { operator: "contains", value: "织音" } } },
      conditions: [{ variableId: "mood", operator: "eq", value: "开心" }], conditionLogic: "all", priority: 0, enabled: true,
      then: [
        { type: "set", path: "mood", value: "害羞" },
        { type: "set", path: "log", value: "【结局已触发】玩家已经无力反抗，故事进入最后阶段。" },
        { type: "emit", event: { type: "ui:notification", message: "你的灵魂已经足够耀眼。", style: "info" } },
        { type: "emit", event: { type: "ai:context", message: "玩家走进了地下城，从第一层写起。", role: "system" } },
        { type: "emit", event: { type: "ui:moment", title: "初入地下城", message: "巴别塔底下的第一层。", collect: true } },
      ],
    }],
    worldbooks: [{
      id: "wb1", name: "地窖深处", description: "地窖深处的说明。", note: "玩家选了地窖才会加载这一段。", runSummaryPrompt: "总结这一次地窖之行发生了什么。", order: 0,
      activation: { mode: "keywords", keywords: ["深处"], leaveKeywords: ["离开"] },
      station: {
        kind: "worker", name: "记分员", task: "你是记分员，给玩家的每一句回答打分。", takes: "玩家刚说的那句话", archivePrompt: "只记录这一次打分的结果。", say: "none",
        pieces: [{ conditions: [{ variableId: "mood", operator: "eq", value: "害羞" }], text: "如果玩家在说谎，就扣两分。" }],
        output: [{ name: "score", type: "number", hint: "零到十之间的分数" }],
        onError: { fallback: ["暂时没法打分，请再说一次。"] },
      },
    }],
    audioTracks: [{ id: "a1", name: "雨夜", type: "bgm", url: "@asset:11111111", aiNote: "下着雨的夜晚播放这一首。" }],
    sceneImages: [{ id: "s1", name: "走廊的相遇", url: "@asset:22222222", scene: "第一次在走廊里遇见她的时候。", hint: "包厢的门滑开了。" }],
    backgrounds: [{ id: "b1", name: "魅影", url: "@asset:33333333", scene: "夜晚的空舞台。" }],
    conditionalBGM: [{ id: "c1", name: "战斗音乐", triggerType: "keyword", keywords: ["战斗"], conditions: [], targetTrackId: "a1" }],
    components: [{ id: "k1", name: "信用评级", type: "stat-bar", order: 0, config: { variableId: "day" } }],
    replyRules: [{ id: "rr1", name: "隐藏系统状态标签", match: { tag: "state" } }],
    customUI: [],
    rootComponent: { id: "root", name: "主界面", entryFile: "index.tsx", updatedAt: "2026-12-16", files: { "index.tsx": INTERFACE } },
    settings: {
      playerName: "旅行者", greeting: "雨下了一整夜，你站在地窖门口。", systemPrompt: "始终用第二人称叙述。",
      multiplayer: { enabled: true, mode: "story", roles: [{ id: "det", name: "侦探", note: "负责推理的那个人。" }], ai: { names: ["老崩"] } },
    },
    // creator-only or unread: stays, and is not a leftover
    customTags: ["地点"],
    graphLayout: { version: 1, nodes: {}, notes: [{ id: "n1", x: 0, y: 0, w: 1, h: 1, text: "这里以后要加一个结局。" }] },
    firstMessages: [{ id: "fm", label: "开场", content: "旧版本留下的开场白。" }],
  };
}

test("a card that fills every text field comes out with nothing shown in the source language", async () => {
  sentToModel.length = 0;
  const source = fullCard();
  const r = await translateCard({ name: source.name, description: source.description, schema: source, sourceLang: "zh", targetLang: "en" }, standIn);
  const s = r.schema;
  const left = r.report.leftover!;
  assert.equal(left.measured, true);
  assert.deepEqual(left.shown.map((g) => `${g.part} ${g.field}: ${g.samples.join(" | ")}`), [], "nothing a player or an AI reads is still Chinese");
  assert.deepEqual(r.report.problems.filter((p) => p.kind === "untranslated"), []);
  assert.deepEqual(left.unparsed, []);
  assert.equal(left.unlisted.count, 0, left.unlisted.samples.join(" | "));

  // behaviours
  const re = s.reactions[0];
  assert.doesNotMatch(`${re.name} ${re.description} ${re.elseMessage}`, /[一-鿿]/);
  assert.doesNotMatch(re.then[2].event.message + re.then[3].event.message + re.then[4].event.title + re.then[4].event.message, /[一-鿿]/);
  assert.equal(re.then[2].event.style, "info");
  assert.equal(re.then[0].value, "害羞", "a short value an effect writes is a state: kept");
  assert.doesNotMatch(re.then[1].value, /[一-鿿]/, "a sentence an effect writes is translated");
  assert.equal(re.conditions[0].value, "开心");
  assert.equal(re.when.match.content.value, "Name0", "what a reaction looks for in the chat takes the glossary's form");
  assert.equal(s.rules[0].actions[0].value, "害羞");
  assert.doesNotMatch(s.rules[0].actions[1].value, /[一-鿿]/);
  assert.deepEqual(s.rules[0].trigger.keywords, ["地窖", "word0"], "a trigger keeps its keyword and gains a target-language form");
  // situations and their AI
  const wb = s.worldbooks[0];
  assert.doesNotMatch([wb.name, wb.note, wb.runSummaryPrompt, wb.station.name, wb.station.task, wb.station.takes, wb.station.archivePrompt, wb.station.pieces[0].text, wb.station.output[0].hint, wb.station.onError.fallback[0]].join(" "), /[一-鿿]/);
  assert.equal(wb.station.say, "none");
  assert.equal(wb.station.output[0].name, "score");
  assert.equal(wb.station.pieces[0].conditions[0].value, "害羞");
  assert.deepEqual(wb.activation.keywords, ["深处", "word0"]);
  assert.deepEqual(wb.activation.leaveKeywords, ["离开", "word0"]);
  // variables
  assert.deepEqual(s.variables[0].options, ["开心", "害羞"]);
  assert.equal(s.variables[0].defaultValue, "开心");
  assert.doesNotMatch(s.variables[4].updateHints + s.variables[4].fields[0].label + s.variables[4].fields[0].description, /[一-鿿]/);
  assert.equal(s.variables[4].fields[0].path, "hp");
  assert.doesNotMatch(s.variableSets[0].name + s.variableSets[0].note + s.memories[0].name + s.memories[0].note, /[一-鿿]/);
  // openings' starting values: the state stays, the sentence is translated
  assert.equal(s.entries[1].initialVariables.place, "学校");
  assert.doesNotMatch(s.entries[1].initialVariables.note, /[一-鿿]/);
  // sound, pictures, panels, seats
  assert.doesNotMatch([s.audioTracks[0].name, s.audioTracks[0].aiNote, s.sceneImages[0].name, s.sceneImages[0].scene, s.sceneImages[0].hint, s.backgrounds[0].name, s.backgrounds[0].scene, s.conditionalBGM[0].name, s.components[0].name, s.replyRules[0].name, s.rootComponent.name].join(" "), /[一-鿿]/);
  assert.equal(s.audioTracks[0].url, "@asset:11111111");
  assert.deepEqual(s.conditionalBGM[0].keywords, ["战斗", "word0"]);
  assert.doesNotMatch(s.settings.playerName + s.settings.multiplayer.roles[0].name + s.settings.multiplayer.roles[0].note + s.settings.multiplayer.ai.names[0], /[一-鿿]/);
  assert.equal(s.settings.multiplayer.roles[0].id, "det");
  // the interface: display text and the pieces around a number are translated, the compared value is not
  const code = s.rootComponent.files["index.tsx"] as string;
  assert.match(code, /mood === "开心"/);
  assert.doesNotMatch(code.replace(/mood === "开心"/, ""), /[一-鿿]/, code);
  // creator-only and unread text is left alone
  assert.equal(s.graphLayout.notes[0].text, "这里以后要加一个结局。");
  assert.deepEqual(s.customTags, ["地点"]);
  assert.equal(s.firstMessages[0].content, "旧版本留下的开场白。");
  assert.ok(left.state.count > 0 && left.state.samples.includes("开心"));
  assert.ok(!sentToModel.some((u) => u.includes("旧版本留下的开场白") || u.includes("这里以后要加一个结局")), "unread and private text is never sent (or paid for)");
});

test("one source value, one fate: a default, the effect that writes it again and the code that quotes it agree", async () => {
  // A model that never words a text the same way twice: only a value translated once can come out equal everywhere.
  let n = 0;
  const numbered: ChatFn = async (messages) => {
    const system = messages[0]!.content, user = messages[messages.length - 1]!.content;
    if (system.startsWith("You build a translation glossary")) return { text: JSON.stringify({ terms: {} }), costUsd: 0, model: "m" };
    if (user.startsWith("File ")) return { text: "I cannot return the file.", costUsd: 0, model: "m" };
    const body = JSON.parse(user.slice(user.indexOf("{"), user.lastIndexOf("}") + 1)) as Record<string, unknown>;
    return { text: JSON.stringify(Object.fromEntries(Object.entries(body).map(([k, v]) => [k, typeof v === "string" ? tr(v).replace(/Tr/g, () => `Tr${n++}`) : v]))), costUsd: 0, model: "m" };
  };
  const board = [{ id: "intake", status: "active", title: "接收登记", note: "伊地知把你带进结界后，需要在同一天完成登记。" }];
  const IDENTITY = "东京都立咒术高专一年级·临时编入生";
  const NOTICE = "体质耗尽，身体衰竭，这一生结束了。";
  const set = (id: string, path: string, value: unknown) => ({ id, name: id, when: { eventType: "turn:end" }, conditions: [], conditionLogic: "all", priority: 0, enabled: true, then: [{ type: "set", path, value }] });
  const schema = {
    entries: [{ id: "open", name: "开场", role: "greeting", content: "你走进了高专的大门。", keywords: [], section: "system-presets", initialVariables: { board } }],
    variables: [
      { id: "board", name: "委托板", type: "json", defaultValue: board },
      { id: "identity", name: "身份", type: "string", defaultValue: IDENTITY },
      { id: "ending", name: "结局", type: "string", defaultValue: "" },
    ],
    rules: [],
    reactions: [set("seed", "board", board), set("fix", "identity", IDENTITY), set("end-a", "ending", NOTICE), set("end-b", "ending", NOTICE)],
    rootComponent: { id: "r", name: "Panel", entryFile: "index.tsx", files: { "index.tsx": `const FIXED_IDENTITY = "${IDENTITY}";\nexport default function Panel() { const api = useYumina(); return <div><h1>档案</h1><p>{api.variables.identity || FIXED_IDENTITY}</p></div>; }\n` } },
    settings: { greeting: "你走进了高专的大门。" },
  };
  const r = await translateCard({ name: "高专", description: "入学第一天。", schema, sourceLang: "zh", targetLang: "en" }, numbered);
  const s = r.schema;
  // The board: seeded by the default, by the opening and by a behaviour. One translation, three places.
  const def = s.variables[0].defaultValue[0];
  assert.doesNotMatch(def.title + def.note, /[一-鿿]/);
  assert.deepEqual(s.reactions[0].then[0].value, s.variables[0].defaultValue, "the behaviour writes the board in the words the default has");
  assert.deepEqual(s.entries[0].initialVariables.board, s.variables[0].defaultValue);
  assert.equal(def.status, "active");
  // The same notice written by two behaviours reads the same.
  assert.doesNotMatch(s.reactions[2].then[0].value, /[一-鿿]/);
  assert.equal(s.reactions[2].then[0].value, s.reactions[3].then[0].value);
  // A sentence the code quotes as a constant may be checked there: it stays, in all three places.
  assert.equal(s.variables[1].defaultValue, IDENTITY);
  assert.equal(s.reactions[1].then[0].value, IDENTITY);
  assert.ok((s.rootComponent.files["index.tsx"] as string).includes(`"${IDENTITY}"`));
  assert.doesNotMatch(s.rootComponent.files["index.tsx"] as string, /档案/);
  // Kept on purpose is counted as state, not as text somebody forgot.
  assert.deepEqual(r.report.leftover!.shown.map((g) => `${g.part}: ${g.samples.join(" | ")}`), []);
  assert.deepEqual(leftoverScan(null, s, "zh", "en").shown.map((g) => `${g.part}: ${g.samples.join(" | ")}`), [], "a scan of the stored version agrees");
});

test("text left in a part is told to the creator and does not put the version behind the original again", async () => {
  // A behaviour's own script is never rewritten: the sentence it writes stays, is listed, and the record still
  // covers the behaviour, so the language menu does not ask for an update that would change nothing.
  const schema = {
    entries: [{ id: "lore", name: "地窖", role: "lore", content: "地窖里又冷又暗。", keywords: [], section: "system-presets" }],
    variables: [{ id: "log", name: "记录", type: "string", defaultValue: "" }],
    rules: [],
    reactions: [{ id: "script", name: "写记录", when: { eventType: "turn:end" }, conditions: [], conditionLogic: "all", priority: 0, enabled: true, then: [], code: `ctx.set("log", "魅魔已被击退，可以自由收尾。");` }],
    settings: {},
  };
  const meta = { name: "地窖之夜", description: "一个关于地窖的故事。" };
  const r = await translateCard({ ...meta, schema, sourceLang: "zh", targetLang: "en" }, standIn);
  assert.match(r.schema.reactions[0].code, /魅魔已被击退/);
  const told = r.report.problems.filter((p) => p.kind === "untranslated");
  assert.deepEqual(told.map((p) => [p.field, p.where]), [["behavior", "Tr"]], "listed under the behaviour, by its name");
  assert.deepEqual(r.report.untranslatedParts, []);
  const record = translationSourceFor({ from: "w", lang: "en", parts: partFingerprints(meta, schema), untranslated: r.report.untranslatedParts });
  const diff = diffParts(partFingerprints(meta, schema), record.parts, { name: r.name, description: r.description, extendedDescription: null, announcement: null, schema: r.schema });
  assert.equal(diff.total, 0);
});

test("the leftover scan tells shown text from state values, private notes and code roles", () => {
  const card = fullCard();
  const before = leftoverScan({ name: card.name, description: card.description }, card, "zh", "en");
  const parts = new Set(before.shown.map((g) => g.part));
  for (const p of ["title", "description", "entry:sys", "entry:open", "entry:lore", "var:mood", "var:stats", "rule:r1", "reaction:re1", "book:wb1", "audio:a1", "scene:s1", "bg:b1", "cbgm:c1", "comp:k1", "reply:rr1", "vset:vs1", "memory:m1", "preset:open", "playerName", "multiplayer", "root", "file:index.tsx", "folder:f1"]) {
    assert.ok(parts.has(p), `an untranslated card shows text in ${p} (found: ${[...parts].join(", ")})`);
  }
  assert.ok(!before.shown.some((g) => g.samples.includes("这里以后要加一个结局。") || g.samples.includes("旧版本留下的开场白。")));
  assert.ok(before.privateCount >= 3);
  // an interface file that does not parse is named, not skipped
  const broken = { ...card, rootComponent: { ...card.rootComponent, files: { "index.tsx": "export default function () { return <div>没有闭合 }" } } };
  assert.deepEqual(leftoverScan(null, broken, "zh", "en").unparsed, ["index.tsx"]);
  // between two Latin-script languages letters say nothing
  assert.equal(leftoverScan(null, card, "en", "es").measured, false);
  // English left in a Chinese version: a sentence counts, an id or a directive does not
  const zh = { entries: [{ id: "e", name: "引擎", role: "system", content: "更新 [ears: set flat] 然后继续。", section: "system-presets" }, { id: "f", name: "规则", role: "lore", content: "The dorm is old and cold and nobody goes there.", section: "system-presets" }] };
  assert.deepEqual(leftoverScan(null, zh, "en", "zh").shown.map((g) => g.part), ["entry:f"]);
});

// ---------------------------------------------------------------------------
// Updating a version: the newer kinds of part.

const row = { name: "地窖之夜", description: "一个关于地窖的故事。" };
const text = (schema: Record<string, any>) => ({ name: "Cellar Night", description: "A story.", extendedDescription: null, announcement: null, schema });

test("behaviours, tracks, pictures, seats and openings' values are parts of their own", () => {
  const parts = cardParts(row, fullCard());
  for (const k of ["reaction:re1", "audio:a1", "scene:s1", "bg:b1", "cbgm:c1", "comp:k1", "reply:rr1", "vset:vs1", "memory:m1", "preset:open", "playerName", "multiplayer", "root"]) assert.ok(parts.has(k), k);
  // an entry's fingerprint does not move because its opening values now count
  const without = fullCard(); delete without.entries[1].initialVariables;
  assert.equal(partFingerprints(row, fullCard())["entry:open"], partFingerprints(row, without)["entry:open"]);
});

test("an update keeps the version's unchanged behaviours and takes the changed one from the translator", () => {
  const original = fullCard();
  original.reactions.push({ id: "re2", name: "第二条", when: { eventType: "turn:end" }, then: [], conditions: [], conditionLogic: "all", priority: 0, enabled: true });
  const stored = partFingerprints(row, original);
  // the version as translated earlier, with a hand edit and a behaviour of its own
  const version = fullCard();
  version.reactions = [
    { ...original.reactions[0], name: "Mentions Zhiyin (edited by hand)" },
    { ...original.reactions[1], name: "Second" },
    { id: "mine", name: "Only in this language", when: { eventType: "turn:end" }, then: [], conditions: [], conditionLogic: "all", priority: 0, enabled: true },
  ];
  version.audioTracks[0].name = "Rainy Night";
  version.entries[1].initialVariables = { place: "学校", note: "Nice weather today." };
  version.settings.playerName = "Traveller";
  // the original changes its second behaviour only
  const changed = fullCard();
  changed.reactions.push({ id: "re2", name: "第二条（改过）", when: { eventType: "turn:end" }, then: [], conditions: [], conditionLogic: "all", priority: 0, enabled: true });
  const diff = diffParts(partFingerprints(row, changed), stored, text(version));
  assert.deepEqual(diff.changed, ["reaction:re2"]);
  const out = fullCard();
  out.reactions.push({ id: "re2", name: "Second (changed)", when: { eventType: "turn:end" }, then: [], conditions: [], conditionLogic: "all", priority: 0, enabled: true });
  const merged = mergeUpdate({ out: text(out), version: text(version), translate: new Set(diff.changed), stored, storedVersion: TRANSLATION_SOURCE_VERSION });
  assert.deepEqual(merged.schema.reactions.map((r: any) => r.name), ["Mentions Zhiyin (edited by hand)", "Second (changed)", "Only in this language"]);
  assert.equal(merged.schema.audioTracks[0].name, "Rainy Night");
  assert.equal(merged.schema.entries[1].initialVariables.note, "Nice weather today.");
  assert.equal(merged.schema.settings.playerName, "Traveller");
});

test("a record from before the field table: the newer parts are translated once, and nothing is dropped or doubled", () => {
  const original = fullCard();
  const all = partFingerprints(row, original);
  // what the old record held: no key of the newer kinds
  const old = Object.fromEntries(Object.entries(all).filter(([k]) => /^(title|description|extended|announcement|greeting|systemPrompt|ui|file:|entry[:#]|var[:#]|rule[:#]|folder[:#]|book[:#])/.test(k)));
  // the stats variable has fields and hints, which its fingerprint now includes
  delete old["var:stats"];
  const version = fullCard(); // translated then: the newer parts still in Chinese
  version.entries[2].content = "The cellar is cold and dark.";
  const diff = diffParts(all, old, text(version));
  for (const k of ["reaction:re1", "audio:a1", "scene:s1", "preset:open", "playerName", "multiplayer", "root", "var:stats"]) assert.ok(diff.added.includes(k), `${k} is translated on the next update`);
  assert.ok(!diff.changed.includes("entry:lore"), "an entry that was fine is not paid for again");
  const out = fullCard();
  out.reactions[0].name = "Mentions Zhiyin";
  const merged = mergeUpdate({ out: text(out), version: text(version), translate: new Set(diff.changed), stored: old });
  assert.equal(merged.schema.reactions.length, 1);
  assert.equal(merged.schema.reactions[0].name, "Mentions Zhiyin");
  assert.equal(merged.schema.entries[2].content, "The cellar is cold and dark.");
  assert.equal(merged.schema.audioTracks.length, 1);
  // the record written after it is current
  assert.equal(translationSourceFor({ from: "w", lang: "en", parts: all, untranslated: [] }).v, TRANSLATION_SOURCE_VERSION);
});
