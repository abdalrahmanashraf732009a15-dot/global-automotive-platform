import assert from 'node:assert/strict';
import test from 'node:test';
import { describeRun, describeUrl } from './lh-diagnostics.mjs';

const lhr = ({
  lcp = 1440,
  selector = 'main > h1',
  delay = 80,
  bench = 2400,
  subparts = true,
} = {}) => ({
  lighthouseVersion: '13.7.0',
  environment: { benchmarkIndex: bench },
  audits: {
    'largest-contentful-paint': { numericValue: lcp },
    'mainthread-work-breakdown': { numericValue: 1200 },
    'total-blocking-time': { numericValue: 150 },
    'network-requests': { details: { items: [{}, {}, {}] } },
    'lcp-breakdown-insight': {
      details: {
        items: [
          ...(subparts
            ? [
                {
                  type: 'table',
                  items: [
                    { subpart: 'timeToFirstByte', duration: 24.4 },
                    { subpart: 'elementRenderDelay', duration: delay },
                  ],
                },
              ]
            : []),
          // The shape Lighthouse 13 emits: the selector sits on the item, not under `node`.
          { type: 'node', lhId: 'node-1', path: '1,HTML,1,BODY', selector, boundingRect: {} },
        ],
      },
    },
  },
});

test('a reading is described with its element, its subparts and the machine it ran on', () => {
  const d = describeRun(lhr({ delay: 414.6, bench: 3915 }), 3);
  assert.equal(d.run, 3);
  assert.equal(d.lcpMs, 1440);
  assert.equal(d.lcpElement, 'main > h1');
  assert.deepEqual(d.subpartsMs, { timeToFirstByte: 24, elementRenderDelay: 415 });
  assert.equal(d.benchmarkIndex, 3915);
  assert.equal(d.requestCount, 3);
});

test('a missing subpart is left out, not written as zero', () => {
  assert.deepEqual(describeRun(lhr({ subparts: false }), 1).subpartsMs, {});
});

test('a node item that keeps the selector under node is still read', () => {
  const older = {
    audits: {
      'lcp-breakdown-insight': {
        details: { items: [{ type: 'node', node: { selector: 'h1.hero' } }] },
      },
    },
  };
  assert.equal(describeRun(older, 1).lcpElement, 'h1.hero');
});

test('the older element audit is used when the breakdown insight is absent', () => {
  const legacy = {
    audits: {
      'largest-contentful-paint-element': {
        details: { items: [{ items: [{ node: { selector: 'ul.grid > li > a.card > h2' } }] }] },
      },
    },
  };
  assert.equal(describeRun(legacy, 1).lcpElement, 'ul.grid > li > a.card > h2');
});

test('every reading of a URL is kept, in run order, and none is dropped', () => {
  const out = describeUrl('/ar/cars', [lhr({ lcp: 2870 }), lhr({ lcp: 666 }), lhr({ lcp: 657 })]);
  assert.equal(out.url, '/ar/cars');
  assert.deepEqual(
    out.readings.map((r) => r.run),
    [1, 2, 3],
  );
  assert.deepEqual(
    out.readings.map((r) => r.lcpMs),
    [2870, 666, 657],
  );
});
