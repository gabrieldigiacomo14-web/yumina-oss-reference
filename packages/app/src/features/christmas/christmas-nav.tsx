import { useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Gift } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SidebarNavItem } from "@/components/layout/sidebar-nav-item";
import { useEdition } from "@/edition/edition";
import { useChristmasStore } from "./christmas-store";

/** After the week, reached shared-fire goals can still be collected this long (server: GLOW_GRACE_MS). */
const GRACE_MS = 3 * 86_400_000;

/**
 * Christmas 2026: the left-menu link to the event page while the event runs, and for
 * three more days after it (to The Golden Hearth, where fire goals can still be collected).
 * Hosted only.
 */
export function ChristmasNavItem() {
  const active = useChristmasStore((s) => !!s.state?.active);
  const endsAt = useChristmasStore((s) => s.state?.endsAt);
  // A fresh item (and a fresh look at the clock) whenever the event starts or ends.
  return <NavItem key={`${active}-${endsAt ?? ""}`} active={active} endsAt={endsAt} />;
}

function NavItem({ active, endsAt }: { active: boolean; endsAt: string | undefined }) {
  const { t } = useTranslation("common");
  const location = useLocation();
  const navigate = useNavigate();
  const { features } = useEdition();
  const [now] = useState(() => Date.now());
  const ended = !!endsAt && now >= Date.parse(endsAt);
  const grace = ended && now < Date.parse(endsAt!) + GRACE_MS;
  if (!features.billing || !(active || grace)) return null;
  const common = { label: t("christmas.nav"), icon: Gift, isActive: location.pathname.startsWith("/app/christmas"), className: "christmas-nav-item" };
  return grace
    ? <SidebarNavItem {...common} onClick={() => void navigate({ to: "/app/christmas", search: { tab: "hearth" } })} />
    : <SidebarNavItem {...common} to="/app/christmas" />;
}
