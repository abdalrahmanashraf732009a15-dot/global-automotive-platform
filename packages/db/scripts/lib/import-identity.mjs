/**
 * Identity helpers the catalogue import uses (import fix §5).
 *
 * `trims.name` is nullable (0007): a record that states no trim is imported with
 * NULL rather than dropped. The lookup used `name = $2`, and `NULL = NULL` is never
 * true, so the row was never found and every run inserted another one. Migration 0044
 * adds the database rule (one NULL-name trim per production year); this module is the
 * other half: a lookup that matches NULL, and a retry when another writer wins the
 * race between the SELECT and the INSERT.
 *
 * Both halves are needed. The index alone turns a duplicate into an error the importer
 * does not handle; the lookup alone leaves the rule unenforced for any other writer.
 *
 * Since 0057 the name keys are partial on active rows: a retired category keeps
 * its name for its references, and a re-import must create/find the active
 * replacement instead of resurrecting the retired row.
 */

/**
 * Find or create the trim row for (productionYearId, name), where name may be NULL.
 *
 * Works inside a transaction or outside one: when a transaction is open the INSERT is
 * wrapped in a savepoint, because a unique violation aborts the whole transaction and
 * the re-read after it would fail with "current transaction is aborted".
 *
 * @param {{ query: (text: string, values?: unknown[]) => Promise<{ rows: Array<{ id: string }> }> }} client
 * @param {string} productionYearId
 * @param {string | null} name
 * @returns {Promise<string>} the trim id
 */
export async function upsertTrim(client, productionYearId, rawName) {
  /* " GT ", "GT", "" and NULL are two identities, not four: trim the name
     and fold blank to NULL so every caller shares the active-row index. */
  if (rawName != null && typeof rawName !== 'string') {
    throw new Error(`trim name must be text or null, got ${typeof rawName}`);
  }
  /* A declared absence («missing» trim) is NULL, not a trim named missing. */
  const name =
    typeof rawName === 'string' &&
    rawName.trim() &&
    !/^(missing|unknown|n\/?a|none|tbd|tba|pending|unassigned)$/i.test(rawName.trim())
      ? rawName.trim()
      : null;
  const find = async () => {
    const { rows } = await client.query(
      `SELECT id FROM trims
        WHERE production_year_id = $1 AND lifecycle = 'active'
          AND (($2::text IS NULL AND (name IS NULL OR btrim(name) = ''))
               OR lower(btrim(name)) = lower(btrim($2)))
        ORDER BY created_at, id`,
      [productionYearId, name],
    );
    if (rows.length > 1) {
      throw new Error(
        `trims: ${rows.length} active rows fold to ${JSON.stringify(name)} for production year ${productionYearId}; refusing to guess`,
      );
    }
    return rows[0]?.id ?? null;
  };

  const existing = await find();
  if (existing) return existing;

  let savepoint = false;
  try {
    await client.query('SAVEPOINT trim_upsert');
    savepoint = true;
  } catch (error) {
    /* 25P01 = no_active_sql_transaction: there is no transaction to put a savepoint in,
       which is a lawful way to call this. Any other error is a real failure and is not
       swallowed: a connection that cannot create a savepoint for another reason would
       otherwise go on to run an unprotected INSERT. */
    if (error?.code !== '25P01') throw error;
  }

  try {
    const { rows } = await client.query(
      'INSERT INTO trims (production_year_id, name) VALUES ($1, $2) RETURNING id',
      [productionYearId, name],
    );
    if (savepoint) await client.query('RELEASE SAVEPOINT trim_upsert');
    return rows[0].id;
  } catch (error) {
    const raced = error?.code === '23505';
    /* Undo whatever the INSERT did to the savepoint first, then release it on every path:
       a savepoint left open after a rollback stays in the transaction's stack, and the
       caller's later COMMIT would keep a name nobody will release. */
    if (savepoint) await client.query('ROLLBACK TO SAVEPOINT trim_upsert');
    try {
      if (raced) {
        const winner = await find();
        if (winner) return winner;
      }
      throw error;
    } finally {
      if (savepoint) await client.query('RELEASE SAVEPOINT trim_upsert');
    }
  }
}
