import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMPTY_TRACKER,
  dueFollowUps,
  lastTouch,
  nextFollowUp,
  outreachState,
  parseTracker,
  recordTouch,
  touchHistory,
  scheduleFollowUp,
  summarise,
  validateTracker,
} from './outreach-tracker.js';
import type { OutreachTracker } from './outreach-tracker.js';

const TODAY = '2026-12-14';

function oneTouch(): OutreachTracker {
  return recordTouch(
    EMPTY_TRACKER,
    {
      company_id: 'bmw',
      channel: 'email',
      sent_on: '2026-12-10',
      contact: 'press@example.com',
      subject: 'VISION — presenting the platform',
    },
    TODAY,
  );
}

test('the tracker starts empty: no touch and no follow-up is invented', () => {
  assert.deepEqual(EMPTY_TRACKER, { touches: [], follow_ups: [] });
  assert.deepEqual(validateTracker(EMPTY_TRACKER, TODAY), []);
  assert.equal(summarise(EMPTY_TRACKER, TODAY).not_contacted, 10);
  assert.equal(lastTouch(EMPTY_TRACKER, 'bmw'), undefined);
  assert.equal(nextFollowUp(EMPTY_TRACKER, 'bmw'), undefined);
});

test('a touch is appended without touching the value it came from', () => {
  const tracker = oneTouch();
  assert.equal(tracker.touches.length, 1);
  assert.equal(EMPTY_TRACKER.touches.length, 0);
  assert.equal(lastTouch(tracker, 'bmw')?.contact, 'press@example.com');
});

test('a touch dated in the future is refused: a plan is not a contact', () => {
  assert.throws(
    () =>
      recordTouch(
        EMPTY_TRACKER,
        {
          company_id: 'bmw',
          channel: 'email',
          sent_on: '2026-12-20',
          contact: 'press@example.com',
        },
        TODAY,
      ),
    /is after today/,
  );
});

test('a touch for a company outside the registry is refused', () => {
  assert.throws(
    () =>
      recordTouch(
        EMPTY_TRACKER,
        {
          company_id: 'tesla',
          channel: 'email',
          sent_on: '2026-12-10',
          contact: 'press@example.com',
        },
        TODAY,
      ),
    /no company in the registry/,
  );
});

test('a touch with no addressee, an unknown channel or an impossible day is refused', () => {
  assert.throws(
    () =>
      recordTouch(
        EMPTY_TRACKER,
        { company_id: 'bmw', channel: 'email', sent_on: '2026-12-10', contact: '   ' },
        TODAY,
      ),
    /no addressee/,
  );
  assert.throws(
    () =>
      recordTouch(
        EMPTY_TRACKER,
        // @ts-expect-error the channel is not in the list, which is the point
        { company_id: 'bmw', channel: 'carrier-pigeon', sent_on: '2026-12-10', contact: 'x' },
        TODAY,
      ),
    /unknown channel/,
  );
  assert.throws(
    () =>
      recordTouch(
        EMPTY_TRACKER,
        {
          company_id: 'bmw',
          channel: 'email',
          sent_on: '2026-02-30',
          contact: 'press@example.com',
        },
        TODAY,
      ),
    /not a calendar day/,
  );
});

test('the same touch twice is refused, so a count of contacts stays true', () => {
  const tracker = oneTouch();
  assert.throws(
    () =>
      recordTouch(
        tracker,
        {
          company_id: 'bmw',
          channel: 'email',
          sent_on: '2026-12-10',
          contact: 'press@example.com',
        },
        TODAY,
      ),
    /already recorded/,
  );
});

test('a second touch on another day is kept, and the later one is the last', () => {
  const tracker = recordTouch(
    oneTouch(),
    { company_id: 'bmw', channel: 'phone', sent_on: '2026-12-12', contact: '+49 89 000' },
    TODAY,
  );
  assert.equal(tracker.touches.length, 2);
  assert.equal(lastTouch(tracker, 'bmw')?.channel, 'phone');
});

test('a follow-up is due, overdue, or still ahead, and only one stays open per company', () => {
  let tracker = scheduleFollowUp(
    oneTouch(),
    { company_id: 'bmw', due_on: '2026-12-20', reason: 'no reply' },
    TODAY,
  );
  assert.equal(outreachState(tracker, 'bmw', TODAY), 'contacted');
  assert.deepEqual(dueFollowUps(tracker, TODAY), []);

  tracker = scheduleFollowUp(
    tracker,
    { company_id: 'bmw', due_on: '2026-12-14', reason: 'no reply' },
    TODAY,
  );
  assert.equal(tracker.follow_ups.length, 1);
  assert.equal(outreachState(tracker, 'bmw', TODAY), 'follow_up_due');
  assert.deepEqual(dueFollowUps(tracker, TODAY), [
    { company_id: 'bmw', due_on: '2026-12-14', reason: 'no reply' },
  ]);

  assert.equal(outreachState(tracker, 'bmw', '2026-12-15'), 'follow_up_overdue');
});

test('a follow-up in the past, with no reason or for an unknown company is refused', () => {
  assert.throws(
    () =>
      scheduleFollowUp(oneTouch(), { company_id: 'bmw', due_on: '2026-12-01', reason: 'x' }, TODAY),
    /a day still to come/,
  );
  assert.throws(
    () =>
      scheduleFollowUp(
        oneTouch(),
        { company_id: 'bmw', due_on: '2026-12-20', reason: '  ' },
        TODAY,
      ),
    /no reason/,
  );
  assert.throws(
    () =>
      scheduleFollowUp(
        oneTouch(),
        { company_id: 'tesla', due_on: '2026-12-20', reason: 'x' },
        TODAY,
      ),
    /no company in the registry/,
  );
});

test('the summary counts every company once', () => {
  const tracker = scheduleFollowUp(
    oneTouch(),
    { company_id: 'bmw', due_on: '2026-12-14', reason: 'no reply' },
    TODAY,
  );
  const counts = summarise(tracker, TODAY);
  assert.equal(counts.not_contacted, 9);
  assert.equal(counts.follow_up_due, 1);
  assert.equal(
    Object.values(counts).reduce((sum, n) => sum + n, 0),
    10,
  );
});

test('a stored tracker is read back only when it holds up', () => {
  const tracker = oneTouch();
  assert.deepEqual(parseTracker(JSON.parse(JSON.stringify(tracker)), TODAY), tracker);

  assert.throws(() => parseTracker({ touches: [] }, TODAY), /touches array and a follow_ups array/);
  assert.throws(() => parseTracker('nope', TODAY), /must be an object/);
  assert.throws(
    () =>
      parseTracker(
        {
          touches: [
            {
              company_id: 'bmw',
              channel: 'email',
              sent_on: '2026-12-10',
              contact: 'a@example.com',
            },
            {
              company_id: 'bmw',
              channel: 'email',
              sent_on: '2026-12-10',
              contact: 'a@example.com',
            },
          ],
          follow_ups: [],
        },
        TODAY,
      ),
    /duplicate touch/,
  );
  assert.throws(
    () =>
      parseTracker(
        {
          touches: [
            {
              company_id: 'bmw',
              channel: 'email',
              sent_on: '2027-01-01',
              contact: 'a@example.com',
            },
          ],
          follow_ups: [],
        },
        TODAY,
      ),
    /in the future/,
  );
});

test('a touch that goes out is outbound, and a reply is inbound: the reply is a touch too', () => {
  const sent = oneTouch();
  assert.equal(
    sent.touches[0].direction,
    'outbound',
    'a touch with no direction is a message we sent',
  );
  const answered = recordTouch(
    sent,
    {
      company_id: 'bmw',
      channel: 'email',
      direction: 'inbound',
      sent_on: '2026-12-12',
      contact: 'press@example.com',
      subject: 'AW: VISION',
    },
    TODAY,
  );
  assert.equal(answered.touches[1].direction, 'inbound');
  assert.equal(lastTouch(answered, 'bmw')?.sent_on, '2026-12-12');
  assert.throws(
    () =>
      recordTouch(
        answered,
        {
          company_id: 'bmw',
          channel: 'email',
          direction: 'sideways' as never,
          sent_on: '2026-12-12',
          contact: 'press@example.com',
        },
        TODAY,
      ),
    /unknown direction/,
  );
});

test('the history of one company reads oldest first, and leaves the others out', () => {
  let tracker = recordTouch(
    EMPTY_TRACKER,
    { company_id: 'bmw', channel: 'email', sent_on: '2026-12-09', contact: 'press@example.com' },
    TODAY,
  );
  tracker = recordTouch(
    tracker,
    { company_id: 'audi', channel: 'phone', sent_on: '2026-12-10', contact: '+4984123456' },
    TODAY,
  );
  tracker = recordTouch(
    tracker,
    {
      company_id: 'bmw',
      channel: 'email',
      direction: 'inbound',
      sent_on: '2026-12-12',
      contact: 'press@example.com',
    },
    TODAY,
  );
  const history = touchHistory(tracker, 'bmw');
  assert.deepEqual(
    history.map((t) => `${t.sent_on} ${t.direction}`),
    ['2026-12-09 outbound', '2026-12-12 inbound'],
  );
  assert.deepEqual(touchHistory(tracker, 'kia'), []);
});
