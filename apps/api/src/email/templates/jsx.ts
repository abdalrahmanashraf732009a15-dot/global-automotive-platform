/**
 * The template runtime.
 *
 * The templates in this directory are `.tsx`, but nothing here needs React: the API
 * compiles them with its own factory (`jsx`, `jsxFactory: "h"` in
 * `apps/api/tsconfig.json`), so a template is a function from data to an HTML string.
 * That keeps a rendering library out of the API process and lets a test read the
 * markup directly.
 *
 * `h` escapes every value it interpolates. A name or a message that came from a user
 * can therefore never turn into markup; the only way to emit HTML that is already
 * written is `raw()`, which the layout uses for its constant style block and nowhere
 * else.
 */

export type Child = string | number | boolean | null | undefined | Html | Child[];

/** Markup this module already built. Interpolated as-is instead of being escaped. */
export class Html {
  constructor(readonly markup: string) {}

  toString(): string {
    return this.markup;
  }
}

/** Escape hatch for constant markup. Never pass a value that came from outside. */
export const raw = (markup: string): Html => new Html(markup);

export type Props = Record<string, unknown>;

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
]);

/** JSX spells attributes the DOM way; HTML in an email wants the lower-case name. */
const ATTRIBUTE_NAMES: Record<string, string> = {
  className: 'class',
  htmlFor: 'for',
  charSet: 'charset',
  cellPadding: 'cellpadding',
  cellSpacing: 'cellspacing',
  bgColor: 'bgcolor',
  colSpan: 'colspan',
  rowSpan: 'rowspan',
  dateTime: 'datetime',
};

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

function renderStyle(style: Record<string, string | number>): string {
  return Object.entries(style)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(
      ([property, value]) => `${property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${value}`,
    )
    .join(';');
}

function renderAttributes(props: Props): string {
  const rendered: string[] = [];
  for (const [jsxName, value] of Object.entries(props)) {
    if (jsxName === 'children') continue;
    if (value === null || value === undefined || value === false) continue;
    const name = ATTRIBUTE_NAMES[jsxName] ?? jsxName;
    if (name === 'style' && typeof value === 'object') {
      rendered.push(`style="${escapeHtml(renderStyle(value as Record<string, string | number>))}"`);
      continue;
    }
    if (value === true) {
      rendered.push(name);
      continue;
    }
    rendered.push(`${name}="${escapeHtml(String(value))}"`);
  }
  return rendered.length > 0 ? ` ${rendered.join(' ')}` : '';
}

function renderChildren(children: Child[]): string {
  let markup = '';
  for (const child of children) {
    if (child === null || child === undefined || child === true || child === false) continue;
    if (Array.isArray(child)) {
      markup += renderChildren(child);
      continue;
    }
    markup += child instanceof Html ? child.markup : escapeHtml(String(child));
  }
  return markup;
}

/** A component: takes its props and children, returns markup. */
export type Component = (props: Props | null, ...children: Child[]) => Html;

export function h(tag: string | Component, props: Props | null, ...children: Child[]): Html {
  if (typeof tag === 'function') return tag(props, ...children);
  const inner = renderChildren(children);
  const attributes = props ? renderAttributes(props) : '';
  if (VOID_ELEMENTS.has(tag)) return new Html(`<${tag}${attributes}>`);
  return new Html(`<${tag}${attributes}>${inner}</${tag}>`);
}

/** Groups children without emitting a tag; JSX compiles `<>…</>` to a call to this. */
export function Fragment(_props: Props | null, ...children: Child[]): Html {
  return new Html(renderChildren(children));
}
