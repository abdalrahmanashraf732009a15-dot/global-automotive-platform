/**
 * What was actually said to which company, and when the next word is due.
 *
 * The tracker starts empty and stays empty until a message is really sent. Nothing
 * here fills a gap with a plausible date: `EMPTY_TRACKER` has no touches, and
 * `recordTouch` refuses a date in the future, a company that is not in the registry,
 * a touch with no addressee, and the same touch twice. A tracker that shows a
 * conversation nobody had is worse than an empty one — it would put "we contacted
 * BMW in March" in front of BMW.
 *
 * Everything is a pure function over a value: no file is read, no clock is consulted,
 * and the caller passes `today` so a test can stand at a fixed date. Persistence is
 * one `JSON.stringify` away when a store exists; `parseTracker` already refuses a
 * stored file that does not hold up.
 *
 * Dates are `YYYY-MM-DD` strings. They compare correctly as strings and they carry no
 * timezone, which is right for "the day the email went" — the same day in Cairo and in
 * Munich is not the same instant, and a timestamp would pretend it was.
 */

import { COMPANIES, type Company } from './company-registry.js';

export const OUTREACH_CHANNELS = ['email', 'phone', 'contact-form', 'in-person', 'postal'] as const;

export type OutreachChannel = (typeof OUTREACH_CHANNELS)[number];

/** Which way the touch went. A reply is a touch too: it is the one that matters. */
export const OUTREACH_DIRECTIONS = ['outbound', 'inbound'] as const;

export type OutreachDirection = (typeof OUTREACH_DIRECTIONS)[number];

export type OutreachTouch = {
  company_id: string;
  channel: OutreachChannel;
  /** The day it was sent, `YYYY-MM-DD`. Never a planned day. */
  sent_on: string;
  /** Where it went: an address, a number, or the office it was addressed to. */
  contact: string;
  /**
   * `outbound` for a message we sent, `inbound` for one that came back. Absent in a
   * tracker written before 2026-12-15 means `outbound`, which is what every touch in
   * it was; `recordTouch` fills it in so the value it returns always carries one.
   */
  direction?: OutreachDirection;
  subject?: string;
  notes?: string;
};

export type FollowUp = {
  company_id: string;
  /** The day the next word is due, `YYYY-MM-DD`. */
  due_on: string;
  reason: string;
};

export type OutreachTracker = {
  touches: OutreachTouch[];
  follow_ups: FollowUp[];
};

/** The state before anything has happened. Not a placeholder: this is the truth today. */
export const EMPTY_TRACKER: OutreachTracker = { touches: [], follow_ups: [] };

export type OutreachState = 'not_contacted' | 'contacted' | 'follow_up_due' | 'follow_up_overdue';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day in `YYYY-MM-DD`, so `2026-02-30` is refused rather than rolled over. */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function companyExists(companyId: string, known: readonly Company[]): boolean {
  return known.some((company) => company.id === companyId);
}

/**
 * One touch, appended. Throws with the reason instead of writing a row it cannot
 * stand behind; a silently dropped touch would hide a contact that did happen, and a
 * silently accepted one would invent a contact that did not.
 */
export function recordTouch(
  tracker: OutreachTracker,
  touch: OutreachTouch,
  today: string,
  known: readonly Company[] = COMPANIES,
): OutreachTracker {
  if (!isIsoDate(today)) throw new Error(`today is not a calendar day: ${today}`);
  if (!companyExists(touch.company_id, known)) {
    throw new Error(`no company in the registry with id ${touch.company_id}`);
  }
  if (!OUTREACH_CHANNELS.includes(touch.channel)) {
    throw new Error(`unknown channel ${String(touch.channel)}`);
  }
  if (touch.direction !== undefined && !OUTREACH_DIRECTIONS.includes(touch.direction)) {
    throw new Error(`unknown direction ${String(touch.direction)}`);
  }
  if (!isIsoDate(touch.sent_on)) throw new Error(`sent_on is not a calendar day: ${touch.sent_on}`);
  if (touch.sent_on > today) {
    throw new Error(
      `sent_on ${touch.sent_on} is after today ${today}: a planned touch is not a touch`,
    );
  }
  if (touch.contact.trim().length === 0) {
    throw new Error(`touch for ${touch.company_id} has no addressee`);
  }
  const duplicate = tracker.touches.some(
    (existing) =>
      existing.company_id === touch.company_id &&
      existing.channel === touch.channel &&
      existing.sent_on === touch.sent_on &&
      existing.contact === touch.contact,
  );
  if (duplicate) {
    throw new Error(
      `the same ${touch.channel} to ${touch.contact} on ${touch.sent_on} is already recorded`,
    );
  }
  return {
    ...tracker,
    touches: [...tracker.touches, { ...touch, direction: touch.direction ?? 'outbound' }],
  };
}

/**
 * The next word due for one company. One open follow-up per company: a second call
 * replaces the first, because a company that has been given a new date has one date,
 * and two would leave a reader guessing which is live.
 */
export function scheduleFollowUp(
  tracker: OutreachTracker,
  followUp: FollowUp,
  today: string,
  known: readonly Company[] = COMPANIES,
): OutreachTracker {
  if (!isIsoDate(today)) throw new Error(`today is not a calendar day: ${today}`);
  if (!companyExists(followUp.company_id, known)) {
    throw new Error(`no company in the registry with id ${followUp.company_id}`);
  }
  if (!isIsoDate(followUp.due_on))
    throw new Error(`due_on is not a calendar day: ${followUp.due_on}`);
  if (followUp.due_on < today) {
    throw new Error(
      `due_on ${followUp.due_on} is before today ${today}: a follow-up is set for a day still to come`,
    );
  }
  if (followUp.reason.trim().length === 0) {
    throw new Error(`follow-up for ${followUp.company_id} has no reason`);
  }
  const others = tracker.follow_ups.filter(
    (existing) => existing.company_id !== followUp.company_id,
  );
  return { ...tracker, follow_ups: [...others, followUp] };
}

/** The most recent touch for one company, or `undefined` if there is none. */
export function lastTouch(tracker: OutreachTracker, companyId: string): OutreachTouch | undefined {
  let latest: OutreachTouch | undefined;
  for (const touch of tracker.touches) {
    if (touch.company_id !== companyId) continue;
    if (!latest || touch.sent_on >= latest.sent_on) latest = touch;
  }
  return latest;
}

/**
 * Every touch with one company, oldest first, with the direction each one went.
 * The order a person reads a conversation in; `lastTouch` answers the other question.
 */
export function touchHistory(tracker: OutreachTracker, companyId: string): OutreachTouch[] {
  return tracker.touches
    .filter((touch) => touch.company_id === companyId)
    .map((touch) => ({ ...touch, direction: touch.direction ?? 'outbound' }))
    .sort((a, b) => a.sent_on.localeCompare(b.sent_on));
}

/** The open follow-up for one company, or `undefined`. */
export function nextFollowUp(tracker: OutreachTracker, companyId: string): FollowUp | undefined {
  return tracker.follow_ups.find((followUp) => followUp.company_id === companyId);
}

/** Every follow-up due on or before `today`, soonest first. */
export function dueFollowUps(tracker: OutreachTracker, today: string): FollowUp[] {
  return tracker.follow_ups
    .filter((followUp) => followUp.due_on <= today)
    .sort((a, b) => a.due_on.localeCompare(b.due_on));
}

/** Where one company stands today, from the record alone. */
export function outreachState(
  tracker: OutreachTracker,
  companyId: string,
  today: string,
): OutreachState {
  const touch = lastTouch(tracker, companyId);
  if (!touch) return 'not_contacted';
  const followUp = nextFollowUp(tracker, companyId);
  if (followUp && followUp.due_on < today) return 'follow_up_overdue';
  if (followUp && followUp.due_on === today) return 'follow_up_due';
  return 'contacted';
}

/**
 * How the whole registry stands: one count per state, every company counted once.
 * `follow_up_due` is today, the last day it can still go out on time; anything dated
 * earlier is `follow_up_overdue` and is what the report's outreach plan is for.
 */
export function summarise(
  tracker: OutreachTracker,
  today: string,
  known: readonly Company[] = COMPANIES,
): Record<OutreachState, number> {
  const counts: Record<OutreachState, number> = {
    not_contacted: 0,
    contacted: 0,
    follow_up_due: 0,
    follow_up_overdue: 0,
  };
  for (const company of known) counts[outreachState(tracker, company.id, today)] += 1;
  return counts;
}

/** Everything wrong with a tracker, as sentences. Empty means it holds up. */
export function validateTracker(
  tracker: OutreachTracker,
  today: string,
  known: readonly Company[] = COMPANIES,
): string[] {
  const problems: string[] = [];
  if (!isIsoDate(today)) return [`today is not a calendar day: ${today}`];
  const seen = new Set<string>();
  for (const touch of tracker.touches) {
    if (!companyExists(touch.company_id, known))
      problems.push(`unknown company ${touch.company_id}`);
    if (!OUTREACH_CHANNELS.includes(touch.channel)) {
      problems.push(`unknown channel ${String(touch.channel)}`);
    }
    if (touch.direction !== undefined && !OUTREACH_DIRECTIONS.includes(touch.direction)) {
      problems.push(`unknown direction ${String(touch.direction)}`);
    }
    if (!isIsoDate(touch.sent_on)) problems.push(`bad sent_on ${touch.sent_on}`);
    else if (touch.sent_on > today) problems.push(`sent_on ${touch.sent_on} is in the future`);
    if (touch.contact.trim().length === 0)
      problems.push(`touch for ${touch.company_id} has no addressee`);
    const key = `${touch.company_id}|${touch.channel}|${touch.sent_on}|${touch.contact}`;
    if (seen.has(key)) problems.push(`duplicate touch ${key}`);
    seen.add(key);
  }
  const followed = new Set<string>();
  for (const followUp of tracker.follow_ups) {
    if (!companyExists(followUp.company_id, known))
      problems.push(`unknown company ${followUp.company_id}`);
    if (!isIsoDate(followUp.due_on)) problems.push(`bad due_on ${followUp.due_on}`);
    if (followUp.reason.trim().length === 0)
      problems.push(`follow-up for ${followUp.company_id} has no reason`);
    if (followed.has(followUp.company_id))
      problems.push(`two open follow-ups for ${followUp.company_id}`);
    followed.add(followUp.company_id);
  }
  return problems;
}

/**
 * A stored tracker, read back strictly. A file that does not hold up is refused whole:
 * keeping the rows that parse would leave a record nobody can trust the shape of.
 */
export function parseTracker(value: unknown, today: string): OutreachTracker {
  if (typeof value !== 'object' || value === null) throw new Error('a tracker must be an object');
  const candidate = value as Partial<OutreachTracker>;
  if (!Array.isArray(candidate.touches) || !Array.isArray(candidate.follow_ups)) {
    throw new Error('a tracker needs a touches array and a follow_ups array');
  }
  const tracker: OutreachTracker = {
    touches: candidate.touches as OutreachTouch[],
    follow_ups: candidate.follow_ups as FollowUp[],
  };
  const problems = validateTracker(tracker, today);
  if (problems.length > 0)
    throw new Error(`the stored tracker does not hold up: ${problems.join('; ')}`);
  return tracker;
}
