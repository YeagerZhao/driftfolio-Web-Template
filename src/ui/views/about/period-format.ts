/** Preserve the CMS date's written year/month without a timezone conversion. */
export function ymd(iso: string | null): string | null {
  if (!iso) return null;
  const match = iso.match(/^(\d{4})-(\d{2})/);
  return match ? `${match[1]}.${match[2]}` : iso;
}
