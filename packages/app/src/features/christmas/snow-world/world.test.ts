import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { ORDERS, World, WORLD_POSES } from "./world";
import { AX, BODY, CHIMNEYS, FIELD, HOUSES, LAMP_TOP, MOON, PLACES, ROOFS, TALL, TREE_ART, WHEEL_HOST, clampToField, depthScale, dist, maxY, onPlaza, placeAt, roofTop, setScene, type PlaceName } from "./geometry";

/** Runs the village for a while at 30 frames a second and checks it never breaks its own rules. */
function run(seed: number, minutes: number, each?: (w: World, frame: number) => void) {
  const w = new World(seed);
  const frames = Math.round(minutes * 60 * 30);
  for (let f = 0; f < frames; f++) {
    w.tick(1 / 30);
    each?.(w, f);
  }
  return w;
}

/** Carries a Mushie until its feet are at (x, feet), lets go, and returns every frame of what it does there. */
function setDown(seed: number, x: number, feet: number, secs = 45) {
  const w = new World(seed);
  for (let f = 0; f < 40; f++) w.tick(1 / 30);
  const a = w.agents.find((b) => !b.host && !b.home && b.doing === "free") ?? w.agents[2]!;
  assert.ok(w.grab(a, a.x, a.y + 14));
  // (the hand holds the tip of its cap: 1.16 of its height above its feet)
  for (let f = 0; f < 70; f++) { w.carry(a, x, feet + 1.16 * BODY * depthScale(a.y)); w.tick(1 / 30); }
  const frames: { pose: string; x: number; y: number; size: number; alpha: number; line: number | null; star: number }[] = [];
  let shot = false;
  const look = () => {
    const size = BODY * depthScale(a.y);
    shot ||= !!w.star;
    frames.push({ pose: a.pose, x: a.x * AX, y: a.y + a.lift * size, size, alpha: a.alpha, line: a.line ? a.line.len : null, star: a.line?.star ?? 0 });
  };
  // (the last frame in the hand counts: letting go must not make it jump or change size either)
  look();
  w.release(a);
  for (let f = 0; f < 30 * secs && (a.activity === "dropped" || a.aloft); f++) { w.tick(1 / 30); look(); }
  const seen: string[] = [];
  for (const f of frames) if (seen[seen.length - 1] !== f.pose) seen.push(f.pose);
  return { w, a, frames, seen, shot };
}

// the same days in both paintings: the wide one and the tall one for phones
for (const scene of ["wide", "tall"] as const) describe(`the ${scene} painting`, () => {
beforeEach(() => setScene(scene));

test("every Mushie stays on the snow, with sane numbers, in every pose it is drawn in", () => {
  const poses = new Set<string>(WORLD_POSES);
  run(1, 20, (w) => {
    for (const a of w.agents) {
      for (const v of [a.x, a.y, a.lift, a.rot, a.sx, a.sy, a.alpha]) assert.ok(Number.isFinite(v), `${a.p.name}: not a number`);
      assert.ok(poses.has(a.pose), `${a.p.name}: pose ${a.pose} has no picture`);
      if (a.home) continue;
      // on the field, or on the way to/from a house
      assert.ok(a.x >= FIELD.minX - 0.5 && a.x <= FIELD.maxX + 0.5, `${a.p.name} off the side at x=${a.x.toFixed(1)}`);
      assert.ok(a.y >= FIELD.minY - 0.6 && a.y <= maxY(a.x) + 7, `${a.p.name} off the snow at y=${a.y.toFixed(1)}`);
      assert.ok(a.sx > 0.6 && a.sx < 1.4 && a.sy > 0.6 && a.sy < 1.4, `${a.p.name} squashed too far`);
    }
  });
});

test("over two twenty-minute days the village does nearly everything", () => {
  const seen = new Set([...run(2, 20).log, ...run(12, 20).log]);
  // (running about was taken out on Dec 4: everyone has a job now)
  for (const act of ["build", "dance", "cocoa", "fight", "join fight", "catch", "prank", "go home", "knock", "present", "ornament", "campfire", "snowflakes", "draw", "pile"]) {
    assert.ok(seen.has(act), `never did: ${act} (did: ${[...seen].join(", ")})`);
  }
});

test("Mushies do not stand inside each other for long", () => {
  // (once in a long while two may: a step past each other that takes a moment too long. Counted over 90 minutes, not one lucky day.)
  const stuck: string[] = [];
  for (const seed of [4, 5, 6, 7, 8, 9]) {
  const overlap = new Map<string, number>();
  run(seed, 15, (w) => {
    const vis = w.agents.filter((a) => !a.home);
    for (let i = 0; i < vis.length; i++) {
      for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i]!, b = vis[j]!;
        const key = `${a.id}-${b.id}`;
        // on screen: less than two thirds of a Mushie apart sideways and only a little apart in depth,
        // so one is drawn largely over the other (a quick pass is fine, standing like that is not)
        const playing = (w.t < a.playUntil && a.playmate === b.id) || (w.t < b.playUntil && b.playmate === a.id); // leapfrog, a race
        if (Math.abs(a.x - b.x) * AX < 6 && Math.abs(a.y - b.y) < 4 && !playing && !(a.doing === "chase" || b.doing === "chase" || a.doing === "flee" || b.doing === "flee")) {
          const n = (overlap.get(key) ?? 0) + 1;
          overlap.set(key, n);
          if (n === 30 * 4) stuck.push(`${a.p.name} and ${b.p.name} (${a.activity} / ${b.activity})`);
          assert.ok(n < 30 * 12, `${a.p.name} and ${b.p.name} were drawn over each other for 12 s (${a.activity} / ${b.activity})`);
        } else overlap.delete(key);
      }
    }
  });
  }
  assert.ok(stuck.length <= 3, `drawn over each other for 4 s: ${stuck.join(", ")}`);
});

test("only someone who went inside can be knocked awake, and each house holds one sleeper", () => {
  run(5, 20, (w) => {
    for (let h = 0; h < HOUSES.length; h++) assert.ok(w.agents.filter((a) => a.home && a.house === h).length <= 1, "two sleepers in one house");
    for (const a of w.agents) if (a.knocked) assert.ok(a.house >= 0, `${a.p.name} knocked awake without being in a house`);
  });
});

test("the snowman goes from rolled balls to finished, and a broken one melts away", () => {
  let built = false, broke = false;
  run(6, 30, (w) => {
    const s = w.snowman;
    if (s?.stage === 3) built = true;
    if (s?.broken) broke = true;
    if (s?.broken) assert.ok(w.t - s.brokenAt <= 18.2, "a broken snowman never melted");
  });
  assert.ok(built, "no snowman was ever finished");
  assert.ok(broke, "no snowman was ever knocked over");
});

test("nobody gets stuck: never busy for minutes, and houses are never left booked", () => {
  for (const seed of [41, 42, 43]) {
    const busySince = new Map<number, number>();
    const w = run(seed, 40, (w) => {
      for (const a of w.agents) {
        if (a.doing === "busy" && !a.home && !a.host) {
          if (!busySince.has(a.id)) busySince.set(a.id, w.t);
          assert.ok(w.t - busySince.get(a.id)! < 90, `${a.p.name} busy for 90 s (${a.activity}, ${a.pose})`);
        } else busySince.delete(a.id);
        // a house is booked only by someone on the way home or inside
        if (a.house >= 0) assert.ok(a.home || a.activity === "go home", `${a.p.name} holds a house while ${a.activity}`);
      }
    });
    // late in a long day people still go to bed (houses did not fill up with ghosts)
    // (naps are rarer since Dozy sits by the fire, so the last thousand things done, not the last four hundred)
    assert.ok(w.log.slice(-1000).includes("go home"), "nobody went home late in the day");
  }
});

test("the same seed plays the same day (no hidden randomness)", () => {
  const a = run(7, 2), b = run(7, 2);
  assert.deepEqual(a.agents.map((x) => [x.x.toFixed(3), x.y.toFixed(3), x.pose]), b.agents.map((x) => [x.x.toFixed(3), x.y.toFixed(3), x.pose]));
});

test("nobody pops: no Mushie jumps across the snow or suddenly grows or shrinks between two frames", () => {
  // (Jack, Dec 4: near the forest house one got small, then popped up big and far from the house)
  let pops = 0;
  const seen: string[] = [];
  for (const seed of [3, 4, 5, 6]) {
    const last = new Map<number, { x: number; y: number; s: number; home: boolean }>();
    run(seed, 15, (w) => {
      for (const a of w.agents) {
        const s = depthScale(a.y), l = last.get(a.id);
        last.set(a.id, { x: a.x, y: a.y, s, home: a.home });
        // leaping over a friend really is that fast
        if (!l || a.home || l.home || a.pose === "hop") continue;
        if (dist(l.x, l.y, a.x, a.y) > (a.pose === "tumble" ? 2 : 1.2) || Math.abs(s - l.s) > 0.04) { pops++; if (seen.length < 5) seen.push(`${a.activity} at ${a.x.toFixed(1)},${a.y.toFixed(1)}`); }
      }
    });
  }
  // an hour of village: at most a couple of tiny ones
  assert.ok(pops <= 3, `${pops} pops: ${seen.join("; ")}`);
});

test("clicking Mushies and things at random, and ordering them about, never breaks the village", () => {
  const poses = new Set<string>(WORLD_POSES);
  for (const seed of [31, 32]) {
    const w = new World(seed);
    let pick = seed * 7919;
    const rnd = () => ((pick = (pick * 48271) % 2147483647) / 2147483647);
    for (let f = 0; f < 20 * 60 * 30; f++) {
      w.tick(1 / 30);
      // about every two seconds: click a Mushie (and maybe give an order), or click the fire, the snowman, the tree or a door
      if (f % 60 === 0) {
        const a = w.agents[Math.floor(rnd() * w.agents.length)]!;
        const r = rnd();
        if (r < 0.5) {
          if (w.listen(a)) {
            for (let g = 0; g < 30 * (1 + rnd() * 3); g++) w.tick(1 / 30);
            const o = ORDERS[Math.floor(rnd() * ORDERS.length)]!;
            if (rnd() < 0.8 && w.canOrder(a, o)) assert.ok(w.order(a, o), `${a.p.name} could not start ${o}`);
            else w.letGo(a);
          }
        } else if (r < 0.75) w.poke(["fire", "snowman", "tree", "door0", "bunny", "lamp", "moon"][Math.floor(rnd() * 7)]!);
        else w.throwAt(FIELD.minX + rnd() * 90, 2 + rnd() * 40); // a snowball thrown at the snow (or at a Mushie standing there)
      }
      for (const a of w.agents) {
        assert.ok([a.x, a.y, a.rot, a.lift, a.sx, a.sy, a.alpha].every(Number.isFinite), `${a.p.name} has a broken number`);
        assert.ok(poses.has(a.pose), `${a.p.name} in an undrawn pose ${a.pose}`);
        if (!a.home) assert.ok(a.x > FIELD.minX - 1 && a.x < FIELD.maxX + 1 && a.y > FIELD.minY - 0.7 && a.y < maxY(a.x) + 7, `${a.p.name} off the snow at ${a.x.toFixed(1)},${a.y.toFixed(1)} (${a.activity})`);
      }
      for (let h = 0; h < HOUSES.length; h++) assert.ok(w.agents.filter((a) => a.home && a.house === h).length <= 1, "two in a house");
    }
    assert.ok(w.agents.every((a) => !a.listening || a.react), "someone left facing the screen with no card open");
  }
});

test("picked up and let go anywhere, a Mushie comes back down on the snow and gets on with its day", () => {
  const ends: Record<string, number> = {};
  for (let x = 4; x <= 98; x += 3.5) for (let y = 4; y <= TALL * 1.15; y += 7) for (const fling of [0, 1, -1]) {
    const w = new World(Math.round(x * 100 + y * 7 + fling));
    for (let f = 0; f < 40; f++) w.tick(1 / 30);
    const a = w.agents[(Math.round(x) + Math.round(y)) % (w.agents.length - 1)]!;
    if (!w.grab(a, a.x, a.y + 14)) continue;
    const poses = new Set<string>();
    const look = () => {
      poses.add(a.pose);
      for (const v of [a.x, a.y, a.lift, a.rot, a.sx, a.sy, a.alpha]) assert.ok(Number.isFinite(v), `not a number after a drop at ${x}, ${y}`);
      assert.ok(a.sx > 0.2 && a.sx < 1.9 && a.sy >= 0 && a.sy < 1.9, `squashed too far (${a.sx}, ${a.sy}) at ${x}, ${y}`);
    };
    for (let f = 0; f < 24; f++) { w.carry(a, a.x + (x - a.x) * 0.3, a.y + (y - a.y) * 0.3); w.tick(1 / 30); look(); }
    for (let f = 0; f < 6; f++) { w.carry(a, x + fling * f * 2.5, y + Math.abs(fling) * f * 2); w.tick(1 / 30); look(); }
    w.release(a);
    let secs = 0;
    while ((a.activity === "dropped" || a.aloft) && secs < 60) { w.tick(1 / 30); look(); secs += 1 / 30; }
    assert.ok(secs < 45, `still not back after a drop at ${x}, ${y} (${fling}): ${a.pose}`);
    assert.ok(!a.aloft && !a.held, "still up in the air");
    // (one blocked on its way gets there with the next thing it does)
    const off = () => { const c = clampToField(a.x, a.y); return dist(a.x, a.y, c.x, c.y) > 1.5; };
    for (let f = 0; f < 30 * 12 && !a.home && off(); f++) w.tick(1 / 30);
    if (!a.home && a.activity !== "go home") { const c = clampToField(a.x, a.y); assert.ok(dist(a.x, a.y, c.x, c.y) < 1.5, `left off the snow at ${a.x}, ${a.y} after ${x}, ${y} (${a.activity} ${a.pose})`); }
    for (const p of poses) { assert.ok((WORLD_POSES as readonly string[]).includes(p), `no picture for ${p}`); ends[p] = (ends[p] ?? 0) + 1; }
  }
  // every way of coming down happens somewhere
  for (const p of ["cling", "perch", "perch_b", "perch_c", "peek_tree", "float", "peek", "fallen", "tumble", "held_a", "held_b"]) assert.ok(ends[p], `never seen: ${p}`);
});

test("set down on the tree, a roof, the chimney, the lamp or the moon, it plays its little scene and never pops", () => {
  const roof = ROOFS[0]!, rx = roof.x0 + (roof.x1 - roof.x0) * 0.25;
  const places: [string, number, number, string[]][] = [
    ["the middle of the tree", TREE_ART.x + 1, (TREE_ART.top + TREE_ART.foot) / 2, ["peek_tree", "perch_b"]],
    ["low in the tree", TREE_ART.x - 1.5, TREE_ART.foot + 2, ["peek_tree", "perch_b"]],
    ["the top of the tree", TREE_ART.x, TREE_ART.top - 2, ["perch_b", "wave", "cling", "peek_tree"]],
    ["the ridge of a roof", rx, roofTop(roof, rx)! + 1, ["perch_b", "perch_c"]],
    ["the chimney", CHIMNEYS[0]!.x, CHIMNEYS[0]!.y + 2, ["cheer", "peek"]],
    ["the moon", MOON.x + 0.5 * MOON.r / AX, MOON.y + MOON.r, ["fish", "wave", "float"]],
    ["the moon's left side", MOON.x - 0.9 * MOON.r / AX, MOON.y + 0.2 * MOON.r, ["fish", "wave", "float"]],
  ];
  if (LAMP_TOP) places.push(["the lamp", LAMP_TOP.x, LAMP_TOP.y + 1, ["perch_b", "cling"]]);
  for (const [name, x, feet, poses] of places) for (const seed of [3, 4]) {
    const { a, frames, seen, shot } = setDown(seed, x, feet);
    for (const p of poses) assert.ok(seen.includes(p), `${name}: no ${p} in ${seen.join(" ")}`);
    assert.ok(!a.aloft && a.activity !== "dropped", `${name}: still up there after 45 seconds (${a.pose})`);
    // nothing of the scene is left on it afterwards
    assert.ok(!a.tuck && !a.behind && !a.line && a.alpha === 1, `${name}: left ${JSON.stringify({ tuck: a.tuck, behind: a.behind, line: a.line, alpha: a.alpha })}`);
    // no jump from one place to another, no sudden growing or shrinking, while it can be seen
    for (let i = 1; i < frames.length; i++) {
      const p = frames[i - 1]!, q = frames[i]!;
      if (p.alpha < 0.5 || q.alpha < 0.5) continue;
      const moved = Math.hypot(q.x - p.x, q.y - p.y), grew = Math.abs(q.size / p.size - 1);
      assert.ok(moved < 0.75 * BODY, `${name}: jumped ${moved.toFixed(1)} at frame ${i} (${p.pose} > ${q.pose})`);
      assert.ok(grew < 0.04, `${name}: changed size by ${(grew * 100).toFixed(0)}% at frame ${i} (${p.pose} > ${q.pose})`);
    }
    if (name.startsWith("the moon")) {
      // the line goes down, a star bites, and it lets the star go across the sky
      const fishing = frames.filter((f) => f.line !== null);
      assert.ok(fishing.length > 60 && fishing.some((f) => f.star === 1) && Math.max(...fishing.map((f) => f.line!)) > 1, `${name}: no fishing`);
      assert.ok(shot, `${name}: no shooting star`);
      // up there it is far away: about half its size
      const sat = frames.filter((f) => f.pose === "fish");
      assert.ok(sat.every((f) => Math.abs(f.size / BODY - 0.5) < 0.03), `${name}: not far away`);
    }
  }
});

test("let go over the moon it sits there, then floats down under its umbrella", () => {
  const w = new World(5);
  for (let f = 0; f < 30; f++) w.tick(1 / 30);
  const a = w.agents[2]!;
  assert.ok(w.grab(a, a.x, a.y + 14));
  for (let f = 0; f < 60; f++) { w.carry(a, MOON.x, MOON.y + 8); w.tick(1 / 30); }
  w.release(a);
  const seen: string[] = [];
  for (let f = 0; f < 30 * 24; f++) { w.tick(1 / 30); if (seen[seen.length - 1] !== a.pose) seen.push(a.pose); }
  assert.ok(seen.includes("perch") && seen.includes("fish") && seen.includes("float"), seen.join(" "));
});

test("Jingle minds the prize wheel, and nobody else stands on the plaza", () => {
  let away = 0, inside = 0, n = 0;
  for (const seed of [31, 32, 33]) run(seed, 12, (w, f) => {
    if (f < 300) return;
    n++;
    const j = w.agents.find((a) => a.host)!;
    if (dist(j.x, j.y, WHEEL_HOST.x, WHEEL_HOST.y) > 3) away++;
    for (const a of w.agents) if (!a.host && !a.home && onPlaza(a.x, a.y) < 0.93) inside++;
  });
  assert.ok(away < n * 0.03, `away from the wheel ${away} of ${n} frames`);
  assert.ok(inside < n * 0.03, `someone stood on the plaza ${inside} of ${n} frames`);
});

test("each place answers where its name tag points, and the snow between them does not", () => {
  for (const p of ["wishes", "wheel", "hearth", "feast"] as PlaceName[]) {
    const { look, tag } = PLACES[p];
    assert.equal(placeAt(tag.x, tag.y - 3.5), p, `${p}: under its tag is ${placeAt(tag.x, tag.y - 3.5)}`);
    assert.ok(placeAt(look.x, look.y) === p || p === "wheel" || p === "wishes", `${p}: its middle is ${placeAt(look.x, look.y)}`);
  }
  // (on the tall painting the wheel stands at the very front, so the open snow is beside it)
  assert.equal(scene === "tall" ? placeAt(85, 10) : placeAt(50, 3), null);
});
});
