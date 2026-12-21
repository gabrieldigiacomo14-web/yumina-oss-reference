import { BaseEdge, EdgeLabelRenderer, Position, getBezierPath, useInternalNode, useStore, type EdgeProps } from "@xyflow/react";
import type { EntryLinkKind } from "@yumina/engine";
import { LinkBar } from "./link-bar";

/**
 * A wire that does not cut through the blocks it joins.
 *
 * Every wire leaves a right-hand handle and lands on a left-hand one, which
 * is right while the target sits to the right. But the commonest wire on any
 * card — a behaviour changing a variable — runs the other way: variables
 * stand to the left of behaviours, so the wire left the behaviour's right
 * edge, looped back, and cut straight through both rows at head height. On
 * the tutorial's own sample it was the first wire a new author ever saw.
 *
 * When the target block ends before the source block begins, the wire
 * leaves the source's LEFT edge and lands on the target's RIGHT edge — the
 * short way, across the gap. The handles stay where they are; only the
 * drawn endpoints move.
 */
/** The same line drawn from its other end, so an arrowhead at the end points the right way. */
function reversePath(path: string): string {
  const points = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => `${m[1]} ${m[2]}`);
  const cmds = path.match(/[MLQ]/g) ?? [];
  // M p0, then for each command its points; walk it backwards, keeping each curve's control point.
  const segs: { cmd: string; pts: string[] }[] = [];
  let i = 1;
  for (const cmd of cmds.slice(1)) { const n = cmd === "Q" ? 2 : 1; segs.push({ cmd, pts: points.slice(i, i + n) }); i += n; }
  const out = [`M ${points[points.length - 1]}`];
  for (let k = segs.length - 1; k >= 0; k--) {
    const start = k === 0 ? points[0]! : segs[k - 1]!.pts[segs[k - 1]!.pts.length - 1]!;
    out.push(segs[k]!.cmd === "Q" ? `Q ${segs[k]!.pts[0]} ${start}` : `L ${start}`);
  }
  return out.join(" ");
}

/** Clear of a tile's edge before a routed line turns, and below the tiles it goes under. */
const ROUND_TURN = 14;
const UNDER_GAP = 26;
/** The furthest below its ends a line goes to pass under tiles. Further than this the detour was the
 *  biggest thing on the board (SEVENTEEN's lines went round thirteen tiles, most of a screen down),
 *  so the line goes straight across instead. */
const UNDER_MAX_DROP = 360;

/**
 * An AI's line that would cut through the tiles standing between its two ends goes under them
 * instead: out of the block into the gap beside its tile, down past the lowest tile in the way, along
 * under them, and up or down the margin in front of the AI to its line. Returns null when nothing
 * stands in the way (the usual case: the card's own tile, right beside the column).
 */
function pathUnder(
  nodes: Iterable<{ id: string; type?: string; internals: { positionAbsolute: { x: number; y: number } }; measured?: { width?: number; height?: number } }>,
  ends: { left: number; leftY: number; right: number; rightY: number; skip: ReadonlySet<string> },
): string | null {
  let lane = -Infinity;
  for (const node of nodes) {
    // A group's outline is not a tile: the line passes under the tiles inside it, not under the whole group.
    if (ends.skip.has(node.id) || node.type === "situationGroup") continue;
    const w = node.measured?.width ?? 0;
    const h = node.measured?.height ?? 0;
    const { x, y } = node.internals.positionAbsolute;
    // Wholly between the two ends, and across the straight way from one to the other.
    if (w < 120 || x < ends.left + 2 || x + w > ends.right - 2) continue;
    if (y > Math.max(ends.leftY, ends.rightY) || y + h < Math.min(ends.leftY, ends.rightY)) continue;
    lane = Math.max(lane, y + h);
  }
  if (lane === -Infinity || lane - Math.max(ends.leftY, ends.rightY) > UNDER_MAX_DROP) return null;
  const y = Math.max(lane, ends.leftY) + UNDER_GAP;
  const r = ROUND_TURN;
  const a = ends.left + r;
  const b = ends.right - r * 2;
  const up = ends.rightY < y;
  return [
    `M ${ends.left} ${ends.leftY}`,
    `Q ${a} ${ends.leftY} ${a} ${ends.leftY + r}`,
    `L ${a} ${y - r}`,
    `Q ${a} ${y} ${a + r} ${y}`,
    `L ${b - r} ${y}`,
    `Q ${b} ${y} ${b} ${up ? y - r : y + r}`,
    `L ${b} ${up ? ends.rightY + r : ends.rightY - r}`,
    `Q ${b} ${ends.rightY} ${b + r} ${ends.rightY}`,
    `L ${ends.right} ${ends.rightY}`,
  ].join(" ");
}

export function WireEdge({
  id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
  markerEnd, style, label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius, interactionWidth, data,
}: EdgeProps) {
  const link = (data as { link?: { from: string; to: string; kind: EntryLinkKind; selected?: boolean } } | undefined)?.link;
  const ofAi = !!(data as { ai?: boolean } | undefined)?.ai;
  // Only an AI's lines read the board for tiles in their way: there are a handful of them at most.
  const nodeLookup = useStore((st) => (ofAi ? st.nodeLookup : null));
  const from = useInternalNode(source);
  const to = useInternalNode(target);
  let sx = sourceX;
  let tx = targetX;
  let sp = sourcePosition;
  let tp = targetPosition;
  const fromBox = from?.internals.positionAbsolute;
  const toBox = to?.internals.positionAbsolute;
  const fromWidth = from?.measured?.width;
  const toWidth = to?.measured?.width;
  // Centres, not edges: tiles on the board abut and overlap by a border, so
  // "ends before it begins" is never quite true of two neighbours.
  const backwards = fromBox && toBox && fromWidth && toWidth && toBox.x + toWidth / 2 < fromBox.x + fromWidth / 2;
  if (backwards && sourcePosition === Position.Right && targetPosition === Position.Left) {
    sx = fromBox.x;
    sp = Position.Left;
    tx = toBox.x + toWidth;
    tp = Position.Right;
  }
  // Two abutting tiles leave no gap for a curve; a straight dash across
  // the seam, with the label just off it, says the same thing.
  let [path, labelX, labelY] = getBezierPath({ sourceX: sx, sourceY, sourcePosition: sp, targetX: tx, targetY, targetPosition: tp, curvature: Math.abs(tx - sx) < 40 ? 0 : 0.25 });
  if (ofAi && nodeLookup && source !== target) {
    // Left to right whichever way the line points: the arrowhead follows the path's own direction.
    const forward = sx <= tx;
    const under = pathUnder(nodeLookup.values(), {
      left: forward ? sx : tx, leftY: forward ? sourceY : targetY, right: forward ? tx : sx, rightY: forward ? targetY : sourceY,
      skip: new Set([source, target, from?.parentId ?? "", to?.parentId ?? ""]),
    });
    if (under) path = forward ? under : reversePath(under);
  }
  // Two rows of the same list (a drawn link between two entries): an arc out
  // of the list's right side and back in, rather than a wire looping round
  // to the left edge across every row in between.
  if (source === target) {
    const bulge = 36 + Math.min(Math.abs(targetY - sourceY) * 0.2, 80);
    path = `M ${sourceX} ${sourceY} C ${sourceX + bulge} ${sourceY}, ${sourceX + bulge} ${targetY}, ${sourceX} ${targetY}`;
    labelX = sourceX + bulge * 0.75;
    labelY = (sourceY + targetY) / 2;
  }
  const edge = (
    <BaseEdge
      id={id}
      path={path}
      labelX={labelX}
      labelY={labelY}
      label={label}
      labelStyle={labelStyle}
      labelBgStyle={labelBgStyle}
      labelBgPadding={labelBgPadding}
      labelBgBorderRadius={labelBgBorderRadius}
      markerEnd={markerEnd}
      style={style}
      interactionWidth={interactionWidth}
    />
  );
  if (!link?.selected) return edge;
  // A selected link carries its bar where its label was.
  return (
    <>
      {edge}
      <EdgeLabelRenderer>
        <div className="absolute" style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, pointerEvents: "all", zIndex: 3000 }}>
          <LinkBar from={link.from} to={link.to} kind={link.kind} />
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
