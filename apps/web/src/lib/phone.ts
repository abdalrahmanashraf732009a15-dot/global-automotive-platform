/**
 * WhatsApp deep links need the international number. Dealers write the
 * Egyptian local form (010…) in the sell form, and wa.me/010… reaches
 * nobody, so the local form is normalised at link build time; an already
 * international number passes through untouched.
 */
export function whatsappNumber(raw: string): string {
  const digits = String(raw ?? '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) return digits.slice(2);
  if (/^01[0-9]{9}$/.test(digits)) return `20${digits.slice(1)}`;
  if (/^1[0-9]{9}$/.test(digits)) return `20${digits}`;
  return digits;
}
