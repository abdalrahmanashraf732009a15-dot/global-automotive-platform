import { renderContactConfirm } from './contact-confirm';
import { renderResetPassword } from './reset-password';
import { renderVerifyEmail } from './verify-email';
import { renderWelcome } from './welcome';
import type { RenderedEmail, TemplateInput, TemplatePurpose } from './types';

/** Every purpose the email service can render, in the order the documentation lists them. */
export const TEMPLATE_PURPOSES: readonly TemplatePurpose[] = [
  'welcome',
  'verify-email',
  'reset-password',
  'contact-confirm',
];

/** Renders one message. Pure: same input, same output, no clock and no network. */
export function renderTemplate(input: TemplateInput): RenderedEmail {
  switch (input.purpose) {
    case 'welcome':
      return renderWelcome(input.data);
    case 'verify-email':
      return renderVerifyEmail(input.data);
    case 'reset-password':
      return renderResetPassword(input.data);
    case 'contact-confirm':
      return renderContactConfirm(input.data);
  }
}

export type {
  ContactConfirmData,
  Locale,
  RenderedEmail,
  TemplateInput,
  TemplatePurpose,
} from './types';
