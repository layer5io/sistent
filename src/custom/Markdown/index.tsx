import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import {
  ALLOWED_LINK_SCHEMES,
  markdownSanitizeSchema,
  rehypeLowerCaseSchemes
} from './sanitizeSchema';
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
  StyledMarkdownImg,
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

const SAFE_LINK_PROTOCOLS = new Set(ALLOWED_LINK_SCHEMES.map((scheme) => `${scheme}:`));

const openLink = (href: string | undefined) => {
  if (!href) return;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return;
  }
  if (!SAFE_LINK_PROTOCOLS.has(url.protocol)) return;
  window.open(href, '_blank', 'noopener,noreferrer');
};

/**
 * Renders markdown, including embedded raw HTML. RenderMarkdown allows a limited set of HTML
 * elements and attributes and strips the rest (iframes, embeds, `class`/`style` attributes,
 * `picture`/`source`). Links are limited to http, https and mailto, images to http and https,
 * and links open in a new tab with `noopener,noreferrer`.
 */
export const RenderMarkdown: React.FC<RenderMarkdownProps> = ({ content }) => {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeRaw, rehypeLowerCaseSchemes, [rehypeSanitize, markdownSanitizeSchema]]}
      components={{
        p: ({ ...props }) => <StyledMarkdownP>{props.children}</StyledMarkdownP>,
        img: ({ src, alt, title }) => (
          <StyledMarkdownImg
            src={src}
            alt={alt}
            title={title}
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ),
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
