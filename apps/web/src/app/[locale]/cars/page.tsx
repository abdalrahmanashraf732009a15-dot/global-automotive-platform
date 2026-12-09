import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getVehicleFacets, listVehicles } from '@/lib/api';
import { CarsBrowser, type CarsFilters } from '@/components/CarsBrowser';
import PageShell from '@/components/PageShell';

/**
 * The catalogue. Every filter lives in the URL, so a view can be shared, bookmarked and
 * reached with the back button; the page is rendered from the database on the server, and
 * the numbers on it are the row's own.
 *
 * Phase 5: search, filters, order and paging are the API's, not a second implementation
 * here. The empty, loading and error states are the three files beside this one.
 */
const PAGE_SIZE = 12;

type Search = Record<string, string | string[] | undefined>;

function readParam(sp: Search, key: string): string {
  const value = sp[key];
  return typeof value === 'string' ? value.trim() : '';
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cars' });
  return {
    title: t('title'),
    // No description here: metadata resolved from an async generateMetadata is streamed
    // into <body>, where Lighthouse and crawlers do not read it. The layout's static
    // description stays in <head> for every page, so it is left to the layout.
    alternates: { canonical: `/${locale}/cars`, languages: { ar: '/ar/cars', en: '/en/cars' } },
  };
}

export default async function Cars({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Search>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;

  const filters: CarsFilters = {
    q: readParam(sp, 'q'),
    make: readParam(sp, 'make'),
    model: readParam(sp, 'model'),
    market: readParam(sp, 'market'),
    bodyStyle: readParam(sp, 'bodyStyle'),
    fuel: readParam(sp, 'fuel'),
    transmission: readParam(sp, 'transmission'),
    drivetrain: readParam(sp, 'drivetrain'),
    yearFrom: readParam(sp, 'yearFrom'),
    yearTo: readParam(sp, 'yearTo'),
    sort: readParam(sp, 'sort'),
  };
  const page = Math.max(1, Number.parseInt(readParam(sp, 'page') || '1', 10) || 1);

  const [list, facets] = await Promise.all([
    listVehicles({
      q: filters.q || undefined,
      make: filters.make || undefined,
      model: filters.model || undefined,
      market: filters.market || undefined,
      bodyStyle: filters.bodyStyle || undefined,
      fuel: filters.fuel || undefined,
      transmission: filters.transmission || undefined,
      drivetrain: filters.drivetrain || undefined,
      yearFrom: filters.yearFrom ? Number(filters.yearFrom) : undefined,
      yearTo: filters.yearTo ? Number(filters.yearTo) : undefined,
      sort:
        filters.sort === 'relevance'
          ? 'relevance'
          : filters.sort === 'alphabetical'
            ? 'alphabetical'
            : undefined,
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    getVehicleFacets(),
  ]);

  const t = await getTranslations('cars');
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  return (
    <PageShell>
      {/* Rendered as a tag rather than returned from generateMetadata: metadata resolved
          on a dynamic route is streamed into <body>, where it is not a description. React
          hoists this one into <head>, so the page keeps a description in both locales. */}
      <meta name="description" content={t('description')} />
      <h1>{t('title')}</h1>
      <CarsBrowser
        locale={locale}
        items={list.items}
        facets={facets}
        filters={filters}
        total={list.total}
        page={page}
        pages={pages}
      />
    </PageShell>
  );
}
