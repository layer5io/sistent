import { render } from '@testing-library/react';
import React from 'react';
import { RenderMarkdown, markdownSanitizeSchema } from '../custom/Markdown';

const renderMd = (content: string) => render(<RenderMarkdown content={content} />).container;

const hasEventHandlerAttribute = (root: Element) =>
  Array.from(root.querySelectorAll('*')).some((el) =>
    Array.from(el.attributes).some((attr) => attr.name.toLowerCase().startsWith('on'))
  );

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

  it('keeps task-list checkboxes and strikethrough', () => {
    const root = renderMd('- [x] done\n- [ ] todo\n\n~~gone~~');
    const boxes = root.querySelectorAll('input[type="checkbox"]');
    expect(boxes).toHaveLength(2);
    boxes.forEach((box) => expect(box.hasAttribute('disabled')).toBe(true));
    expect(root.querySelector('del')?.textContent).toBe('gone');
  });

  it('strips disallowed elements and event-handler attributes', () => {
    const root = renderMd(
      [
        '<script>window.__ran = true</script>',
        '',
        '<img src="https://example.com/a.png" onerror="window.__ran = true">',
        '',
        '<div onclick="window.__ran = true" style="color:red">clickable</div>',
        '',
        '<iframe src="https://example.com"></iframe>',
        '',
        '<style>body { display: none }</style>',
        '',
        '<svg onload="window.__ran = true"><circle r="1"></circle></svg>',
        '',
        '<form action="https://example.com"><input name="q"></form>',
        '',
        '<object data="https://example.com"></object><embed src="https://example.com">'
      ].join('\n')
    );

    ['script', 'iframe', 'style', 'svg', 'form', 'object', 'embed', 'link', 'meta', 'base'].forEach(
      (tag) => expect(root.querySelector(tag)).toBeNull()
    );
    expect(root.querySelector('input:not([type="checkbox"])')).toBeNull();
    expect(root.querySelector('img')?.hasAttribute('onerror')).toBe(false);
    expect(root.querySelector('[style]')).toBeNull();
    expect(root.textContent).toContain('clickable');
    expect(hasEventHandlerAttribute(root)).toBe(false);
    expect((window as unknown as { __ran?: boolean }).__ran).toBeUndefined();
  });

  it('removes disallowed URL schemes', () => {
    const root = renderMd(
      [
        '[md link](javascript:alert(1))',
        '',
        '<a href="javascript:alert(1)">raw link</a>',
        '',
        '<a href="vbscript:run">vb link</a>',
        '',
        '<a href="data:text/html,hi">data link</a>',
        '',
        '<img src="data:image/png;base64,AAAA">',
        '',
        '<img src="javascript:alert(1)">',
        '',
        '![md image](javascript:alert(1))'
      ].join('\n')
    );

    root.querySelectorAll('a').forEach((a) => {
      expect(a.getAttribute('href') ?? '').not.toMatch(/^\s*(javascript|vbscript|data):/i);
    });
    root.querySelectorAll('img').forEach((img) => {
      expect(img.getAttribute('src') ?? '').not.toMatch(/^\s*(javascript|vbscript|data):/i);
    });
    expect(Array.from(root.querySelectorAll('a')).map((a) => a.textContent)).toEqual(
      expect.arrayContaining(['md link', 'raw link'])
    );
  });

  it('allows mailto and relative links', () => {
    const root = renderMd('[mail](mailto:a@example.com) [rel](/docs/page) [frag](#section)');
    const hrefs = Array.from(root.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['mailto:a@example.com', '/docs/page', '#section']);
  });

  it('prefixes id and name values', () => {
    const root = renderMd('<span id="x">a</span>');
    expect(root.querySelector('span')?.getAttribute('id')).toBe('user-content-x');
  });

  it('exports a schema without risky elements', () => {
    const tags = markdownSanitizeSchema.tagNames ?? [];
    ['script', 'style', 'iframe', 'object', 'embed', 'form', 'svg', 'math', 'link', 'meta', 'base'].forEach(
      (tag) => expect(tags).not.toContain(tag)
    );
  });
});
