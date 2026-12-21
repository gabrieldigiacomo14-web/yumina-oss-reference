import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "@xyflow/react";

/**
 * The lines of an AI held at the screen's edge: from each thing on its block (a lorebook, the
 * variables, a memory) to the block on the board it names, in that thing's colour. What it changes
 * ends in an arrow. Pointing at one thing on the AI's block brings its lines forward.
 *
 * Drawn over the board in screen space, since the held AI is not on the board: it stays put while
 * the board moves under it, and the lines follow the board.
 */

/** The colour of the dot on a chip, by what it names (ai-block.tsx DOT, kind-ink.ts). */
const INK: Record<string, string> = {
  lore: "oklch(0.78 0.1 300)",
  val: "oklch(0.8 0.09 235)",
  mem: "oklch(0.82 0.1 125)",
  game: "oklch(0.78 0.1 20)",
};
const inkOf = (box: string) => INK[box.split(":")[0] ?? ""] ?? "rgba(235, 231, 222, 0.7)";

interface Line { key: string; hot: string; d: string; ink: string; arrow: boolean; dashed: boolean }

export function HeldAiLinks({ resolve, from, aiKey }: {
  /** The board's blocks one thing on the AI's block names, by its box ("lore:x", "val:", "mem:y"). */
  resolve: (box: string) => string[];
  /** The block the game's code is on, when the game calls this AI: the line into RECEIVES comes from it. */
  from?: string;
  /** Which AI is held: a new one is measured again at once. */
  aiKey: string;
}) {
  const transform = useStore((s) => s.transform);
  const nodes = useStore((s) => s.nodes);
  const svgRef = useRef<SVGSVGElement>(null);
  const resolveRef = useRef(resolve);
  resolveRef.current = resolve;
  const [lines, setLines] = useState<Line[]>([]);
  const [hot, setHot] = useState<string | null>(null);
  // The held AI's block lays out after it mounts (fonts, wrapped chips): measured again then.
  const [held, setHeld] = useState(0);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    const board = svg?.closest(".react-flow")?.parentElement;
    const panel = board?.querySelector<HTMLElement>("[data-ai-held]");
    if (!svg || !board || !panel) { setLines([]); return; }
    const at = svg.getBoundingClientRect();
    const edge = panel.getBoundingClientRect();
    const nodeRect = (id: string) => {
      const el = board.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
      const r = el?.getBoundingClientRect();
      return r && r.width > 0 && r.height > 0 ? r : null;
    };
    const groups = [...board.querySelectorAll<HTMLElement>('.react-flow__node[data-id^="situation-group:"]')]
      .map((el) => ({ id: el.dataset.id!, r: el.getBoundingClientRect() }))
      .filter((g) => g.r.width > 0 && g.r.height > 0);
    const out: Line[] = [];
    const curve = (x0: number, y0: number, x1: number, y1: number) => {
      const bend = Math.max(24, (x1 - x0) * 0.5);
      return `M${x0},${y0} C${x0 + bend},${y0} ${x1 - bend},${y1} ${x1},${y1}`;
    };
    const draw = (key: string, hotKey: string, y: number, ids: string[], ink: string, arrow: boolean, dashed: boolean) => {
      // Leaves the held AI at its right edge, level with the thing it is drawn for.
      const x0 = edge.right - at.left;
      const y0 = Math.min(Math.max(y, edge.top + 14), edge.bottom - 14) - at.top;
      const ends: { id: string; x: number; y: number; off: boolean }[] = [];
      // Three or more inside one group (a row of members' scenarios): the line goes to the group,
      // whose members light up; nine branches would cross each other's tiles.
      // A group is drawn behind its members, not as their parent: the one a block sits inside.
      const parentOf = (id: string) => {
        const r = nodeRect(id);
        if (!r) return undefined;
        return groups.find((g) => r.left >= g.r.left && r.right <= g.r.right && r.top >= g.r.top && r.bottom <= g.r.bottom)?.id;
      };
      const inGroup = new Map<string, number>();
      for (const id of ids) { const p = parentOf(id); if (p) inGroup.set(p, (inGroup.get(p) ?? 0) + 1); }
      const targets = [...new Set(ids.map((id) => { const p = parentOf(id); return p && (inGroup.get(p) ?? 0) >= 3 ? p : id; }))];
      for (const id of targets) {
        const r = nodeRect(id);
        // Starts under the held AI: a line there would only hook back behind it.
        if (!r || r.left < edge.right) continue;
        const x = r.left - at.left;
        const y1 = r.top + Math.min(22, r.height / 2) - at.top;
        // Off the screen: the line stops at its edge, dashed, pointing the way.
        const off = x > at.width - 16 || y1 < 8 || y1 > at.height - 8;
        ends.push({ id, x: Math.min(x, at.width - 16), y: Math.min(Math.max(y1, 8), at.height - 8), off });
      }
      const tip = (e: { off: boolean }) => (arrow || e.off ? 9 : 0);
      // One thing that names many blocks (nine scenarios' lorebooks): one line out to them, then
      // a branch to each, instead of nine lines across the board.
      if (ends.length > 2) {
        const jx = Math.max(x0 + 48, Math.min(...ends.map((e) => e.x)) - 56);
        const jy = ends.reduce((sum, e) => sum + e.y, 0) / ends.length;
        out.push({ key: `${key}>trunk`, hot: hotKey, d: curve(x0, y0, jx, jy), ink, arrow: false, dashed });
        for (const e of ends) out.push({ key: `${key}>${e.id}`, hot: hotKey, d: curve(jx, jy, e.x - tip(e), e.y), ink, arrow: arrow || e.off, dashed: dashed || e.off });
        return;
      }
      for (const e of ends) out.push({ key: `${key}>${e.id}`, hot: hotKey, d: curve(x0, y0, e.x - tip(e), e.y), ink, arrow: arrow || e.off, dashed: dashed || e.off });
    };
    for (const chip of panel.querySelectorAll<HTMLElement>("[data-ai-part] [data-ai-chip-box]")) {
      const box = chip.dataset.aiChipBox;
      const part = chip.closest<HTMLElement>("[data-ai-part]")?.dataset.aiPart;
      if (!box || !part) continue;
      const c = chip.getBoundingClientRect();
      // A chip standing for several lorebooks names them all ("lore:a,lore:b"): one line out, a branch to each.
      draw(`${part}|${box}`, `${part}|${box}`, c.top + c.height / 2, box.split(",").flatMap((one) => resolveRef.current(one)), INK[chip.dataset.aiChipKind ?? ""] ?? inkOf(box), part === "out", false);
    }
    if (from) {
      const first = panel.querySelector<HTMLElement>("[data-ai-part='in'] span[title]");
      const c = (first ?? panel.querySelector<HTMLElement>("[data-ai-part='in']"))?.getBoundingClientRect();
      if (c) draw("in|from", "in|from", c.top + c.height / 2, [from], INK.game!, false, true);
    }
    setLines(out);
  }, [transform, nodes, aiKey, from, held]);

  // Re-measure when the held AI's block changes size, and point at one of its things.
  useEffect(() => {
    const svg = svgRef.current;
    const panel = svg?.closest(".react-flow")?.parentElement?.querySelector<HTMLElement>("[data-ai-held]");
    if (!panel) return;
    const sized = new ResizeObserver(() => setHeld((n) => n + 1));
    sized.observe(panel);
    const over = (e: PointerEvent) => {
      const chip = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-ai-chip-box]");
      const part = chip?.closest<HTMLElement>("[data-ai-part]")?.dataset.aiPart;
      setHot(chip && part ? `${part}|${chip.dataset.aiChipBox}` : null);
    };
    const leave = () => setHot(null);
    panel.addEventListener("pointerover", over);
    panel.addEventListener("pointerleave", leave);
    return () => { sized.disconnect(); panel.removeEventListener("pointerover", over); panel.removeEventListener("pointerleave", leave); };
  }, [aiKey]);

  return (
    <svg ref={svgRef} data-ai-held-links="" aria-hidden className="pointer-events-none absolute inset-0 z-[3] h-full w-full overflow-visible">
      <defs>
        {[...new Set(lines.filter((l) => l.arrow).map((l) => l.ink))].map((ink) => (
          <marker key={ink} id={`held-arrow-${ink.replace(/[^a-z0-9]/gi, "")}`} viewBox="0 0 10 10" refX="0" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" fill={ink} />
          </marker>
        ))}
      </defs>
      {lines.map((l) => {
        const lit = !hot || hot === l.hot;
        return (
          <path
            key={l.key}
            data-held-link={l.hot}
            d={l.d}
            fill="none"
            stroke={l.ink}
            strokeWidth={lit && hot ? 2.4 : 1.7}
            strokeOpacity={lit ? 0.9 : 0.15}
            strokeDasharray={l.dashed ? "5 4" : undefined}
            markerEnd={l.arrow ? `url(#held-arrow-${l.ink.replace(/[^a-z0-9]/gi, "")})` : undefined}
          />
        );
      })}
    </svg>
  );
}
