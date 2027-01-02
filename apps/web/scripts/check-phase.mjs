#!/usr/bin/env node
import { assertPhaseGate } from './phase-gate.mjs';

try {
  console.log(assertPhaseGate());
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
