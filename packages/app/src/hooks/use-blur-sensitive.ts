import { useSession } from "@/lib/auth-client";
import { useUserProfileStore } from "@/stores/user-profile";
import { useUiStore } from "@/stores/ui";
import { coverShouldBlur } from "@/lib/cover-blur";

/**
 * Effective "should sensitive thumbnails be blurred?" preference.
 * Auth users → preferences.blurSensitive (default true).
 * Guests → useUiStore.guestBlurSensitive (default true).
 */
export function useBlurSensitive(): boolean {
  const { data: session } = useSession();
  const profile = useUserProfileStore((s) => s.profile);
  const guestBlur = useUiStore((s) => s.guestBlurSensitive);

  if (session?.user || profile) {
    return profile?.preferences?.blurSensitive !== false;
  }
  return guestBlur;
}

/** For a pack (or card) list: whether this item's cover is drawn blurred for this viewer. */
export function useCoverBlur(): (item: { blurCover?: boolean | null; ageRating?: string | null }) => boolean {
  const blurSensitive = useBlurSensitive();
  // A pack row from a server that predates content modes has no ageRating: Limited.
  return (item) => blurSensitive && coverShouldBlur({ blurCover: item.blurCover, ageRating: item.ageRating ?? "all" });
}
