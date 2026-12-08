import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { CatalogueModel, ModelSpec } from '@/lib/catalogue';
import { creditFor } from '@/lib/car-photos';
import { specValue } from '@/lib/spec-values';
import { PHOTO_META } from '@/lib/photo-meta';
import { generatedFor } from '@/lib/generated-images';
import PageShell from '@/components/PageShell';
import { MobileTabBar } from '@/components/werks/MobileTabBar';

/* The model page. The catalogue shows one card per model, so this is where the
   trim is chosen: the trims are links, which keeps the page working without any
   client JavaScript and lets a trim be linked to directly.
 *
 *  Every row of the table is a field of the dataset record. A field the
 *  manufacturer did not publish is listed with that written out, exactly as the
 *  dataset records it, rather than dropped so the table looks fuller. */
export default async function ModelView({
  locale,
  model,
  specs,
  trimIndex,
}: {
  locale: string;
  model: CatalogueModel;
  specs: ModelSpec[];
  trimIndex: number;
}) {
  const t = await getTranslations('car');
  const labels = t.raw('fields') as Record<string, string>;
  const active = model.trims[trimIndex] ?? model.trims[0];
  /* The car page asks for the large generated file; a card asks for the small
     one. A generated picture has no author and no licence, so it carries no
     credit line and its own caption instead. */
  const generated = generatedFor(model.id, 'large');
  const photo = generated?.src ?? model.photo;
  const credit = !generated && model.photo ? creditFor(model.photo) : undefined;
  const meta = !generated && model.photo ? PHOTO_META[model.photo] : undefined;
  const title = `${model.year ? `${model.year} ` : ''}${model.make} ${model.model}`;

  return (
    <PageShell>
      <section className="v-band">
        <div className="v-band-inner">
          <h1>
            <bdi>{title}</bdi>
          </h1>
          {model.market ? <p>{model.market}</p> : null}
        </div>
      </section>

      <div className="model-body">
        <div className="model-photo">
          {photo ? (
            <picture>
              {meta ? <source type="image/webp" srcSet={meta.webp} /> : null}
              {/* The whole car stays in frame: the box fits the picture instead of
                  cropping it. */}
              <img
                src={photo}
                alt={title}
                width={generated?.w ?? meta?.w}
                height={generated?.h ?? meta?.h}
                fetchPriority="high"
              />
            </picture>
          ) : (
            <span className="v-card-nophoto">{t('noMedia')}</span>
          )}
        </div>
        {generated ? (
          <p className="v-card-note">{t('photoGenerated')}</p>
        ) : photo ? (
          <p className="v-card-note">{t('photoRepresentsModel')}</p>
        ) : null}
        {credit ? (
          <p className="v-card-credit">
            {t('photoCredit', { author: credit.author, license: credit.license })}{' '}
            <a
              href={credit.licenseUrl ?? credit.sourceUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              {credit.license}
            </a>{' '}
            <a href={credit.sourceUrl} target="_blank" rel="noreferrer noopener">
              {t('sourceLink')}
            </a>
          </p>
        ) : null}

        <h2 className="model-h2">{t('trimsTitle')}</h2>
        <ul className="model-trims">
          {model.trims.map((trim) => (
            <li key={trim.index}>
              <Link
                prefetch={false}
                href={`/${locale}/cars/${model.id}/trim/${trim.index}`}
                className="v-chip"
                data-on={trim.index === (active?.index ?? 0) ? 'true' : undefined}
                aria-current={trim.index === (active?.index ?? 0) ? 'true' : undefined}
              >
                <bdi dir="ltr">{trim.name}</bdi>
              </Link>
            </li>
          ))}
        </ul>

        <h2 className="model-h2">{t('specsTitle')}</h2>
        <dl className="model-specs">
          {specs.map((row) => (
            <div key={row.field} className="model-spec">
              <dt>{labels[row.field] ?? row.field}</dt>
              <dd>
                {row.missing ? (
                  <span className="model-missing">{t('unknown')}</span>
                ) : (
                  <span data-latin={specValue(locale, row.field, row.value).data || undefined}>
                    <bdi dir={specValue(locale, row.field, row.value).data ? 'ltr' : undefined}>
                      {specValue(locale, row.field, row.value).text}
                    </bdi>
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>

        <Link prefetch={false} href={`/${locale}/cars`} className="model-back">
          {t('back')}
        </Link>
      </div>

      <MobileTabBar locale={locale} active="cars" />
    </PageShell>
  );
}
