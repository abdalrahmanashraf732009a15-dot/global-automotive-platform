/**
 * Which half-hour the platform can show a company, and what makes a slot impossible.
 *
 * A demo is the project's own time, so the slots are the project's own: three times
 * a working day, in Africa/Cairo, on the days the project works. Nothing here books
 * anything, and nothing sends an invitation - `scheduleDemo` returns the slot a
 * message could propose, and `planDemo` is what an operator calls when a company
 * says yes.
 *
 * What it refuses is the part that matters. A slot in the past, a Friday or a
 * Saturday (the project's weekend), a time that is not one of the three, the same
 * company twice in one slot, and two demos at once: the walkthrough is run by one
 * person, so two companies in the same slot is a double booking, not a busy day.
 *
 * Known limit, recorded rather than papered over: the times are Cairo wall clock.
 * A company in Munich reads 10:00 and means 09:00 its own time, so the invitation
 * has to say the timezone and the person sending it has to think about the hour.
 * Converting per company needs each company's own timezone on record, which the
 * registry does not carry today.
 */

export const DEMO_SLOTS = ['10:00', '11:30', '14:00'] as const;

export type DemoTime = (typeof DEMO_SLOTS)[number];

export const DEMO_TIMEZONE = 'Africa/Cairo';

/** How far ahead the search for a free slot looks, in days. */
export const DEMO_HORIZON_DAYS = 60;

/** Friday (5) and Saturday (6): the project's weekend, not the company's. */
export const DEMO_WEEKEND = [5, 6] as const;

export interface DemoSlot {
  company_id: string;
  /** `YYYY-MM-DD` */
  date: string;
  time: DemoTime;
  timezone: string;
}

export interface DemoRequest {
  company_id: string;
  /** The earliest day that suits the company, `YYYY-MM-DD`. */
  earliest: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day in `YYYY-MM-DD`, so `2026-02-30` is refused rather than rolled over. */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** A day the project runs demos on: a real day that is not Friday or Saturday. */
export function isDemoDay(date: string): boolean {
  if (!isIsoDate(date)) return false;
  return !(DEMO_WEEKEND as readonly number[]).includes(weekday(date));
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Everything wrong with one slot, as sentences. Empty means it holds up. */
export function validateSlot(slot: DemoSlot, today: string): string[] {
  const problems: string[] = [];
  if (!isIsoDate(today)) return [`today is not a calendar day: ${today}`];
  if (slot.company_id.trim().length === 0) problems.push('the slot names no company');
  if (!isIsoDate(slot.date)) problems.push(`the date is not a calendar day: ${slot.date}`);
  else {
    if (slot.date < today) problems.push(`${slot.date} is in the past (today is ${today})`);
    if (!isDemoDay(slot.date)) problems.push(`${slot.date} is a Friday or a Saturday`);
  }
  if (!(DEMO_SLOTS as readonly string[]).includes(slot.time)) {
    problems.push(`${String(slot.time)} is not one of ${DEMO_SLOTS.join(', ')}`);
  }
  if (slot.timezone !== DEMO_TIMEZONE) {
    problems.push(`${slot.timezone} is not the project's calendar (${DEMO_TIMEZONE})`);
  }
  return problems;
}

/** The slots already taken, as `date time` keys, so a lookup is one comparison. */
function taken(slots: readonly DemoSlot[]): Set<string> {
  return new Set(slots.map((slot) => `${slot.date} ${slot.time}`));
}

/**
 * The first free slot on or after `request.earliest`.
 *
 * One demo at a time: a slot another company already holds is skipped, not shared.
 * Returns the slot rather than writing it - the caller records it, and the caller is
 * the one who sends the invitation.
 */
export function scheduleDemo(
  existing: readonly DemoSlot[],
  request: DemoRequest,
  today: string,
): DemoSlot {
  if (!isIsoDate(today)) throw new Error(`today is not a calendar day: ${today}`);
  if (!isIsoDate(request.earliest)) {
    throw new Error(`the earliest day is not a calendar day: ${request.earliest}`);
  }
  if (request.company_id.trim().length === 0) throw new Error('the request names no company');
  if (request.earliest < today) {
    throw new Error(`${request.earliest} is in the past (today is ${today})`);
  }
  const busy = taken(existing);
  for (let offset = 0; offset <= DEMO_HORIZON_DAYS; offset += 1) {
    const date = addDays(request.earliest, offset);
    if (!isDemoDay(date)) continue;
    for (const time of DEMO_SLOTS) {
      if (!busy.has(`${date} ${time}`)) {
        return { company_id: request.company_id, date, time, timezone: DEMO_TIMEZONE };
      }
    }
  }
  throw new Error(
    `no free slot between ${request.earliest} and ${addDays(request.earliest, DEMO_HORIZON_DAYS)}`,
  );
}

/**
 * The slot a company was given, once someone said yes: the same rules, plus the
 * refusal of a company that already has a demo on the books. One company, one
 * pending demo - a second one is a date the company has to choose between.
 */
export function planDemo(
  existing: readonly DemoSlot[],
  request: DemoRequest,
  today: string,
): DemoSlot {
  const already = existing.find((slot) => slot.company_id === request.company_id);
  if (already) {
    throw new Error(`${request.company_id} already has a demo on ${already.date} ${already.time}`);
  }
  const slot = scheduleDemo(existing, request, today);
  const problems = validateSlot(slot, today);
  if (problems.length > 0) throw new Error(`the slot does not hold up: ${problems.join('; ')}`);
  return slot;
}

/** Every demo on the books, soonest first. The order an operator works in. */
export function bookedDemos(existing: readonly DemoSlot[]): DemoSlot[] {
  return [...existing].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}
