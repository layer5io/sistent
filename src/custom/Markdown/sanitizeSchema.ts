import { defaultSchema, type Options as SanitizeSchema } from 'rehype-sanitize';

// NOTE: deliberately not re-exported from `./index` or any barrel. rehype-sanitize is bundled
// into the runtime build (devDependency), so its types must not reach the published .d.ts.

// Attributes that rehype-sanitize's default schema allows on every element but that have no
// place in rendered markdown (form submission, charset negotiation, image maps, media queries,
// keyboard focus hijacking).
const DROPPED_GLOBAL_ATTRIBUTES = new Set([
  'accept',
  'acceptCharset',
  'accessKey',
  'action',
  'encType',
  'hrefLang',
  'media',
  'method',
  'tabIndex',
  'useMap'
]);

const DROPPED_LINK_ATTRIBUTES = new Set(['target', 'rel']);

const defaultAttributes = defaultSchema.attributes ?? {};

/**
 * Allowlist applied to the HTML produced from markdown (after `rehype-raw` has parsed any
 * embedded raw HTML). Derived from rehype-sanitize's `defaultSchema` and narrowed:
 * - links: http, https and mailto only (relative and fragment URLs are kept)
 * - images: http and https `src` only
 * - `picture`/`source` (unchecked `srcSet`), `longDesc`, microdata and form-related attributes
 *   are removed; so are `target`, `rel`, `tabindex` and `accesskey`
 * - contents of removed script-like elements are dropped rather than rendered as text
 * - `id`/`name` keep the default `user-content-` clobber prefix
 */
export const markdownSanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  tagNames: (defaultSchema.tagNames ?? []).filter((tag) => tag !== 'picture' && tag !== 'source'),
  strip: ['script', 'style', 'textarea', 'title', 'noscript', 'template', 'xmp'],
  attributes: {
    ...defaultAttributes,
    a: (defaultAttributes.a ?? []).filter(
      (attribute) => !DROPPED_LINK_ATTRIBUTES.has(typeof attribute === 'string' ? attribute : attribute[0])
    ),
    img: ['ariaDescribedBy', 'ariaLabel', 'ariaLabelledBy', 'src'],
    div: [],
    '*': (defaultAttributes['*'] ?? []).filter(
      (attribute) => typeof attribute !== 'string' || !DROPPED_GLOBAL_ATTRIBUTES.has(attribute)
    )
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https']
  }
};
