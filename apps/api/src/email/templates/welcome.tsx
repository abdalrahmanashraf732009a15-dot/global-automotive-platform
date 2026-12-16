import { Fragment, h } from './jsx';
import { Bullets, Button, EmailLayout, Paragraph } from './layout';
import type { RenderedEmail, WelcomeData } from './types';

/**
 * The message a new account receives once it can be used.
 *
 * It says what the account is for and nothing it cannot do: comparison and the garage
 * are deferred out of the first stage, so they are not offered here.
 */
const COPY = {
  ar: {
    subject: 'مرحبًا بك في VISION',
    preheader: 'حسابك على VISION جاهز — ابدأ من الكتالوج.',
    heading: 'مرحبًا بك في VISION',
    greeting: (name: string) => `مرحبًا ${name}،`,
    hello: 'مرحبًا،',
    intro:
      'حسابك جاهز. يمكنك تصفح كتالوج السيارات والاطلاع على مواصفات كل موديل وفئاته؛ وكل رقم في الصفحة مذكور إلى جانبه مصدره وتاريخ قراءته.',
    points: [
      'كتالوج سيارات للسوق المصري والخليجي، موديل بموديل.',
      'صفحة لكل موديل تتضمن الفئات والمواصفات كاملة.',
      'استوديو التعديل في الموقع لعرض التعديل قبل اتخاذ أي قرار.',
    ],
    cta: 'تصفح الكتالوج',
    footer:
      'وصلتك هذه الرسالة لأنك أنشأت حسابًا على منصة VISION. إذا لم تكن أنت من أنشأ الحساب، فتجاهل الرسالة دون أي إجراء.',
  },
  en: {
    subject: 'Welcome to VISION',
    preheader: 'Your VISION account is ready — start with the catalogue.',
    heading: 'Welcome to VISION',
    greeting: (name: string) => `Hello ${name},`,
    hello: 'Hello,',
    intro:
      'Your account is ready. You can browse the car catalogue, open any model and read its trims and specifications — every figure on the page carries its source and the date it was read.',
    points: [
      'A car catalogue for the Egyptian and Gulf markets, model by model.',
      'One page per model with its trims and full specifications.',
      'The studio on the site, so you see a change before you decide on it.',
    ],
    cta: 'Browse the catalogue',
    footer:
      'You received this email because an account was created on VISION. If that was not you, ignore this message — no action is needed.',
  },
} as const;

export function renderWelcome(data: WelcomeData): RenderedEmail {
  const copy = COPY[data.locale];
  const body = (
    <Fragment>
      <Paragraph text={data.name ? copy.greeting(data.name) : copy.hello} />
      <Paragraph text={copy.intro} />
      <Bullets items={[...copy.points]} />
      <Button href={data.catalogUrl} label={copy.cta} />
    </Fragment>
  );
  const page = (
    <EmailLayout
      locale={data.locale}
      title={copy.subject}
      preheader={copy.preheader}
      heading={copy.heading}
      body={body}
      footer={copy.footer}
    />
  );
  const text = [
    data.name ? copy.greeting(data.name) : copy.hello,
    copy.intro,
    copy.points.map((point) => `- ${point}`).join('\n'),
    `${copy.cta}: ${data.catalogUrl}`,
    copy.footer,
  ].join('\n\n');
  return { subject: copy.subject, html: page.markup, text };
}
