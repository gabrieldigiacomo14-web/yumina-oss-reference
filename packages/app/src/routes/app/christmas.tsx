import { Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { lazyRouteComponent } from "@/lib/lazy-route-component";
import { RouteFallback } from "@/components/route-fallback";
import { christmasTab, type ChristmasTab } from "@/features/christmas/christmas-tabs";

const ChristmasEventPage = lazyRouteComponent(
  () => import("@/features/christmas/christmas-page"),
  (m) => m.ChristmasEventPage
);

/** Christmas 2026: the event page (the Mushies' village; the wheel, the tree and the cottages open from it). Guests see it too. */
export const Route = createFileRoute("/app/christmas")({
  // ?tab=hearth opens The Golden Hearth; no tab (or an unknown one) is the village.
  validateSearch: (search: Record<string, unknown>): { tab?: Exclude<ChristmasTab, "village"> } => {
    const tab = christmasTab(search.tab);
    return tab === "village" ? {} : { tab };
  },
  component: () => (
    <Suspense fallback={<RouteFallback />}>
      <ChristmasEventPage />
    </Suspense>
  ),
});
