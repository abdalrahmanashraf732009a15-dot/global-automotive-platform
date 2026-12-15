import { Fragment, h } from './jsx';
import { Button, EmailLayout, LinkFallback, Paragraph } from './layout';
import type { RenderedEmail, ResetPasswordData } from './types';

/**
 * The password-reset link.
 *
 * Two facts belong in this message and nowhere else: how long the link lives, and that
 * changing the password signs out the sessions that are already open. A reader who did
 * not ask for the reset is told that doing nothing keeps the current password working.
 */
const COPY = {
  ar: {
    subject: 'إعادة تعيين كلمة المرور — VISION',
    preheader: 'لينك إعادة تعيين كلمة المرور صالح لمرة واحدة.',
    heading: 'إعادة تعيين كلمة المرور',
    greeting: (name: string) => `أهلًا يا ${name}،`,
    hello: 'أهلًا بيك،',
    intro: (email: string, minutes: number) =>
      `وصلنا طلب لإعادة تعيين كلمة المرور على حسابك (${email}). اضغط الزر تحت عشان تحدد كلمة مرور جديدة. اللينك صالح ${minutes} دقيقة وممكن يتستخدم مرة واحدة بس.`,
    cta: 'تعيين كلمة مرور جديدة',
    fallback: 'لو الزر مش شغال، انسخ اللينك ده وحطه في المتصفح:',
    note: 'لو ما طلبتش إعادة التعيين، مش محتاج تعمل حاجة: كلمة المرور الحالية هتفضل شغالة. وأول ما كلمة المرور تتغير، كل الجلسات المفتوحة بتتقفل وبتطلب تسجيل دخول من جديد.',
    footer: 'وصلتك هذه الرسالة لأن حد طلب إعادة تعيين كلمة المرور على حسابك في VISION.',
  },
  en: {
    subject: 'Reset your password — VISION',
    preheader: 'The password-reset link works once.',
    heading: 'Reset your password',
    greeting: (name: string) => `Hello ${name},`,
    hello: 'Hello,',
    intro: (email: string, minutes: number) =>
      `A password reset was requested for your account (${email}). Use the button below to choose a new password. The link is valid for ${minutes} minutes and works once.`,
    cta: 'Choose a new password',
    fallback: 'If the button does not work, copy this link into your browser:',
    note: 'If you did not ask for this, you do not need to do anything: the current password keeps working. As soon as the password changes, every open session is signed out and has to sign in again.',
    footer:
      'You received this email because a password reset was requested for your VISION account.',
  },
} as const;

export function renderResetPassword(data: ResetPasswordData): RenderedEmail {
  const copy = COPY[data.locale];
  const body = (
    <Fragment>
      <Paragraph text={data.name ? copy.greeting(data.name) : copy.hello} />
      <Paragraph text={copy.intro(data.email, data.expiresInMinutes)} />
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
    copy.intro(data.email, data.expiresInMinutes),
    `${copy.cta}: ${data.url}`,
    copy.note,
    copy.footer,
  ].join('\n\n');
  return { subject: copy.subject, html: page.markup, text };
}
