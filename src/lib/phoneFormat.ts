/**
 * Normalizes Malaysian (+60) and Singapore (+65) mobile numbers for display, tel:, wa.me, and vCard.
 * Handles missing country prefixes such as:
 *   - "102013878"    -> "60102013878"   ("+60102013878")
 *   - "11114542276"  -> "6011114542276" ("+6011114542276")
 *   - "0162912901"   -> "60162912901"   ("+60162912901")
 *   - "91234567"     -> "6591234567"    ("+6591234567")
 */
export function normalizeDialDigits(
  rawPhone: string,
  normalizedPhone?: string,
  campus: 'jb' | 'sg' = 'jb'
): string {
  const pick = (normalizedPhone || '').trim() || (rawPhone || '').trim();
  if (!pick) return '';

  const hasPlus = pick.startsWith('+');
  let digits = pick.replace(/\D/g, '');
  if (digits.length < 7) return '';

  if (digits.startsWith('00') && digits.length > 9) {
    digits = digits.slice(2);
  }

  // Already carries valid MY (+60) or SG (+65) prefix
  if (digits.startsWith('65') && digits.length === 10) return digits;
  if (digits.startsWith('60') && digits.length >= 10 && digits.length <= 13) return digits;
  if (hasPlus) return digits;

  // 8-digit Singapore number missing +65 (starts with 6, 8, or 9)
  if (digits.length === 8 && (digits.startsWith('6') || digits.startsWith('8') || digits.startsWith('9'))) {
    return `65${digits}`;
  }

  // Leading 0 (local Malaysian 01x..., or SG 0x...)
  if (digits.startsWith('0')) {
    if (campus === 'sg' && digits.length === 9) {
      return `65${digits.slice(1)}`;
    }
    return `60${digits.slice(1)}`;
  }

  // Malaysian mobile missing leading 0 / +60 (e.g. 102013878, 11114542276, 162912901)
  if (digits.startsWith('1') && digits.length >= 9 && digits.length <= 11) {
    return `60${digits}`;
  }

  // Fallback by campus
  if (campus === 'sg' && digits.length === 8) return `65${digits}`;
  if (campus === 'jb' && digits.length >= 9 && digits.length <= 10) return `60${digits}`;
  return digits;
}

export function formatPhoneWithPrefix(
  rawPhone: string,
  normalizedPhone?: string,
  campus: 'jb' | 'sg' = 'jb'
): string {
  const digits = normalizeDialDigits(rawPhone, normalizedPhone, campus);
  if (digits) return `+${digits}`;
  return (rawPhone || normalizedPhone || '').trim();
}
