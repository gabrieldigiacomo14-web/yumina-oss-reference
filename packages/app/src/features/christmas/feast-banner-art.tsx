/**
 * The Feast Table tab's banner picture: a painted dining room in candlelight
 * (Atelier, same soft 2D style as the treats): the end of a long table with a
 * red cloth and every treat of the event, a wreath, a snowy window and a
 * garland of lights. Its plain left wall fades into the banner behind the
 * title. One of the table's Mushies (the official image in a happy pose)
 * raises a cup at the end of the table.
 */
export function FeastBannerScene({ className }: { className?: string }) {
  return (
    <div className={className} aria-hidden>
      <img src="/christmas/feast-banner.webp" alt="" className="christmas-banner__art" decoding="async" draggable={false} />
      <img src="/christmas/mushies/toast.webp" alt="" className="feast-banner__mushie" decoding="async" draggable={false} />
    </div>
  );
}
