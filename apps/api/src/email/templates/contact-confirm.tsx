import { Fragment, h } from './jsx';
import { EmailLayout, Paragraph, Quote } from './layout';
import type { ContactConfirmData, RenderedEmail } from './types';

/**
 * The receipt for a message sent from /contact.
 *
 * It echoes what was received, so the sender can tell a typo from a lost message, and
 * it carries the row's id, which is what a reply is tied back to. The message text is
 * interpolated as a value and escaped by the runtime: a contact form is the one place
 * an unknown person's words reach a template.
 */
const COPY = {
  ar: {
    subject: 'وصلتنا رسالتك — VISION',
    preheader: 'وصلت رسالتك لفريق VISION.',
    heading: 'وصلتنا رسالتك',
    intro: (name: string, email: string) =>
      `شكرًا يا ${name}. رسالتك وصلت لفريق VISION، وهنرد عليك على ${email}.`,
    labels: {
      subject: 'الموضوع',
      message: 'الرسالة',
      reference: 'رقم الرسالة',
      none: 'بدون موضوع',
    },
    note: 'مش محتاج ترد على الرسالة دي. لو عندك إضافة، ابعت رسالة جديدة من صفحة التواصل.',
    footer: 'وصلتك هذه الرسالة لأن حد بعت رسالة من صفحة التواصل في VISION بالعنوان ده.',
  },
  en: {
    subject: 'We received your message — VISION',
    preheader: 'Your message reached the VISION team.',
    heading: 'We received your message',
    intro: (name: string, email: string) =>
      `Thank you ${name}. Your message reached the VISION team, and we will reply to ${email}.`,
    labels: { subject: 'Subject', message: 'Message', reference: 'Reference', none: 'No subject' },
    note: 'You do not need to reply to this message. If you have more to add, send a new message from the contact page.',
    footer:
      'You received this email because someone sent a message from the VISION contact page with this address.',
  },
} as const;

export function renderContactConfirm(data: ContactConfirmData): RenderedEmail {
  const copy = COPY[data.locale];
  const lines = [
    { label: copy.labels.subject, value: data.subject ?? copy.labels.none },
    { label: copy.labels.message, value: data.message },
    { label: copy.labels.reference, value: data.reference },
  ];
  const body = (
    <Fragment>
      <Paragraph text={copy.intro(data.name, data.email)} />
      <Quote lines={lines} />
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
    copy.intro(data.name, data.email),
    ...lines.map((line) => `${line.label}: ${line.value}`),
    copy.note,
    copy.footer,
  ].join('\n\n');
  return { subject: copy.subject, html: page.markup, text };
}
