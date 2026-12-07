// The printed form of a Core Web Vital, proven against the two numbers that used to mislead.
import assert from 'node:assert/strict';
import test from 'node:test';
import { formatMetric, metricPasses, metricUnit } from './lighthouse-format.mjs';

test('a layout shift of 0.026 is not printed as 0.0', () => {
  assert.equal(formatMetric('cumulative-layout-shift', 0.026), '0.026');
  assert.notEqual(formatMetric('cumulative-layout-shift', 0.026), '0.0');
});

test('a layout shift of 0.06 is not printed as the 0.1 limit', () => {
  assert.equal(formatMetric('cumulative-layout-shift', 0.06), '0.060');
  assert.notEqual(formatMetric('cumulative-layout-shift', 0.06), '0.1');
  assert.notEqual(formatMetric('cumulative-layout-shift', 0.06), String(0.1));
  // and it is under the limit, which the printed line no longer contradicts
  assert.equal(metricPasses(0.06, 0.1), true);
});

test('the limit keeps its own spelling, so the two cannot look equal by accident', () => {
  const limit = 0.1;
  for (const value of [0.026, 0.06, 0.099]) {
    assert.notEqual(formatMetric('cumulative-layout-shift', value), String(limit));
  }
});

test('milliseconds keep one decimal and their unit', () => {
  assert.equal(formatMetric('largest-contentful-paint', 760.34), '760.3');
  assert.equal(formatMetric('total-blocking-time', 49.96), '50.0');
  assert.equal(metricUnit('largest-contentful-paint'), ' ms');
  assert.equal(metricUnit('cumulative-layout-shift'), '');
});

test('no value prints as nothing, and never passes', () => {
  assert.equal(formatMetric('cumulative-layout-shift', null), null);
  assert.equal(formatMetric('cumulative-layout-shift', undefined), null);
  assert.equal(metricPasses(null, 0.1), false);
});

test('the comparison itself is untouched: at or under the limit passes', () => {
  assert.equal(metricPasses(0.1, 0.1), true);
  assert.equal(metricPasses(0.11, 0.1), false);
  assert.equal(metricPasses(760.3, 2500), true);
  assert.equal(metricPasses(2500.1, 2500), false);
});
