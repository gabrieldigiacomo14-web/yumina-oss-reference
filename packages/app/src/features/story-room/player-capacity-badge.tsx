import { useTranslation } from "react-i18next";
import type { PlayerCapacity } from "@yumina/shared";
import { seatRange } from "./room-logic";

export type { PlayerCapacity } from "@yumina/shared";

export function PlayerCapacityBadge({ seats, className = "" }: { seats?: PlayerCapacity | null; className?: string }) {
  const { t } = useTranslation("common");
  if (!seats) return null;
  return (
    <span className={`pointer-events-none inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full bg-[#C9A25E] px-2 py-0.5 text-[10px] font-semibold leading-4 text-[#121212] ${className}`}>
      {seats === "multiplayer" ? t("storyRoom.online") : t("storyRoom.playerCapacity", { seats: seatRange(seats) })}
    </span>
  );
}
