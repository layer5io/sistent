import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { BasicMarkdown, RenderMarkdown, RenderMarkdownTooltip } from '../custom/Markdown';

const renderMd = (content: string) => render(<RenderMarkdown content={content} />).container;

const hasEventHandlerAttribute = (root: Element) =>
  Array.from(root.querySelectorAll('*')).some((el) =>
    Array.from(el.attributes).some((attr) => attr.name.toLowerCase().startsWith('on'))
  );

const DISALLOWED_SCHEME = /^(javascript|vbscript|data):/;
// Drop whitespace and control characters (browsers ignore them inside a scheme), then lowercase.
const normalize = (value: string | null) =>
  Array.from(value ?? '')
    .filter((char) => char.charCodeAt(0) > 32)
    .join('')
    .toLowerCase();

describe('RenderMarkdown HTML sanitizing', () => {
  it('still renders ordinary markdown', () => {
    const root = renderMd(
      [
        '# Title',
        '',
        'Some *emphasis* and a [link](https://example.com/page) with `inline` code.',
        '',
        '```js',
        'const a = 1;',
        '```',
        '',
        '| a | b |',
        '|:--|--:|',
        '| 1 | 2 |',
        '',
        '![alt text](https://example.com/img.png)',
        '',
        '<details><summary>More</summary>hidden body</details>',
        '',
        'Press <kbd>Ctrl</kbd>'
      ].join('\n')
    );

    expect(root.querySelector('h1')?.textContent).toBe('Title');
    expect(root.querySelector('em')?.textContent).toBe('emphasis');
    expect(root.querySelector('a')?.getAttribute('href')).toBe('https://example.com/page');
    expect(root.querySelector('p code')?.textContent).toBe('inline');
    expect(root.querySelector('pre code')?.textContent).toContain('const a = 1;');
    expect(root.querySelector('table')).not.toBeNull();
    expect(root.querySelectorAll('td')).toHaveLength(2);
    expect(root.querySelector('img')?.getAttribute('src')).toBe('https://example.com/img.png');
    expect(root.querySelector('img')?.getAttribute('alt')).toBe('alt text');
    expect(root.querySelector('details summary')?.textContent).toBe('More');
    expect(root.querySelector('kbd')?.textContent).toBe('Ctrl');
  });

  it('keeps task-list checkboxes (checked and unchecked) and strikethrough', () => {
    const root = renderMd('- [x] done\n- [ ] todo\n\n~~gone~~');
    const boxes = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(boxes).toHaveLength(2);
    expect(boxes[0].checked).toBe(true);
    expect(boxes[1].checked).toBe(false);
    boxes.forEach((box) => expect(box.disabled).toBe(true));
    expect(root.querySelector('del')?.textContent).toBe('gone');
  });

  it('strips disallowed elements and event-handler attributes', () => {
    const root = renderMd(
      [
        '<script>alert(1)</script>',
        '',
        '<img src="https://example.com/a.png" onerror="alert(1)">',
        '',
        '<div onclick="alert(1)" style="color:red" class="x">clickable</div>',
        '',
        '<iframe src="https://example.com"></iframe>',
        '',
        '<svg onload="alert(1)"><circle r="1"></circle></svg>',
        '',
        '<form action="https://example.com"><input name="q"></form>',
        '',
        '<object data="https://example.com"></object><embed src="https://example.com">',
        '',
        '<picture><source srcset="https://example.com/a.png"><img src="https://example.com/b.png"></picture>'
      ].join('\n')
    );

    [
      'script',
      'iframe',
      'style',
      'svg',
      'form',
      'object',
      'embed',
      'link',
      'meta',
      'base',
      'picture',
      'source'
    ].forEach((tag) => expect(root.querySelector(tag)).toBeNull());
    expect(root.querySelector('input:not([type="checkbox"])')).toBeNull();
    expect(root.querySelector('img[onerror]')).toBeNull();
    expect(root.querySelector('[style]')).toBeNull();
    expect(root.querySelector('div')?.hasAttribute('class')).toBe(false);
    expect(root.textContent).toContain('clickable');
    expect(hasEventHandlerAttribute(root)).toBe(false);
  });

  it('does not render the contents of removed elements as text', () => {
    const root = renderMd(
      [
        '<style>.leaked-style { color: red }</style>',
        '',
        '<textarea>leaked-textarea</textarea>',
        '',
        '<script>leakedScript()</script>',
        '',
        '<noscript>leaked-noscript</noscript>',
        '',
        'visible text'
      ].join('\n')
    );
    expect(root.textContent).toContain('visible text');
    expect(root.textContent).not.toContain('leaked-style');
    expect(root.textContent).not.toContain('leaked-textarea');
    expect(root.textContent).not.toContain('leakedScript');
    expect(root.textContent).not.toContain('leaked-noscript');
  });

  it('drops tabindex and accesskey', () => {
    const root = renderMd('<span tabindex="0" accesskey="x">focusable</span>');
    const span = root.querySelector('span');
    expect(span?.textContent).toBe('focusable');
    expect(span?.hasAttribute('tabindex')).toBe(false);
    expect(span?.hasAttribute('accesskey')).toBe(false);
  });

  describe.each([
    ['entity-encoded letter', 'jav&#x61;script:alert(1)'],
    ['leading encoded space', '&#x20;javascript:alert(1)'],
    ['encoded tab inside scheme', 'java&#x09;script:alert(1)'],
    ['upper case', 'JAVASCRIPT:alert(1)'],
    ['named colon entity', 'javascript&colon;alert(1)'],
    ['vbscript', 'vbscript:run'],
    ['data', 'data:text/html,hi']
  ])('URL scheme: %s', (_label, url) => {
    it('never renders a disallowed scheme in raw HTML links or images', () => {
      const root = renderMd(`<a href="${url}">raw link</a>\n\n<img src="${url}" alt="raw img">`);
      const rawLink = Array.from(root.querySelectorAll('a')).find(
        (a) => a.textContent === 'raw link'
      );
      expect(rawLink).toBeDefined();
      expect(rawLink?.hasAttribute('href')).toBe(false);
      expect(root.querySelectorAll('img').length).toBeGreaterThan(0);
      root.querySelectorAll('a').forEach((a) => {
        expect(normalize(a.getAttribute('href'))).not.toMatch(DISALLOWED_SCHEME);
      });
      root.querySelectorAll('img').forEach((img) => {
        expect(normalize(img.getAttribute('src'))).not.toMatch(DISALLOWED_SCHEME);
      });
    });

    it('never renders a disallowed scheme in markdown links or images', () => {
      const root = renderMd(
        `[md](${url}) [angle](<${url}>)\n\n![img](${url}) ![angle-img](<${url}>)`
      );
      expect(root.querySelectorAll('a').length).toBeGreaterThan(0);
      expect(root.querySelectorAll('img').length).toBeGreaterThan(0);
      root.querySelectorAll('a').forEach((a) => {
        expect(normalize(a.getAttribute('href'))).not.toMatch(DISALLOWED_SCHEME);
      });
      root.querySelectorAll('img').forEach((img) => {
        expect(normalize(img.getAttribute('src'))).not.toMatch(DISALLOWED_SCHEME);
      });
    });
  });

  it('removes the href of an angle-bracket javascript link', () => {
    const root = renderMd('[md](<javascript:alert(1)>)');
    expect(root.querySelector('a')).not.toBeNull();
    expect(normalize(root.querySelector('a')?.getAttribute('href') ?? null)).not.toMatch(
      DISALLOWED_SCHEME
    );
  });

  it('allows mailto and relative links', () => {
    const root = renderMd('[mail](mailto:a@example.com) [rel](/docs/page) [frag](#section)');
    const hrefs = Array.from(root.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['mailto:a@example.com', '/docs/page', '#section']);
  });

  it('renders raw HTML links with no target or rel on the anchor', () => {
    const root = renderMd('<a href="https://example.com" target="_blank" rel="opener">x</a>');
    const a = root.querySelector('a');
    expect(a).not.toBeNull();
    expect(a?.hasAttribute('target')).toBe(false);
    expect(a?.hasAttribute('rel')).toBe(false);
  });

  it('keeps upper-case-scheme URLs with a lower-cased scheme and still removes javascript:', () => {
    const root = renderMd(
      [
        '[up](HTTPS://example.com/Path?Q=A)',
        '',
        '<a href="Https://example.com">raw</a>',
        '',
        '![i](HTTPS://example.com/a.png)',
        '',
        '[bad](JAVASCRIPT:alert(1))'
      ].join('\n')
    );
    const anchors = Array.from(root.querySelectorAll('a'));
    const byText = (text: string) => anchors.find((a) => a.textContent === text);
    expect(byText('up')?.getAttribute('href')).toBe('https://example.com/Path?Q=A');
    expect(byText('raw')?.getAttribute('href')).toBe('https://example.com');
    expect(root.querySelector('img')?.getAttribute('src')).toBe('https://example.com/a.png');
    expect(byText('bad')).toBeDefined();
    expect(byText('bad')?.hasAttribute('href')).toBe(false);
  });

  it('renders images with no-referrer, lazy loading and only src, alt and title', () => {
    const root = renderMd(
      '<img src="https://example.com/a.png" alt="a" width="9999" height="9999">'
    );
    const img = root.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(img?.getAttribute('loading')).toBe('lazy');
    expect(img?.hasAttribute('width')).toBe(false);
    expect(img?.hasAttribute('height')).toBe(false);
  });

  it('prefixes id and name values', () => {
    const root = renderMd('<span id="x">a</span>');
    expect(root.querySelector('span')?.getAttribute('id')).toBe('user-content-x');
  });
});

describe('markdown link click handling', () => {
  const components: Array<[string, React.FC<{ content: string }>]> = [
    ['RenderMarkdown', RenderMarkdown],
    ['RenderMarkdownTooltip', RenderMarkdownTooltip],
    ['BasicMarkdown', BasicMarkdown]
  ];

  let openSpy: jest.SpyInstance;
  beforeEach(() => {
    openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  });
  afterEach(() => {
    openSpy.mockRestore();
  });

  describe.each(components)('%s', (_name, Component) => {
    const clickFirstLink = (content: string) => {
      const { container } = render(<Component content={content} />);
      const anchor = container.querySelector('a');
      expect(anchor).not.toBeNull();
      fireEvent.click(anchor as Element);
    };

    it('opens https links in a new tab with noopener,noreferrer', () => {
      clickFirstLink('[site](https://example.com/page)');
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy).toHaveBeenCalledWith(
        'https://example.com/page',
        '_blank',
        'noopener,noreferrer'
      );
    });

    it('does not open javascript: links', () => {
      clickFirstLink('[bad](javascript:alert(1))');
      expect(openSpy).not.toHaveBeenCalled();
    });

    it('does not open links with a non-http(s)/mailto scheme', () => {
      clickFirstLink('[irc](irc://chat.example/x)');
      expect(openSpy).not.toHaveBeenCalled();
    });

    it('does not open links with an empty href', () => {
      clickFirstLink('[empty]()');
      expect(openSpy).not.toHaveBeenCalled();
    });
  });
});

describe('RenderMarkdownTooltip and BasicMarkdown raw HTML', () => {
  const html = '<b>bold</b> <img src="https://example.com/a.png"> <script>alert(1)</script>';

  it.each([
    ['RenderMarkdownTooltip', RenderMarkdownTooltip],
    ['BasicMarkdown', BasicMarkdown]
  ])('%s does not render raw HTML as elements', (_name, Component) => {
    const { container } = render(<Component content={html} />);
    expect(container.querySelector('b')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });
});
