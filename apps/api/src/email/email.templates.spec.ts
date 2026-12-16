import { renderTemplate, TEMPLATE_PURPOSES } from './templates';
import type { Locale, TemplateInput } from './templates/types';

const DATA: Record<TemplateInput['purpose'], Record<Locale, TemplateInput['data']>> = {
  welcome: {
    ar: { locale: 'ar', name: 'عبدالرحمن', catalogUrl: 'https://vision.example/ar/cars' },
    en: { locale: 'en', name: 'Abdelrahman', catalogUrl: 'https://vision.example/en/cars' },
  },
  'verify-email': {
    ar: {
      locale: 'ar',
      email: 'driver@example.com',
      url: 'https://vision.example/ar/verify-email?token=v1.abc.def',
      expiresInHours: 24,
    },
    en: {
      locale: 'en',
      email: 'driver@example.com',
      url: 'https://vision.example/en/verify-email?token=v1.abc.def',
      expiresInHours: 24,
    },
  },
  'reset-password': {
    ar: {
      locale: 'ar',
      email: 'driver@example.com',
      url: 'https://vision.example/ar/reset-password?token=v1.abc.def',
      expiresInMinutes: 30,
    },
    en: {
      locale: 'en',
      email: 'driver@example.com',
      url: 'https://vision.example/en/reset-password?token=v1.abc.def',
      expiresInMinutes: 30,
    },
  },
  'contact-confirm': {
    ar: {
      locale: 'ar',
      name: 'عبدالرحمن',
      email: 'driver@example.com',
      reference: '0f7d3a5e-0000-4000-8000-000000000000',
      subject: 'سعر ناقص',
      message: 'موديل 2024 سعره ناقص.',
    },
    en: {
      locale: 'en',
      name: 'Abdelrahman',
      email: 'driver@example.com',
      reference: '0f7d3a5e-0000-4000-8000-000000000000',
      subject: 'Missing price',
      message: 'The 2024 model has no price.',
    },
  },
};

function render(purpose: TemplateInput['purpose'], locale: Locale) {
  const data = DATA[purpose][locale];
  return renderTemplate({ purpose, data } as TemplateInput);
}

describe('email templates', () => {
  it('covers every purpose in the registry', () => {
    expect([...TEMPLATE_PURPOSES]).toEqual([
      'welcome',
      'verify-email',
      'reset-password',
      'contact-confirm',
    ]);
  });

  describe.each(TEMPLATE_PURPOSES)('%s', (purpose) => {
    it.each(['ar', 'en'] as Locale[])('renders in %s with a subject, html and text', (locale) => {
      const message = render(purpose, locale);
      expect(message.subject.length).toBeGreaterThan(3);
      expect(message.html.startsWith('<html')).toBe(true);
      expect(message.html).toContain('VISION');
      expect(message.text.length).toBeGreaterThan(20);
      expect(message.html).not.toContain('undefined');
      expect(message.text).not.toContain('undefined');
    });

    it('sets the language and direction the reader needs', () => {
      expect(render(purpose, 'ar').html).toContain('lang="ar" dir="rtl"');
      expect(render(purpose, 'en').html).toContain('lang="en" dir="ltr"');
    });

    it('carries a plain-text alternative with no tags in it', () => {
      expect(render(purpose, 'ar').text).not.toMatch(/<[a-z][^>]*>/i);
    });
  });

  it('puts the confirmation link in both parts of the message', () => {
    const message = render('verify-email', 'en');
    expect(message.html).toContain('https://vision.example/en/verify-email?token=v1.abc.def');
    expect(message.text).toContain('https://vision.example/en/verify-email?token=v1.abc.def');
    expect(message.html).toContain('24 hours');
  });

  it('says how long a reset link lives and that sessions end', () => {
    const message = render('reset-password', 'ar');
    expect(message.text).toContain('30 دقيقة');
    expect(message.text).toContain('تُغلق جميع الجلسات المفتوحة');
  });

  it('echoes the contact message and its reference back to the sender', () => {
    const message = render('contact-confirm', 'en');
    expect(message.html).toContain('The 2024 model has no price.');
    expect(message.html).toContain('0f7d3a5e-0000-4000-8000-000000000000');
  });

  it('escapes a name, a subject and a message instead of letting them become markup', () => {
    const message = renderTemplate({
      purpose: 'contact-confirm',
      data: {
        locale: 'en',
        name: '<script>alert(1)</script>',
        email: 'driver@example.com',
        reference: 'ref-1',
        subject: '"><img src=x onerror=alert(2)>',
        message: '5 > 3 && "quoted" <b>bold</b>',
      },
    });
    expect(message.html).not.toContain('<script>');
    expect(message.html).not.toContain('<img');
    expect(message.html).not.toContain('<b>bold</b>');
    expect(message.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(message.html).toContain('5 &gt; 3 &amp;&amp; &quot;quoted&quot;');
  });

  it('escapes an address that was typed with markup around it', () => {
    const message = renderTemplate({
      purpose: 'verify-email',
      data: {
        locale: 'ar',
        email: 'a<b>@example.com',
        url: 'https://vision.example/ar/verify-email?token=v1.abc.def',
        expiresInHours: 24,
      },
    });
    expect(message.html).toContain('a&lt;b&gt;@example.com');
  });

  it('omits the greeting name when there is none', () => {
    const message = renderTemplate({
      purpose: 'welcome',
      data: { locale: 'ar', catalogUrl: 'https://vision.example/ar/cars' },
    });
    expect(message.html).toContain('مرحبًا،');
  });

  it('writes the Arabic in Modern Standard Arabic, not the Egyptian colloquial of the chat', () => {
    // The site's UI is فصحى, and a message that reads like a WhatsApp reply breaks the
    // voice the rest of the product keeps. These are the markers that crept in before.
    const colloquial = ['مش ', 'عشان', ' ده', 'اللي ', 'هتفضل', 'بتتقفل', 'لينك', 'أهلًا بيك'];
    for (const purpose of TEMPLATE_PURPOSES) {
      const message = render(purpose, 'ar');
      for (const marker of colloquial) {
        expect(message.html).not.toContain(marker);
        expect(message.text).not.toContain(marker);
      }
    }
  });

  it('marks the message with a hidden preheader for the inbox list', () => {
    const message = render('welcome', 'en');
    expect(message.html).toContain('display:none');
  });
});
