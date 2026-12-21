/**
 * Tells the server the browser's time zone (a yumina_tz cookie it reads on /api/users/me), so
 * scheduled email lands at a sensible local hour. No personal data: an IANA zone name like Asia/Tokyo.
 */
export function rememberTimeZone() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone || zone.length > 64 || document.cookie.includes(`yumina_tz=${encodeURIComponent(zone)}`)) return;
    document.cookie = `yumina_tz=${encodeURIComponent(zone)}; path=/; max-age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  } catch {
    // An old browser without Intl time zones: the server falls back to the reader's language.
  }
}
