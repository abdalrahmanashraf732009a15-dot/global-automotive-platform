type Inventory = {
  database: { available: boolean; reason?: string | null; [key: string]: unknown };
  [key: string]: unknown;
};

/** Writing the committed inventory is explicit; audits and CI are read-only. */
export function shouldWriteInventory(argv: readonly string[]): boolean {
  return argv.includes('--write');
}

/**
 * A repository-only audit must not erase the last database evidence. When the
 * database was not read, keep the committed database section and say that it
 * was preserved instead of presenting an empty database as a fresh reading.
 */
export function inventoryForWrite<T extends Inventory>(inventory: T, existing: unknown): T {
  if (inventory.database.available) return inventory;
  const prior = existing as Partial<Inventory> | null;
  if (!prior?.database?.available) return inventory;
  return {
    ...inventory,
    database: {
      ...prior.database,
      preserved: true,
      preserved_reason: inventory.database.reason ?? 'database was not read',
    },
  };
}
