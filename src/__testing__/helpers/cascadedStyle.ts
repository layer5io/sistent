/**
 * Resolves the value a browser would apply for one CSS property on an element,
 * from the style sheets actually in the document.
 *
 * jsdom's own getComputedStyle does not implement specificity: it lets the last
 * matching rule win in source order (see the note above its
 * `forEachMatchingSheetRuleOfElement` in jsdom's style-rules.js). A test that
 * reads it therefore cannot see a defect where a compound selector such as
 * `.css-x.MuiButton-contained` (0,2,0) beats a consumer's single-class `sx`
 * declaration (0,1,0): jsdom reports the consumer's value, a browser does not.
 * This helper ranks matching declarations by specificity, then source order, as
 * the cascade does.
 *
 * Scope, deliberately narrow:
 * - Top-level style rules only. Rules nested in `@media` / `@supports` are
 *   skipped, because jsdom cannot evaluate the condition; a property set only
 *   inside one reads as unset here.
 * - `!important` and inline `style` attributes are not ranked; the call throws
 *   if a matching declaration uses `!important`, rather than answering wrongly.
 * - `state: 'hover'` treats `:hover` as matching, since jsdom never matches it.
 */

/**
 * Serialises a colour the way jsdom's CSSOM does, so a theme token such as
 * `#B3153D` compares equal to the `rgb(179, 21, 61)` a rule reports.
 */
export const normalizeColor = (color: string | undefined): string | undefined => {
  if (color === undefined) return undefined;
  const probe = document.createElement('div');
  probe.style.color = color;
  return probe.style.color || color;
};

type Specificity = [number, number, number];

const compare = (a: Specificity, b: Specificity): number =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

const add = (a: Specificity, b: Specificity): Specificity => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2]
];

/** Splits on top-level commas, leaving those inside `:is(a, b)` alone. */
const splitTopLevel = (list: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i += 1) {
    const ch = list[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts.filter(Boolean);
};

/** Selectors Level 4 specificity of one complex selector. */
export const specificity = (selector: string): Specificity => {
  let result: Specificity = [0, 0, 0];
  let i = 0;
  const readName = () => {
    const match = /^[\w-]+/.exec(selector.slice(i));
    i += match ? match[0].length : 0;
    return match ? match[0] : '';
  };
  const readParens = () => {
    let depth = 0;
    const start = i;
    for (; i < selector.length; i += 1) {
      if (selector[i] === '(') depth += 1;
      else if (selector[i] === ')') {
        depth -= 1;
        if (depth === 0) {
          i += 1;
          return selector.slice(start + 1, i - 1);
        }
      }
    }
    throw new Error(`Unbalanced parentheses in selector: ${selector}`);
  };
  while (i < selector.length) {
    const ch = selector[i];
    if (ch === '#') {
      i += 1;
      readName();
      result = add(result, [1, 0, 0]);
    } else if (ch === '.') {
      i += 1;
      readName();
      result = add(result, [0, 1, 0]);
    } else if (ch === '[') {
      i = selector.indexOf(']', i) + 1;
      result = add(result, [0, 1, 0]);
    } else if (ch === ':' && selector[i + 1] === ':') {
      i += 2;
      readName();
      result = add(result, [0, 0, 1]);
    } else if (ch === ':') {
      i += 1;
      const name = readName();
      const args = selector[i] === '(' ? readParens() : undefined;
      if (name === 'where') continue;
      if (args !== undefined && ['is', 'not', 'has'].includes(name)) {
        const highest = splitTopLevel(args).map(specificity).sort(compare).pop();
        result = add(result, highest ?? [0, 0, 0]);
      } else {
        result = add(result, [0, 1, 0]);
      }
    } else if (/[\w-]/.test(ch)) {
      readName();
      result = add(result, [0, 0, 1]);
    } else {
      i += 1; // combinators, whitespace and `*` add nothing
    }
  }
  return result;
};

const toKebab = (property: string) => property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export function cascadedStyle(
  element: Element,
  property: string,
  { state }: { state?: 'hover' } = {}
): string | undefined {
  const name = toKebab(property);
  let winner: { value: string; rank: Specificity; order: number } | undefined;
  let order = 0;
  for (const sheet of Array.from(element.ownerDocument.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules)) {
      order += 1;
      if (!(rule instanceof CSSStyleRule)) continue;
      const value = rule.style.getPropertyValue(name);
      if (!value) continue;
      if (rule.style.getPropertyPriority(name)) {
        throw new Error(`cascadedStyle does not rank !important: ${rule.cssText}`);
      }
      for (const selector of splitTopLevel(rule.selectorText)) {
        // A pseudo-element rule styles a generated box, not the element itself.
        if (selector.includes('::')) continue;
        const testable = state === 'hover' ? selector.replace(/:hover\b/g, '') : selector;
        if (testable.includes(':hover') || !element.matches(testable || '*')) continue;
        const rank = specificity(selector);
        if (
          !winner ||
          compare(rank, winner.rank) > 0 ||
          (compare(rank, winner.rank) === 0 && order > winner.order)
        ) {
          winner = { value, rank, order };
        }
      }
    }
  }
  return winner?.value;
}
