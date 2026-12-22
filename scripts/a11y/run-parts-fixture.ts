/** Entry point for the a11y workflow: write the one fixture part, or refuse. */
import { Client } from 'pg';

import { seedA11yPart } from './parts-fixture.js';

async function main() {
  const connectionString = process.env.DATABASE_URL ?? '';
  const client = new Client({ connectionString });
  await client.connect();
  try {
    const part = await seedA11yPart(client, connectionString, process.env);
    console.log(`a11y fixture written: ${part.slug}`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
