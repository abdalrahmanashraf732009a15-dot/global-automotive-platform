import { assertPhaseGate } from '../scripts/phase-gate.mjs';

/**
 * Production server startup runs the same phase gate as the build, so a
 * direct `next start` cannot serve a production process that never declared
 * its phase (or declared private on a public origin).
 */
export function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if ((process.env.NODE_ENV ?? '').trim().toLowerCase() !== 'production') return;
  assertPhaseGate();
}
