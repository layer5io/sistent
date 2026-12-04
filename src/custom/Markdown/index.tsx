import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import {
  BasicAnchorMarkdown,
  StyledMarkdown,
  StyledMarkdownBlockquote,
  StyledMarkdownCode,
  StyledMarkdownH1,
  StyledMarkdownH2,
  StyledMarkdownH3,
  StyledMarkdownH4,
  StyledMarkdownH5,
  StyledMarkdownH6,
  StyledMarkdownLi,
  StyledMarkdownP,
  StyledMarkdownPre,
  StyledMarkdownTd,
  StyledMarkdownTh,
  StyledMarkdownTooltipP,
  StyledMarkdownUl
} from './style';
export interface RenderMarkdownProps {
  content: string;
}

// Attributes that rehype-sanitize's default schema allows on every element but that have no
// place in rendered markdown (form submission, charset negotiation, image maps, media queries).
const DROPPED_GLOBAL_ATTRIBUTES = new Set([
  'accept',
  'acceptCharset',
  'action',
  'encType',
  'hrefLang',
  'media',
  'method',
  'useMap'
]);

const defaultAttributes = defaultSchema.attributes ?? {};

/**
 * Allowlist applied to the HTML produced from markdown (after `rehype-raw` has parsed any
 * embedded raw HTML). Derived from rehype-sanitize's `defaultSchema` and narrowed:
 * - links: http, https and mailto only (relative and fragment URLs are kept); `target` and `rel`
 *   are allowed on `a`
 * - images: http and https `src` only
 * - `picture`/`source` (unchecked `srcSet`), `longDesc`, microdata and form-related attributes
 *   are removed
 * - `id`/`name` keep the default `user-content-` clobber prefix
 */
export const markdownSanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  tagNames: (defaultSchema.tagNames ?? []).filter((tag) => tag !== 'picture' && tag !== 'source'),
  attributes: {
    ...defaultAttributes,
    a: [...(defaultAttributes.a ?? []), ['target', '_blank'], 'rel'],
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

const openLink = (href: string | undefined) => {
  if (!href) return;
  window.open(href, '_blank', 'noopener,noreferrer');
};

export const RenderMarkdown: React.FC<RenderMarkdownProps> = ({ content }) => {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeRaw, [rehypeSanitize, markdownSanitizeSchema]]}
      components={{
        p: ({ ...props }) => <StyledMarkdownP>{props.children}</StyledMarkdownP>,
        a: ({ ...props }) => (
          <StyledMarkdown
            onClick={(e) => {
              e.preventDefault();
              openLink(props.href);
            }}
            href={props.href}
          >
            {props.children}
          </StyledMarkdown>
        ),
        h1: ({ ...props }) => <StyledMarkdownH1>{props.children}</StyledMarkdownH1>,
        h2: ({ ...props }) => <StyledMarkdownH2>{props.children}</StyledMarkdownH2>,
        h3: ({ ...props }) => <StyledMarkdownH3>{props.children}</StyledMarkdownH3>,
        h4: ({ ...props }) => <StyledMarkdownH4>{props.children}</StyledMarkdownH4>,
        h5: ({ ...props }) => <StyledMarkdownH5>{props.children}</StyledMarkdownH5>,
        h6: ({ ...props }) => <StyledMarkdownH6>{props.children}</StyledMarkdownH6>,
        blockquote: ({ ...props }) => (
          <StyledMarkdownBlockquote>{props.children}</StyledMarkdownBlockquote>
        ),
        ul: ({ ...props }) => <StyledMarkdownUl>{props.children}</StyledMarkdownUl>,
        li: ({ ...props }) => <StyledMarkdownLi>{props.children}</StyledMarkdownLi>,
        th: ({ ...props }) => <StyledMarkdownTh>{props.children}</StyledMarkdownTh>,
        td: ({ ...props }) => <StyledMarkdownTd>{props.children}</StyledMarkdownTd>,
        pre: ({ ...props }) => <StyledMarkdownPre>{props.children}</StyledMarkdownPre>,
        code: ({ ...props }) => <StyledMarkdownCode>{props.children}</StyledMarkdownCode>
      }}
    >
      {content}
    </ReactMarkdown>
  );
};

export const RenderMarkdownTooltip: React.FC<RenderMarkdownProps> = ({ content }) => {
  const processDescription = (desc: string | undefined): string | undefined => {
    if (!desc) return desc;
    try {
      // -> json.parse will handle esacpe characters
      return JSON.parse(`"${desc}"`);
    } catch {
      return desc;
    }
  };
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ ...props }) => <StyledMarkdownTooltipP>{props.children}</StyledMarkdownTooltipP>,
        a: ({ ...props }) => (
          <StyledMarkdown
            onClick={(e) => {
              openLink(props.href);
              e.stopPropagation();
            }}
            as="a"
          >
            {props.children}
          </StyledMarkdown>
        ),
        h1: ({ ...props }) => <StyledMarkdownH1>{props.children}</StyledMarkdownH1>,
        h2: ({ ...props }) => <StyledMarkdownH2>{props.children}</StyledMarkdownH2>,
        h3: ({ ...props }) => <StyledMarkdownH3>{props.children}</StyledMarkdownH3>,
        h4: ({ ...props }) => <StyledMarkdownH4>{props.children}</StyledMarkdownH4>,
        h5: ({ ...props }) => <StyledMarkdownH5>{props.children}</StyledMarkdownH5>,
        h6: ({ ...props }) => <StyledMarkdownH6>{props.children}</StyledMarkdownH6>,
        blockquote: ({ ...props }) => (
          <StyledMarkdownBlockquote>{props.children}</StyledMarkdownBlockquote>
        ),
        ul: ({ ...props }) => <StyledMarkdownUl>{props.children}</StyledMarkdownUl>,
        li: ({ ...props }) => <StyledMarkdownLi>{props.children}</StyledMarkdownLi>,
        th: ({ ...props }) => <StyledMarkdownTh>{props.children}</StyledMarkdownTh>,
        td: ({ ...props }) => <StyledMarkdownTd>{props.children}</StyledMarkdownTd>
      }}
    >
      {processDescription(content) as string}
    </ReactMarkdown>
  );
};

// Markdown support for notifications markdown content
export const BasicMarkdown: React.FC<RenderMarkdownProps> = ({ content }) => {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ ...props }) => (
          <BasicAnchorMarkdown
            onClick={(e) => {
              openLink(props.href);
              e.stopPropagation();
            }}
            as="a"
          >
            {props.children}
          </BasicAnchorMarkdown>
        )
      }}
    >
      {content}
    </ReactMarkdown>
  );
};
