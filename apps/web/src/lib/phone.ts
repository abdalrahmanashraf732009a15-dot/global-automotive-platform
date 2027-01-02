/**
 * Contact links for the parts market.
 *
 * A dealer's phone/WhatsApp is free text the dealer typed (the API stores
 * it as written), so the page must not turn whatever arrived into an
 * href: `tel:اتصل بنا`, `tel:0100 123` (a truncated number) and
 * `wa.me/` (no digits at all) are dead links dressed as contact buttons.
 * Only a number of a diallable shape becomes a link; a phone of any
 * other shape is shown as the plain text the dealer wrote, and a
 * WhatsApp value of any other shape is not drawn at all — there is no
 * number to show beside a label that promises a chat.
 *
 * Shapes accepted, after folding Arabic-Indic digits and dropping the
 * separators people write (spaces, dashes, parentheses, dots):
 * - Egyptian mobile, local (`010…`, 11 digits) or bare (`10…`), or
 *   international (`+20 10…` / `0020 10…`);
 * - Egyptian landline, local (`02…`/`03…`, 9–10 digits) or `+20` with
 *   the 9 digits a landline carries;
 * - any other country in international form (`+`/`00` then 8–15
 *   digits, first non-zero), except a `+20` number of a length no
 *   Egyptian line has.
 * Letters anywhere (an extension note, «اتصل بنا») make the whole value
 * not-a-number: digits are never fished out of prose.
 */

/** Arabic-Indic digits folded, separators dropped; anything else stays
    and will fail the shape checks below. */
function compactNumber(raw: string): string {
  return String(raw ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\s().-]/g, '');
}

/** The international digit string a written number means, or null when
    its shape is no diallable number. Egyptian numbers come back as
    `20…` whether written local or international. */
function internationalDigits(raw: string): string | null {
  const compact = compactNumber(raw);
  if (/^01[0125]\d{8}$/.test(compact)) return `20${compact.slice(1)}`;
  if (/^1[0125]\d{8}$/.test(compact)) return `20${compact}`;
  if (/^0[2-9]\d{7,8}$/.test(compact)) return `20${compact.slice(1)}`;
  const international = compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
  if (international.startsWith('+20')) {
    /* +20 and then 9 digits (landline) or 10 (mobile), nothing else. */
    return /^\+20\d{9,10}$/.test(international) ? international.slice(1) : null;
  }
  return /^\+[1-9]\d{7,14}$/.test(international) ? international.slice(1) : null;
}

/** A `tel:` href for a diallable number, in international form so the
    link dials the same from anywhere; null for any other shape. */
export function telHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = internationalDigits(raw);
  return digits ? `tel:+${digits}` : null;
}

/**
 * WhatsApp deep links need the international number. Dealers write the
 * Egyptian local form (010…) in the sell form, and wa.me/010… reaches
 * nobody, so the local form is normalised at link build time; an already
 * international number passes through untouched.
 */
export function whatsappNumber(raw: string): string {
  const digits = String(raw ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) return digits.slice(2);
  if (/^01[0-9]{9}$/.test(digits)) return `20${digits.slice(1)}`;
  if (/^1[0-9]{9}$/.test(digits)) return `20${digits}`;
  return digits;
}

/** A `wa.me` href only for a number WhatsApp can reach: an Egyptian
    mobile (a landline has no WhatsApp) or another country's
    international number. Null hides the WhatsApp line entirely. */
export function whatsappHref(raw: string | null | undefined, text?: string): string | null {
  if (!raw) return null;
  const digits = internationalDigits(raw);
  if (!digits) return null;
  if (digits.startsWith('20') && !/^201[0125]\d{8}$/.test(digits)) return null;
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${digits}${query}`;
}
