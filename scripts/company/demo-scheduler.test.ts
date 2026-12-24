import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEMO_HORIZON_DAYS,
  DEMO_SLOTS,
  DEMO_TIMEZONE,
  bookedDemos,
  isDemoDay,
  planDemo,
  scheduleDemo,
  validateSlot,
} from './demo-scheduler.js';
import type { DemoSlot } from './demo-scheduler.js';

/** A Wednesday. 2026-12-16 is the day after the WP17 work started. */
const TODAY = '2026-12-16';

function slot(company_id: string, date: string, time: DemoSlot['time']): DemoSlot {
  return { company_id, date, time, timezone: DEMO_TIMEZONE };
}

test('Friday and Saturday are not demo days; Sunday to Thursday are', () => {
  assert.equal(isDemoDay('2026-12-18'), false); // Friday
  assert.equal(isDemoDay('2026-12-19'), false); // Saturday
  assert.equal(isDemoDay('2026-12-17'), true); // Thursday
  assert.equal(isDemoDay('2026-12-20'), true); // Sunday
  assert.equal(isDemoDay('2026-02-30'), false); // not a day at all
});

test('the first free slot is the first time on the earliest working day', () => {
  const booked = scheduleDemo([], { company_id: 'bmw', earliest: '2026-12-17' }, TODAY);
  assert.deepEqual(booked, slot('bmw', '2026-12-17', '10:00'));
});

test('a weekend request moves to the next working day, not to an error', () => {
  const booked = scheduleDemo([], { company_id: 'audi', earliest: '2026-12-18' }, TODAY);
  assert.equal(booked.date, '2026-12-20');
});

test('a taken slot is skipped: the walkthrough is run by one person', () => {
  const existing = [slot('bmw', '2026-12-17', '10:00'), slot('audi', '2026-12-17', '11:30')];
  const booked = scheduleDemo(existing, { company_id: 'kia', earliest: '2026-12-17' }, TODAY);
  assert.deepEqual(booked, slot('kia', '2026-12-17', '14:00'));
});

test('a full day rolls to the next one, and the slots stay the three', () => {
  const existing = DEMO_SLOTS.map((time) => slot('bmw', '2026-12-17', time));
  const booked = scheduleDemo(existing, { company_id: 'kia', earliest: '2026-12-17' }, TODAY);
  assert.equal(booked.date, '2026-12-20');
  assert.equal(booked.time, '10:00');
});

test('a date in the past is refused, not silently moved', () => {
  assert.throws(
    () => scheduleDemo([], { company_id: 'bmw', earliest: '2026-12-15' }, TODAY),
    /is in the past/,
  );
});

test('a company that already has a demo is refused a second one', () => {
  const existing = [slot('bmw', '2026-12-17', '10:00')];
  assert.throws(
    () => planDemo(existing, { company_id: 'bmw', earliest: '2026-12-20' }, TODAY),
    /already has a demo/,
  );
  assert.deepEqual(
    planDemo(existing, { company_id: 'audi', earliest: '2026-12-17' }, TODAY),
    slot('audi', '2026-12-17', '11:30'),
  );
});

test('a slot that breaks a rule is reported with the rule it breaks', () => {
  assert.deepEqual(validateSlot(slot('bmw', '2026-12-17', '10:00'), TODAY), []);
  assert.match(
    validateSlot(slot('bmw', '2026-12-18', '10:00'), TODAY).join(' '),
    /Friday or a Saturday/,
  );
  assert.match(validateSlot(slot('bmw', '2026-12-15', '10:00'), TODAY).join(' '), /in the past/);
  assert.match(
    validateSlot(
      { company_id: 'bmw', date: '2026-12-17', time: '09:15' as never, timezone: DEMO_TIMEZONE },
      TODAY,
    ).join(' '),
    /is not one of/,
  );
  assert.match(
    validateSlot(
      { company_id: 'bmw', date: '2026-12-17', time: '10:00', timezone: 'Europe/Berlin' },
      TODAY,
    ).join(' '),
    /not the project's calendar/,
  );
  assert.match(
    validateSlot({ ...slot('bmw', '2026-12-17', '10:00'), company_id: ' ' }, TODAY).join(' '),
    /names no company/,
  );
});

test('the search gives up after its horizon instead of returning a date a year out', () => {
  const existing: DemoSlot[] = [];
  for (let day = 0; day <= DEMO_HORIZON_DAYS; day += 1) {
    const d = new Date(`${TODAY}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + day);
    const date = d.toISOString().slice(0, 10);
    for (const time of DEMO_SLOTS) existing.push(slot('taken', date, time));
  }
  assert.throws(
    () => scheduleDemo(existing, { company_id: 'bmw', earliest: TODAY }, TODAY),
    /no free slot/,
  );
});

test('nothing is mutated, and the books read soonest first', () => {
  const existing = [slot('kia', '2026-12-22', '10:00'), slot('bmw', '2026-12-17', '14:00')];
  const copy = JSON.parse(JSON.stringify(existing)) as DemoSlot[];
  scheduleDemo(existing, { company_id: 'audi', earliest: '2026-12-17' }, TODAY);
  assert.deepEqual(existing, copy);
  assert.deepEqual(
    bookedDemos(existing).map((s) => `${s.company_id} ${s.date} ${s.time}`),
    ['bmw 2026-12-17 14:00', 'kia 2026-12-22 10:00'],
  );
});
