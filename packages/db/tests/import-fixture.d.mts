export declare function frozenCounters(cars: Record<string, unknown>[]): {
  count: number;
  catalogue_count: number;
  draft_count: number;
  complete_count: number;
};

export declare function seedBrandsModels(
  client: {
    query: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Record<string, unknown>[] }>;
  },
  records: readonly { make?: unknown; model?: unknown }[],
): Promise<void>;
