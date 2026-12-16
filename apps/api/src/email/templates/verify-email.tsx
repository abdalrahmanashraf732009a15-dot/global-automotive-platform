import { Fragment, h } from './jsx';
import { Button, EmailLayout, LinkFallback, Paragraph } from './layout';
import type { RenderedEmail, VerifyEmailData } from './types';

/**
 * The confirmation link.
 *
 * The address is echoed in the body on purpose: a reader who received this by mistake,
 * or whose address was typed into someone else's sign-up, can see that at a glance and
 * do nothing. The link itself is the only thing in the message that proves control of
 * the mailbox, and the expiry is stated because the token really does expire.
 */
const COPY = {
  ar: {
    subject: 'تأكيد بريدك الإلكتروني — VISION',
    preheader: 'رابط تأكيد البريد صالح لمرة واحدة.',
    heading: 'تأكيد بريدك الإلكتروني',
    greeting: (name: string) => `مرحبًا ${name}،`,
    hello: 'مرحبًا،',
    intro: (email: string, hours: number) =>
      `اضغط الزر أدناه لتأكيد أن ${email} هو عنوانك على VISION. الرابط صالح لمدة ${hours} ساعة ويُستخدم مرة واحدة فقط.`,
    cta: 'تأكيد البريد',
    fallback: 'إذا لم يعمل الزر، فانسخ الرابط التالي وضعه في المتصفح:',
    note: 'إذا لم تطلب تأكيد البريد، فتجاهل الرسالة: لن يتم تأكيد الحساب ما لم يفتح أحد الرابط.',
    footer: 'وصلتك هذه الرسالة لأن أحدهم طلب تأكيد هذا العنوان على منصة VISION.',
  },
  en: {
    subject: 'Confirm your email address — VISION',
    preheader: 'The confirmation link works once.',
    heading: 'Confirm your email address',
    greeting: (name: string) => `Hello ${name},`,
    hello: 'Hello,',
    intro: (email: string, hours: number) =>
      `Use the button below to confirm that ${email} is your address on VISION. The link is valid for ${hours} hours and works once.`,
    cta: 'Confirm the address',
    fallback: 'If the button does not work, copy this link into your browser:',
    note: 'If you did not ask for this, ignore the message: the address stays unconfirmed until someone opens the link.',
    footer:
      'You received this email because a confirmation was requested for this address on VISION.',
  },
} as const;

export function renderVerifyEmail(data: VerifyEmailData): RenderedEmail {
  const copy = COPY[data.locale];
  const body = (
    <Fragment>
      <Paragraph text={data.name ? copy.greeting(data.name) : copy.hello} />
      <Paragraph text={copy.intro(data.email, data.expiresInHours)} />
      <Button href={data.url} label={copy.cta} />
      <LinkFallback label={copy.fallback} href={data.url} />
      <Paragraph text={copy.note} muted />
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
    copy.intro(data.email, data.expiresInHours),
    `${copy.cta}: ${data.url}`,
    copy.note,
    copy.footer,
  ].join('\n\n');
  return { subject: copy.subject, html: page.markup, text };
}
