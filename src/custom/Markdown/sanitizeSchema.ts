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
  'itemProp',
  'media',
  'method',
  'tabIndex',
  'useMap'
]);

/** Link schemes RenderMarkdown allows (without the trailing colon). Shared with the click handler. */
export const ALLOWED_LINK_SCHEMES: readonly string[] = ['http', 'https', 'mailto'];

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
      (attribute) =>
        !DROPPED_LINK_ATTRIBUTES.has(typeof attribute === 'string' ? attribute : attribute[0])
    ),
    // width/height come from the global list (shared with table cells), so they cannot be removed
    // for img here; RenderMarkdown's img component passes only src, alt and title through.
    img: ['ariaDescribedBy', 'ariaLabel', 'ariaLabelledBy', 'src'],
    div: [],
    '*': (defaultAttributes['*'] ?? []).filter(
      (attribute) => typeof attribute !== 'string' || !DROPPED_GLOBAL_ATTRIBUTES.has(attribute)
    )
  },
  protocols: {
    ...defaultSchema.protocols,
    href: [...ALLOWED_LINK_SCHEMES],
    src: ['http', 'https']
  }
};

const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

const lowerCaseScheme = (value: string): string => {
  const match = SCHEME.exec(value);
  return match ? match[0].toLowerCase() + value.slice(match[0].length) : value;
};

interface HastNodeLike {
  type: string;
  properties?: Record<string, unknown>;
  children?: HastNodeLike[];
}

const normalizeSchemes = (node: HastNodeLike) => {
  if (node.type === 'element' && node.properties) {
    for (const key of ['href', 'src']) {
      const value = node.properties[key];
      if (typeof value === 'string') node.properties[key] = lowerCaseScheme(value);
    }
  }
  node.children?.forEach(normalizeSchemes);
};

/**
 * Rehype plugin to run between `rehype-raw` and `rehype-sanitize`. The sanitizer's scheme check
 * is case-sensitive, so `HTTPS://example.com` would lose its URL; this lower-cases only the scheme
 * part of `href` and `src` and leaves the rest of the URL untouched.
 */
export const rehypeLowerCaseSchemes = () => (tree: HastNodeLike) => {
  normalizeSchemes(tree);
};
