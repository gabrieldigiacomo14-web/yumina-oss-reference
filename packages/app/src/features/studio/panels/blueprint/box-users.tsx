/**
 * The AIs that use a box, as pills on its head: each AI in its own colour, so a lorebook, a set of
 * variables or a memory says who it is for without a line drawn to it (owner, 12/14).
 *
 * A click picks that AI, the same pick as a click on its block. How the AI uses the box is said in
 * words beside its pill when it is the only one, or the one picked; with several, the pills alone.
 */
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { BoxUser } from "./ai-touch";

/** Past this many the rest fold into "+ N": a head is one line. */
const SHOWN = 4;

export interface BoxUsersData {
  users: BoxUser[];
  /** The AI picked or pointed at, by its key. */
  pickedKey?: string | null;
  onPick?: (user: BoxUser) => void;
  onHover?: (user: BoxUser | null) => void;
}

export function BoxUsers({ data }: { data: BoxUsersData }) {
  const { t } = useTranslation("editor");
  const { users, pickedKey } = data;
  if (users.length === 0) return null;
  const picked = users.find((u) => u.key === pickedKey);
  // The picked AI is never one of the folded ones.
  const shown = users.length <= SHOWN ? users : [...(picked && users.indexOf(picked) >= SHOWN - 1 ? [picked] : []), ...users].filter((u, i, all) => all.indexOf(u) === i).slice(0, SHOWN - 1);
  const rest = users.length - shown.length;
  const said = picked ?? (users.length === 1 ? users[0] : undefined);
  const how = (user: BoxUser) => {
    if (user.knows && user.changes) return String(t("blueprint.aiTouch.both"));
    if (user.changes) return String(t("blueprint.aiTouch.changes"));
    return user.amount ? `${t("blueprint.aiTouch.knows")} ${user.amount}` : String(t("blueprint.aiTouch.knows"));
  };
  return (
    <span data-box-users="" className="nodrag flex min-w-0 shrink items-center gap-1">
      {shown.map((user) => {
        const on = user.key === pickedKey;
        return (
          <button
            key={user.key}
            type="button"
            data-box-user={user.key}
            data-box-user-picked={on ? "" : undefined}
            title={`${user.name} · ${how(user)}`}
            onClick={(e) => { e.stopPropagation(); data.onPick?.(user); }}
            onMouseEnter={data.onHover ? () => data.onHover!(user) : undefined}
            onMouseLeave={data.onHover ? () => data.onHover!(null) : undefined}
            className={cn(
              "nodrag nokey min-w-0 max-w-[112px] shrink truncate rounded-full border px-2 text-[10.5px] font-semibold leading-[18px] transition-opacity",
              pickedKey && !on && "opacity-45 hover:opacity-100",
            )}
            style={{ color: user.colour, borderColor: `${user.colour}${on ? "cc" : "66"}`, backgroundColor: `${user.colour}${on ? "33" : "1c"}` }}
          >
            {user.name}
          </button>
        );
      })}
      {rest > 0 && <span className="shrink-0 text-[10.5px] font-semibold text-muted-foreground">+ {rest}</span>}
      {said && <span data-box-user-how="" className="min-w-0 shrink-[2] truncate text-[10.5px] text-muted-foreground">{how(said)}</span>}
    </span>
  );
}
