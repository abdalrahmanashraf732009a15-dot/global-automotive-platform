import { getTranslations } from 'next-intl/server';

/**
 * The dealer side of page 9, drawn as a plan.
 *
 * Phase one does not transact with dealers, so this is not a working system: it
 * is the flow the owner asked to see and judge, in the same visual language as
 * the directory above it. Each screen keeps the reference's frame and lists the
 * fields it will carry as labels over empty boxes, because there is no dealer
 * account and no product to put in them. Nothing here accepts input, and no
 * number, name or amount is printed.
 */
export async function DealerFlow() {
  const t = await getTranslations('pages.dealers.plan');
  const steps = t.raw('steps') as {
    title: string;
    body: string;
    fields: string[];
    foot: string;
  }[];

  return (
    <section className="df" aria-labelledby="df-title">
      <div className="df-head">
        <div>
          <h2 id="df-title">{t('title')}</h2>
          <p className="df-sub">{t('lead')}</p>
        </div>
        <span className="df-badge">{t('badge')}</span>
      </div>

      <ol className="df-grid">
        {steps.map((s, i) => (
          <li className="df-screen" key={s.title}>
            <div className="df-bar">
              <span className="df-step" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3>{s.title}</h3>
            </div>
            <div className="df-body">
              <p className="df-copy">{s.body}</p>
              <ul className="df-fields">
                {s.fields.map((f) => (
                  <li key={f}>
                    <span className="df-label">{f}</span>
                    <span className="df-box" aria-hidden="true" />
                  </li>
                ))}
              </ul>
            </div>
            <p className="df-foot">{s.foot}</p>
          </li>
        ))}
      </ol>

      <p className="df-note">{t('note')}</p>
    </section>
  );
}
