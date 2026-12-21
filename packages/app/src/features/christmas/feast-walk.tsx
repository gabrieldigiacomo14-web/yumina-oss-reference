import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import "./feast-walk.css";

/**
 * Christmas 2026, the way in to The Feast Table (Jason's idea): you are a Mushie, seen through its own eyes.
 * One unbroken shot of about thirty seconds. You turn your head to the left and look at your left paw, then to
 * the right at your right paw, then walk through a blizzard towards the warm windows of a log cottage. At the
 * door you stop and look up at the lantern, reach up and press the doorbell, wait a moment, and the door swings
 * open on a candle-lit feast; you step in through the doorway into the warm light. It plays once, the first time
 * the Feast Table is opened on this device (watched to the end or skipped), and never with reduced motion.
 * (Jason, Dec 10: once only, and shorter. PLAYBACK skips the paw-looking opening and moves faster through the
 * blizzard and the walk up, about 23 s instead of 40; the bell and the door opening play at full length.)
 *
 * Paintings: Atelier (Seedream 5.0, upscaled; the open doorway repainted into the same picture, so the door can
 * swing open on it). Everything that moves is drawn here: the snow on a canvas, the camera (a head turning,
 * bobbing as it walks), the fog, the paws, the lights and the door, each frame only changing transforms and opacity.
 */

const SEEN_KEY = "yumina:feast-walk-seen";
const markSeen = () => { try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* private mode */ } };

/** Whether the walk-in should play now: only the first time, and not for reduced motion. */
export function feastWalkWanted(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try { return localStorage.getItem(SEEN_KEY) !== "1"; } catch { return true; }
}

const IMG = {
  cottage: "/christmas/feast-walk/cottage.webp",
  door: "/christmas/feast-walk/cottage-door.webp",
  inside: "/christmas/feast-walk/cottage-inside.webp",
  // the one who opens the door (Atelier, Seedream 5.0 Lite from the village's waving Mushie, cut out; Jack, Dec 7: the
  // little village picture blown up at the door was huge and blurry): waving, then "come in"
  host: "/christmas/feast-walk/host-wave.webp",
  hostWelcome: "/christmas/feast-walk/host-welcome.webp",
  // the doorknob stands out from the door in layers (Atelier, Seedream 5.0 Lite; the painted one taken off the door: Jack,
  // Dec 7, flat it did not look 3D)
  // the painting's outer edges (forest and snow, no cottage), mirrored: they carry the scene on to the sides far off
  sideL: "/christmas/feast-walk/cottage-side-l.webp",
  sideR: "/christmas/feast-walk/cottage-side-r.webp",
};
/** how wide each mirrored edge is, as a share of the painting's width */
const SIDE = 0.26;
/** how far the view tilts down when it looks at its hands, as a share of the screen's height */
const TILT = 0.42;
/** The cottage painting is 5120 x 2880 (full size, so it stays sharp right up at the door); points on it as fractions. */
const PW = 5120, PH = 2880;
const DOOR = { x: 0.4521, y: 0.5434, w: 0.087, h: 0.2896 }; // the door itself (its top left corner and size)
const DOOR_MID = { x: DOOR.x + DOOR.w / 2, y: DOOR.y + DOOR.h / 2 };
const BELL = { x: 0.5596, y: 0.6806 }; // the brass doorbell, right of the door frame
const WINDOWS = [{ x: 0.391, y: 0.678 }, { x: 0.606, y: 0.674 }];
const LANTERN = { x: 0.49, y: 0.418 };

/** Timeline, in seconds. */
const T = {
  fadeIn: 1.2,
  lookL: [1.0, 3.4] as const, // looking down to the left: the left hand comes up
  lookR: [4.2, 6.6] as const, // back up, then down to the right: the right hand
  walkStart: 7.2, // into the blizzard, the cottage only faintly seen through it
  wipeStart: 14.6, wipeEnd: 17.8, // a bit past halfway: it stops and rubs its eyes with its right hand...
  walk2Start: 18.2, walkEnd: 25.4, // ...looks up, and the cottage is right there; on to the door and up its two steps,
  // so close the door no longer fits in the view (Jack: no ringing the bell from a few steps off)
  bellLook: [25.7, 31.0] as const, // there: it looks up and to the right at the bell, and back
  reach: 26.8, press: 28.4, release: 28.9, lower: 30.0, // its hand reaching up to it on a slant, and down again
  openStart: 31.2, openEnd: 33.8, // the door swings in; you step back a pace and there is a Mushie, waving
  welcome: 34.5, // "come in": it steps aside, holding an arm out to the room
  inStart: 36.0, inEnd: 39.0, // and you walk in past it
  end: 39.8,
};

/**
 * How the timeline is played back: [from, to, speed] stretches of T, one after another. It starts after the
 * paws (they are gone again at 6.7), runs the white-out blizzard at 3x, the eye rub and the walk up a little
 * faster, and the bell, the door and the way in at their own pace.
 */
const PLAYBACK: readonly (readonly [number, number, number])[] = [
  [6.7, 14.4, 3],
  [14.4, 18.2, 1.4],
  [18.2, 25.6, 1.6],
  [25.6, 31.2, 1.25],
  [31.2, T.end, 1],
];
/** Seconds played -> the moment of T shown, or null once it is over. */
export function walkMoment(played: number): number | null {
  let left = played;
  for (const [from, to, speed] of PLAYBACK) {
    const length = (to - from) / speed;
    if (left < length) return from + left * speed;
    left -= length;
  }
  return null;
}

/** The 3D wreath seen at 0, 4, 8 ... 80 degrees (rendered from its Atelier model). */
const WREATH_STEP = 4;
/** The 3D brass doorknob at the same angles. */
const KNOB_FRAMES = Array.from({ length: 21 }, (_, i) => `/christmas/feast-walk/knob3d/k${String(i).padStart(2, "0")}.webp`);
const WREATH_FRAMES = Array.from({ length: 21 }, (_, i) => `/christmas/feast-walk/wreath3d/w${String(i).padStart(2, "0")}.webp`);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => { const v = clamp01(k); return v * v * (3 - 2 * v); };
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
/** 0 → 1 → 0 over [a, b], with soft ends of length e */
const bump = (t: number, a: number, b: number, e: number) => smooth(span(t, a, a + e)) * (1 - smooth(span(t, b - e, b)));

export function FeastWalkIn({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation("common");
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const finish = useRef(() => {});
  finish.current = () => { if (!done.current) { done.current = true; markSeen(); onDone(); } };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const q = <E extends Element>(s: string) => el.querySelector<E & HTMLElement>(s)!;
    const world = q<HTMLDivElement>(".fw-world");
    const cottage = q<HTMLImageElement>(".fw-img:not(.fw-img--mirror)");
    const sky = q<HTMLDivElement>(".fw-sky");
    const [mirrorL, mirrorR] = Array.from(el.querySelectorAll<HTMLImageElement>(".fw-img--mirror"));
    const doorway = q<HTMLDivElement>(".fw-doorway");
    const door = q<HTMLDivElement>(".fw-door");
    const doorFront = q<HTMLDivElement>(".fw-door--front");
    const doorShade = q<HTMLDivElement>(".fw-door__shade");
    const wreathFace = q<HTMLDivElement>(".fw-wreath3d__face");
    const wreathFrames = Array.from(el.querySelectorAll<HTMLImageElement>(".fw-wreath3d__frame"));
    let wreathShown = 0;
    const knobFace = q<HTMLDivElement>(".fw-knob3d__face");
    const knobFrames = Array.from(el.querySelectorAll<HTMLImageElement>(".fw-knob3d__frame"));
    const host = q<HTMLImageElement>(".fw-host");
    const hostWelcome = q<HTMLImageElement>(".fw-host--welcome");
    const hostShadow = q<HTMLDivElement>(".fw-host-shadow");
    const fog = q<HTMLDivElement>(".fw-fog");
    const ground = q<HTMLDivElement>(".fw-ground");
    const banks = Array.from(el.querySelectorAll<HTMLElement>(".fw-bank"));
    const glowWin = Array.from(el.querySelectorAll<HTMLElement>(".fw-glow--window"));
    const glowLamp = q<HTMLDivElement>(".fw-glow--lamp");
    const glowDoor = q<HTMLDivElement>(".fw-glow--door");
    const warm = q<HTMLDivElement>(".fw-warm");
    const flash = q<HTMLDivElement>(".fw-flash");
    const black = q<HTMLDivElement>(".fw-black");
    const pawL = q<HTMLDivElement>(".fw-paw--left");
    const pawR = q<HTMLDivElement>(".fw-paw--right");
    const ding = q<HTMLDivElement>(".fw-ding");
    const canvas = q<HTMLCanvasElement>(".fw-snow");
    const ctx = canvas.getContext("2d");

    let W = el.clientWidth || 1, H = el.clientHeight || 1;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    // the paws: the drawing is the paw on a long arm reaching up from below the screen (200 x 1100: long enough
    // to reach the bottom edge of a tall phone screen from the middle of it)
    let pw = 120, ph = 660;
    const size = () => {
      W = el.clientWidth || 1; H = el.clientHeight || 1;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      pw = Math.round(Math.min(W * 0.36, H * 0.42)); ph = Math.round(pw * 5.5);
      for (const paw of [pawL, pawR]) { paw.style.width = `${pw}px`; paw.style.height = `${ph}px`; }
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    // (the page garland and its snow would hang over the scene)
    document.documentElement.classList.add("fw-walking");

    // a soft snowflake drawn once, stamped for every flake
    const dot = document.createElement("canvas");
    dot.width = dot.height = 32;
    const dc = dot.getContext("2d")!;
    const g = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.45, "rgba(250,252,255,0.75)"); g.addColorStop(1, "rgba(240,246,255,0)");
    dc.fillStyle = g; dc.fillRect(0, 0, 32, 32);

    // the blizzard: flakes in front of you, at depth z (1 far, 0.08 at your face), blown from the right
    const N = W < 700 ? 560 : 1000;
    const flakes = Array.from({ length: N }, () => spawn(Math.random()));
    function spawn(z: number) {
      return { x: Math.random() * 3.2 - 1.2, y: Math.random() * 2.2 - 1.1, z: 0.08 + z * 0.92, s: 0.6 + Math.random() * 0.9, ph: Math.random() * 6.28, a: 0.45 + Math.random() * 0.5 };
    }

    // the camera: looking at (fx, fy) of the painting, zoomed s, that point put at (ax, ay) on the screen
    const cover = () => Math.max(W / PW, H / PH);
    let cam = { tx: 0, ty: 0, iw: 1, ih: 1, k: 1 };
    const aim = (fx: number, fy: number, s: number, ax: number, ay: number) => {
      const k = cover() * s, iw = PW * k, ih = PH * k;
      let tx = ax - fx * iw, ty = ay - fy * ih;
      // the painting always fills the screen: never show an edge of it
      // (far off, narrower than the screen: its own edges, mirrored, carry its snow and forest on to each side,
      // under the blizzard; it may move only as far as they reach)
      tx = iw >= W ? Math.min(0, Math.max(W - iw, tx)) : Math.min(SIDE * iw, Math.max(W - (1 + SIDE) * iw, tx));
      // (far off on a tall phone screen the painting is not as tall as the screen: it stands on the bottom edge,
      // with the night sky of the page above it, under the fog)
      ty = ih < H ? H - ih : Math.min(0, Math.max(H - ih, ty));
      cam = { tx, ty, iw, ih, k };
      cottage.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
      sky.style.transform = cottage.style.transform;
      mirrorL.style.transform = `translate3d(${(tx - SIDE * iw).toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
      mirrorR.style.transform = `translate3d(${(tx + iw).toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
      doorway.style.transform = `translate3d(${(tx + DOOR.x * iw).toFixed(1)}px, ${(ty + DOOR.y * ih).toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
    };
    const at = (p: { x: number; y: number }) => ({ x: cam.tx + p.x * cam.iw, y: cam.ty + p.y * cam.ih });
    const put = (e: HTMLElement, x: number, y: number, sc: number, op: number) => {
      e.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${sc.toFixed(3)})`;
      e.style.opacity = op.toFixed(3);
    };
    const fade = (e: HTMLElement, op: number) => { e.style.opacity = op.toFixed(3); };
    // a paw: its fingertips (the top middle of the drawing) at (x, y), turned r degrees, squeezed a little by curl
    const paw = (e: HTMLElement, x: number, y: number, r: number, curl: number, big = 1) => {
      e.style.transform = `translate3d(${(x - pw / 2).toFixed(1)}px, ${(y - pw * 0.07).toFixed(1)}px, 0) rotate(${r.toFixed(2)}deg) scale(${(big * (1 + curl * 0.04)).toFixed(3)}, ${(big * (1 - curl * 0.06)).toFixed(3)})`;
    };
    // the paw's tip at its lowest is still far enough up that the arm runs off the bottom of the screen
    const hidden = () => H + pw * 0.2;

    let t0 = -1, last = 0, raf = 0, dinged = false, stepPh = 0;
    const frame = (real: number) => {
      // (on the local test site a recording can step a clock of its own, for smooth frame-by-frame captures)
      const clock = import.meta.env.DEV ? (window as unknown as { __fwClock?: number }).__fwClock : undefined;
      const now = clock ?? real;
      if (t0 < 0) t0 = now;
      const played = (now - t0) / 1000;
      const moment = walkMoment(played);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (moment === null) { finish.current(); return; }
      const tt = moment;
      if (import.meta.env.DEV) el.dataset.t = tt.toFixed(2); // (for screenshots at an exact moment)

      // ── the head: turned left, then right, then ahead; up at the lantern at the door ──
      const left = bump(tt, T.lookL[0], T.lookL[1], 0.8);
      const right = bump(tt, T.lookR[0], T.lookR[1], 0.8);
      const turn = (right - left) * 0.6; // -1 left .. 1 right
      // rubbing its eyes: the right hand up at its face, head bowed a little, standing still
      const wipe = bump(tt, T.wipeStart, T.wipeEnd, 0.6);
      const down = left + right + wipe * 0.25; // looking down at a hand (the snow at its feet comes into view)
      const toBell = bump(tt, T.bellLook[0], T.bellLook[1], 1.0);
      // walking: steps, the head bobbing and swaying with them, slowing as it arrives; two steps through the doorway
      const walking = bump(tt, T.walkStart - 0.2, T.wipeStart + 0.3, 0.8) + bump(tt, T.walk2Start - 0.2, T.walkEnd + 0.5, 0.8) + bump(tt, T.inStart, T.inEnd, 0.5) * 0.8
        + bump(tt, T.openStart + 0.1, T.openStart + 2.1, 0.5) * 0.4; // (the pace back as the door swings in)
      stepPh += dt * 2 * Math.PI * 2 * walking;
      const bob = Math.abs(Math.sin(stepPh)) * walking, sway = Math.sin(stepPh) * walking;
      // a gust now and then shoves the head a little and thickens the snow
      const gust = Math.max(0, Math.sin(tt * 0.8 + 1.2)) ** 3 * (tt < T.walkEnd ? 1 : 0.25);
      const breathe = Math.sin(tt * 1.6) * 0.004;

      // ── the camera ──
      // (the way there in two stretches: most of it in the blizzard, the rest once its eyes are clear)
      const walkK = 0.62 * smooth(span(tt, T.walkStart, T.wipeStart + 0.2)) + 0.38 * smooth(span(tt, T.walk2Start, T.walkEnd + 0.3));
      // its eyes clear: the blizzard thins and the cottage stands there
      const clear = smooth(span(tt, T.wipeEnd - 1.0, T.wipeEnd + 0.4));
      const pIn = span(tt, T.inStart, T.inEnd), suck = pIn * pIn * (3 - 2 * pIn);
      // (on a tall phone screen, aim between the door and the bell, so both are in view at the door)
      const tall = W < H * 0.9;
      // (far off: on a tall phone screen the painting is 1.35 screens wide, so the cottage is small in the snow)
      // (on a computer it starts at four fifths of the screen's width, the cottage small and far off in the snow, as on a phone)
      const s0 = tall ? Math.min(1.4, (W * 1.35) / PW / cover()) : 0.72;
      // (it walks right up to the door: at the end the door fills the view, no stopping a few steps off)
      // (a Mushie is small: right at the door it towers over it, far more than the view can hold)
      const sEnd = 6.2;
      // (as the door swings in it steps back a pace, so the whole doorway is in view and the Mushie in it is small beside
      // the door; then it walks in through the doorway, on the right of the Mushie who stepped aside)
      const back = smooth(span(tt, T.openStart + 0.1, T.openStart + 2.1)); // (with the door: on a phone the Mushie peeked in huge at the edge first; quicker felt like being yanked back)
      const s = s0 * Math.pow(sEnd / s0, walkK) * (1 + breathe) * lerp(1, 0.4, back) * Math.pow(8, suck);
      const fx = lerp(lerp(lerp(lerp(0.5, DOOR_MID.x, walkK), BELL.x - 0.012, toBell), DOOR_MID.x, back), DOOR.x + DOOR.w * 0.52, suck);
      const fy = lerp(lerp(lerp(lerp(0.62, DOOR_MID.y - 0.01, walkK), BELL.y + 0.06, toBell), DOOR.y + DOOR.h * 0.62, back), DOOR.y + DOOR.h * lerp(0.66, 0.5, suck), suck) /* (looking up at the feast as it comes in, not under the table) */;
      const ax = W / 2 - turn * W * 0.2 + sway * W * 0.005 + gust * Math.sin(tt * 7) * W * 0.003;
      // (up the two steps at the door: two higher steps, the view rising with them)
      const stairs = smooth(span(tt, T.walkEnd - 1.6, T.walkEnd));
      const ay = H * 0.5 - down * H * 0.05 + bob * H * (0.012 + stairs * (1 - stairs) * 0.1) + stairs * H * 0.1;
      aim(fx, fy, s, ax, ay);
      // (a touch larger than the screen, so the tilt never shows a corner)
      // (looking down tilts the whole view: the scene slides up and the snow at its feet comes in from below)
      world.style.transform = `translate3d(0, ${(-clamp01(down) * H * TILT).toFixed(1)}px, 0) rotate(${(turn * 2.2 + sway * 0.4).toFixed(3)}deg) scale(1.05)`;

      // ── the blizzard's fog: thick far out, thinning as you get near (in the shelter of the house) ──
      const near = smooth(span(tt, T.walkEnd - 3, T.walkEnd + 0.5));
      const opened = smooth(span(tt, T.openStart, T.openEnd));
      // (in the blizzard it is all but a white-out: only the light from the windows shows; once its eyes are wiped, thin)
      // (nothing at all to see at first: a white-out; only just before it rubs its eyes the faintest shape shows through)
      const whiteout = lerp(1, 0.94, smooth(span(tt, T.wipeStart - 2.5, T.wipeStart + 0.5)));
      const fogA = clamp01((lerp(whiteout, lerp(0.42, 0.3, walkK), clear) * (1 - near * 0.6) + gust * 0.08 * clear) * (1 - opened * 0.5));
      fade(fog, fogA);
      // looking down: the snow at its feet (and its own footprints) comes up into view
      const dn = clamp01(down);
      // (it moves up with the scene, its top fading into the painting's own snow)
      ground.style.transform = `translate3d(0, ${(H * (0.9 - dn * TILT)).toFixed(1)}px, 0)`;
      ground.style.opacity = clamp01(dn * 4).toFixed(3);
      banks.forEach((b, i) => {
        const x = ((tt * (70 + i * 28) + i * 520) % (W * 1.6 + 600)) - 300;
        b.style.transform = `translate3d(${(W * 1.1 - x).toFixed(0)}px, ${(H * (0.25 + i * 0.25) + Math.sin(tt * 0.5 + i) * 20).toFixed(0)}px, 0)`;
        b.style.opacity = (clamp01(fogA * 0.85 + gust * 0.3) * (1 - near * 0.75)).toFixed(3);
      });

      // ── the lights: the windows and the lantern glowing through the snow, softer as the fog clears ──
      const flicker = 0.92 + 0.08 * Math.sin(tt * 9.3) * Math.sin(tt * 3.1);
      // (someone inside heard the bell: the windows brighten while you wait)
      const heard = smooth(span(tt, T.press + 0.6, T.openStart));
      WINDOWS.forEach((w, i) => {
        const p = at(w);
        put(glowWin[i]!, p.x, p.y, cam.iw / 3000, heard * 0.4 * flicker * (1 - suck)); // (no lights on the walk: Jack; they brighten once the bell is rung) // (not over the snow at its feet)
      });
      const lp = at(LANTERN);
      put(glowLamp, lp.x, lp.y, cam.iw / 3400, 0);
      // the warm light pouring out of the opening door, onto the steps and the snow
      // (on the steps and the snow, below the Mushie in the doorway: over it, it washed it out pale)
      const dm = at({ x: DOOR_MID.x, y: DOOR.y + DOOR.h * 1.04 });
      put(glowDoor, dm.x, dm.y, cam.iw / 1700, opened * 0.6 + heard * 0.12);
      fade(warm, opened * 0.35 + suck * 0.5);

      // ── the door: it swings inwards on its left hinge, darker as it turns away from the snow light ──
      const swing = smooth(span(tt, T.openStart, T.openEnd)) ** 1.15;
      // (it stays the same door all the way: it swings to where it hides the open door painted in the doorway)
      const ang = swing * 72 + Math.sin(swing * Math.PI) * 3;
      // (seen from where you stand: the doorway holds the eye, see .fw-doorway)
      door.style.transform = `translateZ(-6px) rotateY(${ang.toFixed(2)}deg)`; // (set a little back in its frame)
      doorFront.style.transform = door.style.transform;
      // the wreath: turned back to face you (it hangs out from the door), showing the 3D wreath at the angle the door has
      // turned to, swinging a little on its hook as the door moves
      const wf = Math.max(0, Math.min(WREATH_FRAMES.length - 1, Math.round(ang / WREATH_STEP)));
      if (wf !== wreathShown) {
        wreathFrames[wreathShown]!.style.opacity = "0"; wreathFrames[wf]!.style.opacity = "1";
        knobFrames[wreathShown]!.style.opacity = "0"; knobFrames[wf]!.style.opacity = "1";
        wreathShown = wf;
      }
      knobFace.style.transform = `rotateY(${(-ang).toFixed(2)}deg)`;
      wreathFace.style.transform = `translateZ(14px) rotateY(${(-ang).toFixed(2)}deg) rotateZ(${(Math.sin(swing * Math.PI * 2) * 3 * (1 - swing)).toFixed(2)}deg)`;
      // the one who opened it: there in the gap as the door swings in, waving, then stepping aside to let you by
      // (Jack, Dec 7: it shook. Now: a gentle wave, a little bob with each one; then "come in" and three small hops aside)
      // (no fading in like a ghost: it is simply there behind the door, and the door swinging in shows it)
      const hostIn = tt >= T.openStart ? 1 : 0;
      // it hops in from the room as the door swings open, arriving as you step back (standing there all along, on a phone it
      // showed huge at the edge first), then waves
      const enterK = span(tt, T.openStart + 0.9, T.openStart + 2.1); // (once the door has swung past, not into it)
      const enter = smooth(enterK);
      const waving = bump(tt, T.openStart + 2.0, T.welcome + 0.2, 0.35);
      const wv = Math.sin((tt - T.openStart) * 5.5);
      const asideK = span(tt, T.welcome + 0.2, T.welcome + 1.2);
      const aside = smooth(asideK);
      // (and as you come in, it backs off further to the left, out of the doorway, so you walk into the room past it)
      const backK = span(tt, T.inStart + 0.1, T.inStart + 1.3);
      const away = smooth(backK);
      const hop = enterK > 0 && enterK < 1 ? Math.abs(Math.sin(enterK * Math.PI * 3)) : asideK > 0 && asideK < 1 ? Math.abs(Math.sin(asideK * Math.PI * 3)) : backK > 0 && backK < 1 ? Math.abs(Math.sin(backK * Math.PI * 3)) * 0.7 : 0;
      const welcome = smooth(span(tt, T.welcome, T.welcome + 0.18));
      // (it leans the way it hops, to the left each time; and while it waits for you, arm out, it rocks gently: stiff, it looked pasted on)
      const moving = (enterK > 0 && enterK < 1) || (asideK > 0 && asideK < 1) || (backK > 0 && backK < 1) ? 1 : 0;
      const idle = bump(tt, T.welcome + 1.2, T.inStart + 0.3, 0.25);
      // (hopping in it goes left; stepping aside and away it goes right, away from the open door: Jack, Dec 7, stepping aside to
      // the left it walked straight through the door)
      const dirX = enterK > 0 && enterK < 1 ? -1 : 1;
      const lean = 7 * dirX * moving * Math.min(1, hop * 1.6) + Math.sin((tt - T.welcome) * 2.6) * 2.2 * idle;
      const breath = Math.sin((tt - T.welcome) * 5.2) * 0.012 * idle;
      const hostT = `translate3d(${((1 - enter) * 300 + aside * 120 + away * 230).toFixed(1)}px, ${(-hop * 18 - Math.max(0, wv) * 5 * waving).toFixed(1)}px, 0) rotate(${(wv * 3 * waving + lean).toFixed(2)}deg) scale(${(1 + (1 - hop) * Math.max(0, -wv) * 0.015 * waving - breath).toFixed(4)}, ${(1 - (1 - hop) * Math.max(0, -wv) * 0.015 * waving + breath).toFixed(4)})`;
      host.style.opacity = (hostIn * (1 - welcome)).toFixed(3);
      hostWelcome.style.opacity = (hostIn * welcome).toFixed(3);
      host.style.transform = hostT;
      hostWelcome.style.transform = hostT + " scale(-1, 1)"; // (turned round: its arm held out back towards the room as it stands aside on the right)
      // its shadow on the floor (without one it looked pasted on), smaller and lighter while it is up in a hop
      const hx = (1 - enter) * 300 + aside * 120 + away * 230;
      hostShadow.style.opacity = (hostIn * (0.8 - hop * 0.4)).toFixed(3);
      hostShadow.style.transform = `translate3d(${hx.toFixed(1)}px, 0, 0) scale(${(1 - hop * 0.25).toFixed(3)})`;
      fade(doorShade, swing * 0.55);

      // ── your paws ──
      // turned left: the left paw comes up into view and flexes; then the right one. At the door the right one
      // reaches up to the bell and presses it. The arm always runs off the bottom of the screen.
      const lo = hidden();
      const lUp = bump(tt, T.lookL[0] + 0.25, T.lookL[1] - 0.1, 0.8), rUp = bump(tt, T.lookR[0] + 0.25, T.lookR[1] - 0.1, 0.8);
      const flexL = Math.max(0, Math.sin((tt - T.lookL[0] - 0.9) * 3.4)) * lUp, flexR = Math.max(0, Math.sin((tt - T.lookR[0] - 0.9) * 3.4)) * rUp;
      // (each hand comes from its own side of the body: up out of the bottom corner, reaching in on a slant towards the
      // middle, the arm running back down to the corner; Jack: "like the hands reach from your body")
      const lx = lerp(W * 0.06, W * 0.38, lUp), ly = lerp(lo, H * 0.54, lUp) + bob * 6;
      let rx = lerp(W * 0.94, W * 0.62, rUp), ry = lerp(lo, H * 0.54, rUp) + bob * 6;
      let rr = -34 + Math.sin(tt * 1.3) * 1.5;
      const lr = 34 - Math.sin(tt * 1.3) * 1.5;
      let rBig = 1;
      if (wipe > 0) {
        // up to its eyes, close and big, rubbing side to side
        const rub = Math.sin((tt - T.wipeStart) * 6.2);
        // (so close it covers its eyes: most of the view)
        rx = lerp(rx, W * 0.52 + rub * W * 0.08, wipe);
        ry = lerp(ry, H * 0.08 + Math.abs(rub) * H * 0.04, wipe);
        rr = lerp(rr, -40 + rub * 10, wipe); // (from the lower right, over its eyes)
        rBig = 1 + wipe * 2.1;
      }
      // the bell
      const bell = at(BELL);
      const reach = smooth(span(tt, T.reach, T.press - 0.15)) * (1 - smooth(span(tt, T.release + 0.1, T.lower)));
      const push = bump(tt, T.press - 0.15, T.release, 0.15);
      if (reach > 0) {
        rx = lerp(W * 0.96, bell.x + pw * 0.02, reach); // (the round top sits a little off the drawing's middle)
        ry = lerp(lo, bell.y - pw * 0.08 - push * pw * 0.05, reach);
        rr = -28; // reaching up on a slant from the lower right
      }
      if (tt >= T.press && !dinged) { dinged = true; ding.classList.add("fw-ding--on"); }
      put(ding, bell.x, bell.y, cam.iw / 3840, 1);
      paw(pawL, lx, ly, lr, flexL);
      paw(pawR, rx, ry, rr, flexR + push, rBig);

      // ── through the doorway: warm light, then a warm flash as you step in ──
      fade(flash, smooth(span(tt, T.inEnd - 1.3, T.inEnd)));
      fade(black, 1 - smooth(span(played, 0, T.fadeIn)));
      el.style.opacity = (1 - smooth(span(tt, T.inEnd, T.end))).toFixed(3);

      // ── the snow ──
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const fwd = 0.1 + walking * 0.26 + suck * 2.5; // you walking into it
        const wind = -(0.55 + gust * 0.9) * (1.5 - clear * 0.5) * (1 - near * 0.55) * (1 - opened * 0.5); // from the right, to the left and middle
        const thick = (1 - clear * 0.35) * (1 - near * 0.4) * (1 - opened * 0.45) * clamp01(1 - suck * 2.2); // (no snow indoors: gone by the time you are in the doorway)
        const f = Math.min(W, H) * 0.5;
        const cx = W / 2 - turn * W * 0.2, cy = H / 2 + bob * H * 0.012;
        for (let i = 0; i < flakes.length; i++) {
          const fl = flakes[i]!;
          fl.z -= fwd * dt * (0.6 + fl.s * 0.3);
          fl.x += wind * dt * (0.8 + fl.s * 0.4) + (0 - fl.x) * dt * 0.05; // (and a little in towards the middle)
          fl.y += (0.12 + Math.sin(tt * 2 + fl.ph) * 0.1) * dt;
          if (fl.z < 0.08 || fl.x < -2.2 || fl.y > 1.4) { Object.assign(fl, spawn(0.6 + Math.random() * 0.4)); fl.x = Math.random() * 3 - 0.6; }
          if (i / flakes.length > thick) continue;
          const sx = cx + (fl.x / fl.z) * f, sy = cy + (fl.y / fl.z) * f;
          if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
          const r = Math.min(32, (2.9 * fl.s) / fl.z);
          ctx.globalAlpha = fl.a * clamp01((1 - fl.z) * 2.2) * clamp01((fl.z - 0.08) * 8);
          // streaked along the wind
          const streak = Math.min(4, 1 + ((Math.abs(wind) * 0.7 + fwd * 0.5) / fl.z) * 0.18);
          ctx.drawImage(dot, sx - r * streak, sy - r, r * 2 * streak, r * 2);
        }
        ctx.globalAlpha = 1;
      }
      raf = requestAnimationFrame(frame);
    };
    // start once the paintings are in (or after two seconds, whatever comes first)
    let started = false;
    const go = () => { if (!started) { started = true; raf = requestAnimationFrame(frame); } };
    const imgs = Array.from(el.querySelectorAll("img"));
    Promise.all(imgs.map((i) => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()))).then(go);
    const fallback = window.setTimeout(go, 2000);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); clearTimeout(fallback); started = true; document.documentElement.classList.remove("fw-walking"); };
  }, []);


  return (
    <div ref={root} className="fw" role="dialog" aria-label={t("christmas.feast.walk.label")}>
      <div className="fw-world">
        <img className="fw-img" src={IMG.cottage} alt="" draggable={false} />
        {/* the night sky going on above the painting (seen far off on a tall phone screen), fading into its top */}
        <img className="fw-img fw-img--mirror" src={IMG.sideL} alt="" draggable={false} style={{ width: SIDE * PW }} />
        <img className="fw-img fw-img--mirror" src={IMG.sideR} alt="" draggable={false} style={{ width: SIDE * PW }} />
        <div className="fw-sky" />
        {/* the door, cut from the painting, over the open doorway painted into the same spot */}
        <div className="fw-doorway" style={{ width: DOOR.w * PW, height: DOOR.h * PH }}>
          {/* the doorway has depth, as a real one in a log wall does (Jack, Dec 7: it was still 2D): the room stands back behind
              it, and the frame's inner sides and its top go back from the front of the wall to the room */}
          <img className="fw-doorway__inside" src={IMG.inside} alt="" draggable={false} />
          <i className="fw-reveal fw-reveal--left" />
          <i className="fw-reveal fw-reveal--right" />
          <i className="fw-reveal fw-reveal--top" />
          {/* a Mushie from inside opens the door for you, waving you in, and steps aside as you come in (Jack) */}
          <div className="fw-door">
            <img src={IMG.door} alt="" draggable={false} />
            <div className="fw-door__shade" />
            {/* the door's thickness: its edge comes into view as it swings open */}
            <div className="fw-door__edge" />
          </div>
          {/* the wreath and the knob ride on a layer that turns exactly with the door but is drawn after it, so the door can
              never hide part of them as it turns (inside the door's own 3D, its left half cut through the wreath) */}
          <div className="fw-door fw-door--front">
            {/* the wreath (Jack, Dec 7: make it really 3D): a 3D model made in Atelier (Hunyuan 3D, from the painted wreath),
                rendered here from 21 angles, 0 to 80 degrees; it hangs out from the door facing you, and shows the angle the door
                has turned to, so its round ring of leaves and berries has real depth all the way round */}
            <div className="fw-wreath3d">
              <img className="fw-wreath3d__shadow" src={WREATH_FRAMES[0]} alt="" draggable={false} />
              <div className="fw-wreath3d__face">
                {WREATH_FRAMES.map((src, i) => <img key={src} className="fw-wreath3d__frame" src={src} alt="" draggable={false} style={{ opacity: i === 0 ? 1 : 0 }} />)}
              </div>
            </div>
            {/* the brass doorknob, a 3D model (a round plate, a neck and a ball) rendered at 21 angles like the wreath: it
                sticks out from the door facing you and shows the angle the door has turned to (Jack, Dec 8: it looked flat) */}
            <div className="fw-knob3d">
              <div className="fw-knob3d__face">
                {KNOB_FRAMES.map((src, i) => <img key={src} className="fw-knob3d__frame" src={src} alt="" draggable={false} style={{ opacity: i === 0 ? 1 : 0 }} />)}
              </div>
            </div>
          </div>
          {/* (drawn over the open door: it stands in the doorway, in front of the door swung back into the room) */}
          <div className="fw-host-shadow" />
          <img className="fw-host" src={IMG.host} alt="" draggable={false} />
          <img className="fw-host fw-host--welcome" src={IMG.hostWelcome} alt="" draggable={false} />
        </div>
      </div>
      <div className="fw-glow fw-glow--door" />
      <div className="fw-fog" />
      <div className="fw-ground"><i /><i /><i /><i /></div>
      <div className="fw-bank" /><div className="fw-bank" /><div className="fw-bank" />
      {/* (the lights shine through the fog) */}
      <div className="fw-glow fw-glow--window" />
      <div className="fw-glow fw-glow--window" />
      <div className="fw-glow fw-glow--lamp" />
      <div className="fw-warm" />
      <canvas className="fw-snow" />
      <div className="fw-ding"><i /><i /></div>
      <div className="fw-paw fw-paw--left"><Paw /></div>
      <div className="fw-paw fw-paw--right"><Paw flip /></div>
      <div className="fw-flash" />
      <div className="fw-black" />
      <div className="fw-skips">
        <button type="button" className="fw-skip" onClick={() => finish.current()}>{t("christmas.feast.walk.skip")}</button>
      </div>
    </div>
  );
}

/**
 * A Mushie's hand as it sees it (drawn after Jack's sketch): one simple curve, a round top with the outer side running a little longer
 * and the inner side tucking in, in the mascot's own tan with its dark brown outline, reaching up from below the screen.
 * Drawn 200 x 1100: the round tip at the top, the arm running to the bottom.
 */
function Paw({ flip = false }: { flip?: boolean }) {
  // (puffy and round: a plump arm and a big soft round end, the outer side a little longer; a soft shine on top)
  return (
    <svg viewBox="0 0 200 1100" style={flip ? { transform: "scaleX(-1)" } : undefined} aria-hidden>
      <path d="M10 1100 C8 760 6 470 10 250 C14 88 58 14 112 14 C174 14 198 92 194 178 C190 250 186 300 186 390 L188 1100" fill="#DCB68B" stroke="#4A2614" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="84" cy="90" rx="30" ry="40" fill="#FFFFFF" opacity="0.32" transform="rotate(-14 84 90)" />
    </svg>
  );
}
