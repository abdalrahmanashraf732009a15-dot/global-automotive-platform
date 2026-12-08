import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { catalogueModels, modelById, modelSpecs } from '@/lib/catalogue';
import ModelView from '@/components/ModelView';

type P = { params: Promise<{ locale: string; id: string; n: string }> };

/* A trim is a real path, not a query string.
 *
 *  The model page used to read `?trim=` from searchParams. A page that awaits
 *  searchParams cannot be prerendered at all, so a static export had nothing to
 *  serve for any car. Every trim now has its own address, which also means a trim
 *  can be linked to, shared and indexed like anything else on the site. */
export const revalidate = 60;

export async function generateStaticParams() {
  const out: { locale: string; id: string; n: string }[] = [];
  for (const model of catalogueModels()) {
    for (const trim of model.trims) {
      out.push({ locale: 'ar', id: model.id, n: String(trim.index) });
      out.push({ locale: 'en', id: model.id, n: String(trim.index) });
    }
  }
  return out;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, id, n } = await params;
  const model = modelById(id);
  const trim = model?.trims[Number(n)];
  if (!model || !trim) return {};
  const year = model.year ? `${model.year} ` : '';
  return {
    title: `${year}${model.make} ${model.model} ${trim.name}`,
    alternates: {
      canonical: `/${locale}/cars/${id}/trim/${n}`,
      languages: {
        ar: `/ar/cars/${id}/trim/${n}`,
        en: `/en/cars/${id}/trim/${n}`,
      },
    },
  };
}

export default async function TrimPage({ params }: P) {
  const { locale, id, n } = await params;
  setRequestLocale(locale);
  const model = modelById(id);
  if (!model) notFound();
  const index = Number(n);
  if (!Number.isInteger(index) || index < 0 || index >= model.trims.length) notFound();
  await getTranslations('car');
  return (
    <ModelView locale={locale} model={model} specs={modelSpecs(id, index)} trimIndex={index} />
  );
}
