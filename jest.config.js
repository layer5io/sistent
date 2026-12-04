module.exports = {
  roots: ['<rootDir>/src'],
  testEnvironment: 'jsdom',
  transform: {
    '^.+\\.(t|j)sx?$': '@swc/jest'
  },
  // @rjsf/* and json-schema-typed publish ESM-only sources and must
  // pass through the @swc/jest transformer for the
  // RJSFFormWrapper / RJSFFormModal smoke tests to load.
  // The unified / remark / rehype / mdast / hast / micromark ecosystem is ESM-only as well and
  // is needed so the markdown renderer can be loaded unmocked (RenderMarkdownSanitize.test.tsx).
  transformIgnorePatterns: [
    '/node_modules/(?!(@rjsf|@x0k|json-schema-typed|nanoid|react-markdown|remark-[^/]+|rehype-[^/]+|unified|bail|trough|vfile|vfile-[^/]+|unist-[^/]+|mdast-[^/]+|hast-[^/]+|hastscript|micromark|micromark-[^/]+|decode-named-character-reference|character-entities[^/]*|property-information|space-separated-tokens|comma-separated-tokens|html-url-attributes|html-void-elements|is-plain-obj|is-alphabetical|is-alphanumerical|is-decimal|is-hexadecimal|devlop|zwitch|longest-streak|ccount|markdown-table|escape-string-regexp|stringify-entities|parse5|web-namespaces|estree-util-[^/]+|trim-lines|style-to-[^/]+|inline-style-parser)/)'
  ],
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/\\.claude/'],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    }
  }
};
