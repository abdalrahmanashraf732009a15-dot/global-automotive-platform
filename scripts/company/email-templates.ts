/**
 * The three emails the company outreach sends, and the words they say.
 *
 * Three templates, in the order a conversation goes: `intro` asks for permission
 * to use a company's images, 3D models and descriptive data; `followup` is the
 * second word when the first one got no answer; `demo` proposes a walkthrough of
 * the platform. They are text here, not mail: nothing in this file sends anything,
 * there is no transport to send with, and the project has no mail setup. That is
 * deliberate - a template that can send is a template that will.
 *
 * Two rules are built into the shape rather than written in a comment:
 *
 * - The sender is a parameter with no default. There is no invented address in
 *   this file, and `{{sender_email}}` never survives a render: `render` refuses a
 *   missing sender instead of printing a placeholder a reader could mistake for a
 *   real mailbox.
 * - Nothing claims a permission the company has not given. The intro asks; it does
 *   not say "we already use your data". Mercedes-Benz refused its images and its
 *   3D models on 2026-12-09, and a template that read as an approval would be the
 *   most expensive kind of wrong.
 *
 * Arabic and English are both first-class, because the platform is bilingual. The
 * company's own name stays in English inside the Arabic body - the same rule the
 * site's Arabic UI follows for marque names.
 */

export const TEMPLATE_IDS = ['intro', 'followup', 'demo'] as const;

export type TemplateId = (typeof TEMPLATE_IDS)[number];

export type Locale = 'en' | 'ar';

/** Who the message is from. Required, and never defaulted. */
export interface Sender {
  name: string;
  email: string;
}

export interface TemplateVars {
  /** The company as the registry names it: the English name is what the site shows. */
  company: { name_en: string; country: string };
  sender: Sender;
  locale: Locale;
  /** `followup` only: the day the first request went, `YYYY-MM-DD`. */
  sent_on?: string;
  /** `demo` only: the slot the scheduler proposed. */
  demo?: { date: string; time: string; timezone: string };
}

export interface RenderedEmail {
  template: TemplateId;
  locale: Locale;
  subject: string;
  body: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A sender with a name and an address that could receive a reply. */
export function assertSender(sender: Sender | undefined): Sender {
  if (!sender) throw new Error('a template needs a sender: no address is built into this file');
  const name = sender.name.trim();
  const email = sender.email.trim();
  if (name.length === 0) throw new Error('the sender has no name');
  if (!EMAIL_SHAPE.test(email)) throw new Error(`the sender address is not an email: ${email}`);
  return { name, email };
}

function signature(sender: Sender, locale: Locale): string {
  return locale === 'ar'
    ? `مع التحية،\n${sender.name}\n${sender.email}`
    : `Kind regards,\n${sender.name}\n${sender.email}`;
}

/** The line every one of these emails ends with, so a company can say stop. */
function optOut(locale: Locale): string {
  return locale === 'ar'
    ? 'إذا كنتم تفضلون عدم تلقي رسائل أخرى، ردّوا بكلمة "توقف" وسنتوقف عن المراسلة فورًا.'
    : 'If you would rather not hear from us again, reply with "stop" and we will not write again.';
}

function intro(vars: TemplateVars, sender: Sender): RenderedEmail {
  const company = vars.company.name_en;
  if (vars.locale === 'ar') {
    return {
      template: 'intro',
      locale: 'ar',
      subject: `طلب إذن: صور وموديلات ثلاثية الأبعاد وبيانات ${company}`,
      body: [
        `إلى فريق ${company}،`,
        '',
        'نعمل على VISION، منصة عربية لتعديل السيارات: يرى الزائر السيارة بموديل ثلاثي الأبعاد، ويجرّب الجنوط والألوان والإكسسوارات قبل أن يقرر.',
        '',
        `نطلب إذنكم في ثلاثة أمور، ولكل واحد منها قرار مستقل: استخدام صور ${company} الرسمية، واستخدام موديلات ثلاثية الأبعاد من إنتاجكم، ونشر البيانات الفنية الوصفية (المقاسات والقوة والسعة).`,
        '',
        'البيانات الفنية منشورة حاليًا من مستنداتكم الرسمية كأرقام فقط، دون صور أو نصوص أو شعارات. أما الصور والموديلات فغير منشورة، ولن تُنشر قبل حصولنا على إذن مكتوب منكم.',
        '',
        'وإذا رغبتم، يمكننا تقديم جولة قصيرة على المنصة قبل أي قرار.',
        '',
        optOut('ar'),
        '',
        signature(sender, 'ar'),
      ].join('\n'),
    };
  }
  return {
    template: 'intro',
    locale: 'en',
    subject: `Permission request: ${company} images, 3D models and technical data`,
    body: [
      `To the ${company} team,`,
      '',
      'We build VISION, a car-modification platform: a visitor sees a car as a 3D model, tries wheels, colours and parts on it, and reads the technical data behind every figure.',
      '',
      `We are asking for permission on three things, and each is a separate decision: using ${company}'s official photography, using 3D models you produce, and publishing your descriptive technical data (dimensions, power, capacity).`,
      '',
      'The technical data is published today from your own documents, as numbers only: no photography, no text and no logos are reused. The images and the 3D models are not published, and will not be until we hold your written permission.',
      '',
      'If it helps, we can walk you through the platform in a short demo before you decide.',
      '',
      optOut('en'),
      '',
      signature(sender, 'en'),
    ].join('\n'),
  };
}

function followup(vars: TemplateVars, sender: Sender): RenderedEmail {
  const company = vars.company.name_en;
  const sentOn = vars.sent_on?.trim();
  if (!sentOn || !ISO_DATE.test(sentOn)) {
    throw new Error('the follow-up needs the day the first request went, as YYYY-MM-DD');
  }
  if (vars.locale === 'ar') {
    return {
      template: 'followup',
      locale: 'ar',
      subject: `متابعة: طلب الإذن المرسل إلى ${company} يوم ${sentOn}`,
      body: [
        `إلى فريق ${company}،`,
        '',
        `نتابع الطلب الذي أرسلناه يوم ${sentOn} بخصوص استخدام صور ${company} وموديلاتها ثلاثية الأبعاد وبياناتها الفنية.`,
        '',
        'لا نفترض موافقتكم على أي منها: إذا كان الرد بالرفض، نتوقف دون نقاش، ولن يبقى منشورًا سوى البيانات الفنية الوصفية لأنها أرقام مأخوذة من مستنداتكم الرسمية.',
        '',
        'وإذا كان الطلب يخص قسمًا آخر، نرجو إرشادنا إلى المسؤول المناسب.',
        '',
        optOut('ar'),
        '',
        signature(sender, 'ar'),
      ].join('\n'),
    };
  }
  return {
    template: 'followup',
    locale: 'en',
    subject: `Following up: permission request sent to ${company} on ${sentOn}`,
    body: [
      `To the ${company} team,`,
      '',
      `We are following up on the request we sent on ${sentOn}, about using ${company}'s images, 3D models and descriptive technical data.`,
      '',
      'We are not reading your silence as agreement: if the answer is no, we stop, and only the descriptive technical data stays published, because it is numbers taken from your own documents.',
      '',
      'If the request belongs with someone else, we would be grateful for the right name.',
      '',
      optOut('en'),
      '',
      signature(sender, 'en'),
    ].join('\n'),
  };
}

function demo(vars: TemplateVars, sender: Sender): RenderedEmail {
  const company = vars.company.name_en;
  const slot = vars.demo;
  if (!slot || !ISO_DATE.test(slot.date) || slot.time.trim().length === 0) {
    throw new Error('the demo email needs the slot the scheduler proposed');
  }
  const when = `${slot.date} ${slot.time} (${slot.timezone})`;
  if (vars.locale === 'ar') {
    return {
      template: 'demo',
      locale: 'ar',
      subject: `جولة على VISION: ${company}`,
      body: [
        `إلى فريق ${company}،`,
        '',
        `نقترح جولة قصيرة على منصة VISION يوم ${when}. تستغرق الجولة نصف ساعة: نعرض فيها كيفية ظهور السيارة بموديل ثلاثي الأبعاد، وكيفية قراءة البيانات الفنية، ونترك وقتًا للأسئلة.`,
        '',
        'وإذا لم يناسبكم هذا الموعد، فأخبرونا بموعد آخر وسنرسل دعوة جديدة.',
        '',
        optOut('ar'),
        '',
        signature(sender, 'ar'),
      ].join('\n'),
    };
  }
  return {
    template: 'demo',
    locale: 'en',
    subject: `A walkthrough of VISION: ${company}`,
    body: [
      `To the ${company} team,`,
      '',
      `We would like to show you VISION on ${when}. The walkthrough takes half an hour: how a car is shown as a 3D model, how the technical data is read, and time for your questions.`,
      '',
      'If that time does not suit you, tell us another and we will send a fresh invitation.',
      '',
      optOut('en'),
      '',
      signature(sender, 'en'),
    ].join('\n'),
  };
}

const RENDERERS: Record<TemplateId, (vars: TemplateVars, sender: Sender) => RenderedEmail> = {
  intro,
  followup,
  demo,
};

/**
 * One email, in one language, with nothing left to fill in. Throws rather than
 * returning a body with a hole in it: a message with `{{sender_email}}` in it is a
 * message that was not ready to send.
 */
export function renderEmail(template: TemplateId, vars: TemplateVars): RenderedEmail {
  const render = RENDERERS[template];
  if (!render) throw new Error(`unknown template ${String(template)}`);
  if (!vars.company || vars.company.name_en.trim().length === 0) {
    throw new Error('a template needs the company it is addressed to');
  }
  if (vars.locale !== 'en' && vars.locale !== 'ar') {
    throw new Error(`unknown locale ${String(vars.locale)}`);
  }
  const rendered = render(vars, assertSender(vars.sender));
  if (/\{\{|\}\}/.test(rendered.body) || /\{\{|\}\}/.test(rendered.subject)) {
    throw new Error(`template ${template} left a placeholder in the message`);
  }
  return rendered;
}
