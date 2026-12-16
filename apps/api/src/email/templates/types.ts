/** The two languages every template is written in. Arabic is the default UI language. */
export type Locale = 'ar' | 'en';

/** A rendered message, ready for the transport. */
export interface RenderedEmail {
  subject: string;
  html: string;
  /** Plain-text alternative: some clients prefer it, and a text part is what keeps a
   *  message out of a spam score for being HTML-only. */
  text: string;
}

export interface WelcomeData {
  locale: Locale;
  /** The name the account was created with, if there is one. */
  name?: string;
  /** Absolute URL of the catalogue in the message's language. */
  catalogUrl: string;
}

export interface VerifyEmailData {
  locale: Locale;
  name?: string;
  /** The address being confirmed, echoed so the reader can see which one it is. */
  email: string;
  /** Absolute confirmation URL, token included. */
  url: string;
  expiresInHours: number;
}

export interface ResetPasswordData {
  locale: Locale;
  name?: string;
  email: string;
  /** Absolute password-reset URL, token included. */
  url: string;
  expiresInMinutes: number;
}

export interface ContactConfirmData {
  locale: Locale;
  name: string;
  email: string;
  /** The contact message's id, so a reply can be tied to it. */
  reference: string;
  subject?: string;
  message: string;
}

export type TemplateInput =
  | { purpose: 'welcome'; data: WelcomeData }
  | { purpose: 'verify-email'; data: VerifyEmailData }
  | { purpose: 'reset-password'; data: ResetPasswordData }
  | { purpose: 'contact-confirm'; data: ContactConfirmData };

export type TemplatePurpose = TemplateInput['purpose'];
