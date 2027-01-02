import { listCatalogueFacets } from '@/lib/api';

/**
 * GET /api/search/suggestions -> the make/model suggestions the header search
 * offers, from the same catalogue facets the home, catalogue and search pages
 * already read server-side (listCatalogueFacets, itself revalidated for 60s).
 *
 * The header is on every page, so nothing here runs until a visitor actually
 * opens the header search: the client fetches this once, lazily, and the
 * answer is public catalogue names only — the same makes and models the
 * search page prints — so it can be cached publicly for a few minutes. No
 * query text reaches this handler and no per-keystroke request exists; the
 * combobox filters the list locally.
 */
export async function GET() {
  try {
    const facets = await listCatalogueFacets();
    const modelCountByMake = new Map<string, number>();
    for (const model of facets.models ?? [])
      if (typeof model?.makeSlug === 'string')
        modelCountByMake.set(model.makeSlug, (modelCountByMake.get(model.makeSlug) ?? 0) + 1);
    const suggestions = [
      ...(facets.makes ?? [])
        .filter((make) => typeof make?.name === 'string' && make.name.trim())
        .map((make) => ({
          value: make.name,
          label: make.name,
          group: 'make' as const,
          modelCount: modelCountByMake.get(make.slug) ?? 0,
        })),
      ...(facets.models ?? [])
        .filter(
          (model) =>
            typeof model?.name === 'string' &&
            model.name.trim() &&
            typeof model?.makeName === 'string' &&
            model.makeName.trim(),
        )
        .map((model) => ({
          value: `${model.makeName} ${model.name}`,
          label: `${model.makeName} ${model.name}`,
          group: 'model' as const,
          detail: model.makeName,
        })),
    ];
    return Response.json(
      { suggestions },
      {
        headers: {
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
        },
      },
    );
  } catch {
    /* The catalogue did not answer: say so with an empty list and a 502, so
       the header keeps its free-text search instead of inventing suggestions. */
    return Response.json(
      { suggestions: [] },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
