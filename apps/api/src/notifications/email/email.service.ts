import { Inject, Injectable } from '@nestjs/common';
import { EMAIL_TRANSPORT } from './email.types';
import type { EmailTransport } from './email.types';

export type AccountEmailLocale = 'ar' | 'en';

export interface PasswordResetEmail {
  to: string;
  link: string;
  ttlMinutes: number;
  locale: AccountEmailLocale;
}

const SUBJECTS: Record<AccountEmailLocale, string> = {
  ar: 'إعادة تعيين كلمة المرور',
  en: 'Reset your password',
};

/** The message text, exported so a test can assert what the recipient actually reads. */
export function passwordResetText(m: Omit<PasswordResetEmail, 'to'>): string {
  if (m.locale === 'en')
    return [
      'Hello,',
      '',
      'We received a request to reset the password of your account.',
      'Open this link to choose a new password:',
      m.link,
      '',
      `The link works for ${m.ttlMinutes} minutes and can be used once.`,
      'If you did not ask for this, ignore this message: your password stays the same and the link expires on its own.',
      '',
      'The site team',
    ].join('\n');
  return [
    'مرحبًا،',
    '',
    'وصلنا طلب لإعادة تعيين كلمة المرور لحسابك.',
    'افتح هذا الرابط لاختيار كلمة مرور جديدة:',
    m.link,
    '',
    `الرابط صالح ${m.ttlMinutes} دقيقة، ويُستخدم مرة واحدة فقط.`,
    'لو ما طلبتش إعادة التعيين، تجاهل الرسالة: كلمة المرور الحالية تفضل كما هي، والرابط هيتلغي من نفسه.',
    '',
    'فريق الموقع',
  ].join('\n');
}

@Injectable()
export class EmailService {
  constructor(@Inject(EMAIL_TRANSPORT) private readonly transport: EmailTransport) {}

  async sendPasswordReset(m: PasswordResetEmail): Promise<void> {
    await this.transport.send({
      to: m.to,
      subject: SUBJECTS[m.locale],
      text: passwordResetText(m),
    });
  }
}
