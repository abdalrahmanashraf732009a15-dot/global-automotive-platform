/**
 * Which message subtrees the browser receives.
 *
 * The pages are server components and take their strings from getTranslations, so
 * handing the whole message file to NextIntlClientProvider would ship payload no
 * client component reads. The price of trimming is that a client component whose
 * namespace is not listed here renders its raw key path ("pages.contact.form.name")
 * instead of a label, in both languages, with no error on the page.
 *
 * That is exactly what happened to the contact form (WP15): the strings existed in
 * messages/ar.json and messages/en.json, and the form still printed key paths because
 * `pages.contact` was not in the list below. The list now lives here, in a plain
 * module, so a test can read it and hold the two sides together:
 * scripts/client-messages.test.mjs fails when a `useTranslations` in a client file
 * names a namespace that is not reachable from this list.
 *
 * A whole subtree at the top level goes in CLIENT_MESSAGE_ROOTS. A single page's
 * strings go in CLIENT_PAGE_NAMESPACES, which are picked out of `pages` one by one so
 * the rest of `pages` stays on the server.
 */
export const CLIENT_MESSAGE_ROOTS = [
  'cars',
  'ui',
  'admin',
  'states',
  'country',
  'vision',
  'partsMarket',
  'penalties',
  'search',
  'footer',
] as const;

export const CLIENT_PAGE_NAMESPACES = [
  'workshops',
  'dealers',
  'signIn',
  'signUp',
  'contact',
] as const;

/** The object handed to NextIntlClientProvider. */
export function pickClientMessages(messages: Record<string, unknown>): Record<string, unknown> {
  const pages = (messages.pages ?? {}) as Record<string, unknown>;
  const pickedPages: Record<string, unknown> = {};
  for (const name of CLIENT_PAGE_NAMESPACES) pickedPages[name] = pages[name];
  const picked: Record<string, unknown> = { pages: pickedPages };
  for (const root of CLIENT_MESSAGE_ROOTS) picked[root] = messages[root];
  return picked;
}
