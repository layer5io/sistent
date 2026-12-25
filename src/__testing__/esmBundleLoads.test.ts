/**
 * @jest-environment node
 */
/**
 * `dist/index.mjs` must bundle as ES modules, the way a consumer's bundler
 * links it.
 *
 * Jest runs sources through a CommonJS transform whose interop synthesizes a
 * `default` for every module, and the CommonJS bundle gets the same courtesy at
 * runtime. A bundler linking the ESM bundle does not: it resolves each
 * dependency through its `import` condition, and a default import of a package
 * whose ESM entry has only named exports is a hard link error. js-yaml 5 is
 * such a package, and `import jsyaml from 'js-yaml'` in the catalog helpers
 * shipped exactly that - "No matching export ... for import 'default'" - while
 * every test here stayed green.
 *
 * So this bundles the built artifact with esbuild, the bundler tsup itself
 * runs on, resolved through tsup so the test does not depend on hoisting.
 *
 * Node's own ESM loader is stricter than a bundler, so it is checked too: it
 * does not add extensions to deep imports (`lodash/debounce` must be
 * `lodash/debounce.js`) and cannot see named exports of a CommonJS package
 * such as lodash (`import { debounce } from 'lodash'`), and it has no
 * `require` for inlined CommonJS that requires an external (see the
 * `externals` plugin in tsup.config.ts). That import runs in a
 * child process, because Jest's transform would rewrite `import()` into
 * `require()` and hide all three. Same build contract as the other dist guards: it
 * skips without a build and fails in CI without one.
 */
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';

const ROOT = path.resolve(__dirname, '..', '..');
const ESM = path.join(ROOT, 'dist', 'index.mjs');

type BuildFailure = { errors?: { text: string; location?: { file: string } | null }[] };

const loadEsbuild = (): Promise<typeof import('esbuild')> =>
  import(
    require.resolve('esbuild', {
      paths: [path.dirname(require.resolve('tsup/package.json', { paths: [ROOT] }))]
    })
  );

/** Link errors from bundling `entry` as ESM; empty when it links cleanly. */
const esmLinkErrors = async (entry: string): Promise<string[]> => {
  const esbuild = await loadEsbuild();
  try {
    await esbuild.build({
      absWorkingDir: ROOT,
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      mainFields: ['module', 'main'],
      logLevel: 'silent'
    });
    return [];
  } catch (error) {
    const { errors } = error as BuildFailure;
    if (!errors?.length) throw error;
    return errors.map((e) => `${e.text} (${e.location?.file ?? 'unknown'})`);
  }
};

/**
 * The files of this package a consumer's bundler pulls in when its code both
 * `import`s and `require`s it by name, as Meshery UI does. The package is
 * installed into a throwaway consumer's `node_modules`, so resolution goes
 * through its `module`, `main` and any `exports` map as it would for a consumer.
 */
const bundledEntries = async (): Promise<string[]> => {
  const esbuild = await loadEsbuild();
  // realpath: on macOS tmpdir() is behind a symlink, and esbuild then reports
  // metafile inputs as `../../..` paths that never match the prefix below.
  const consumer = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sistent-consumer-')));
  try {
    const scope = path.join(consumer, 'node_modules', '@sistent');
    fs.mkdirSync(scope, { recursive: true });
    // A junction, unlike a directory symlink, needs no elevated rights on Windows.
    fs.symlinkSync(ROOT, path.join(scope, 'sistent'), 'junction');
    const { metafile } = await esbuild.build({
      absWorkingDir: consumer,
      stdin: {
        contents: `import * as a from '@sistent/sistent'; const b = require('@sistent/sistent'); console.log(a, b);`,
        resolveDir: consumer
      },
      bundle: true,
      write: false,
      metafile: true,
      platform: 'browser',
      preserveSymlinks: true,
      // Set explicitly: left to its default, esbuild falls back to `main` for a
      // package that is also required, which webpack and Turbopack do not.
      mainFields: ['module', 'main'],
      plugins: [
        {
          name: 'externalize-dependencies',
          setup(build) {
            build.onResolve({ filter: /^[^./]/ }, (args) =>
              args.path === '@sistent/sistent' || path.isAbsolute(args.path)
                ? undefined
                : { path: args.path, external: true }
            );
          }
        }
      ],
      logLevel: 'silent'
    });
    const prefix = 'node_modules/@sistent/sistent/';
    return Object.keys(metafile.inputs)
      .filter((input) => input.startsWith(`${prefix}dist/`))
      .map((input) => input.slice(prefix.length));
  } finally {
    fs.rmSync(consumer, { recursive: true, force: true });
  }
};

/** The billboard.js files a consumer's bundler takes along with the CommonJS build. */
const bundledBillboardFiles = async (): Promise<string[]> => {
  const esbuild = await loadEsbuild();
  const { metafile } = await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: [path.join(ROOT, 'dist', 'index.js')],
    bundle: true,
    write: false,
    metafile: true,
    platform: 'browser',
    mainFields: ['module', 'main'],
    plugins: [
      {
        name: 'externalize-all-but-billboard',
        setup(build) {
          build.onResolve({ filter: /^[^./]/ }, (args) =>
            args.path.startsWith('billboard.js') || path.isAbsolute(args.path)
              ? undefined
              : { path: args.path, external: true }
          );
        }
      }
    ],
    logLevel: 'silent'
  });
  const prefix = 'node_modules/billboard.js/';
  return Object.keys(metafile.inputs)
    .filter((input) => input.startsWith(prefix))
    .map((input) => input.slice(prefix.length));
};

/** Runs a self-contained CommonJS bundle and returns what it prints. */
const runBundle = async (code: string): Promise<string> => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sistent-render-'));
  try {
    const bundle = path.join(dir, 'render.js');
    fs.writeFileSync(bundle, code);
    return await new Promise((resolve, reject) => {
      execFile(process.execPath, [bundle], (error, stdout, stderr) =>
        error ? reject(new Error(stderr)) : resolve(stdout)
      );
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

/**
 * A server render, bundled for Node from a consumer's point of view: the data
 * table inside the theme, with `props` as the table's columns.
 */
const tableProgram = (imports: string, columns: string): string => `
  import createCache from '@emotion/cache';
  import { CacheProvider } from '@emotion/react';
  import { createElement as h } from 'react';
  import { renderToString } from 'react-dom/server';
  ${imports}

  const columns = ${columns};
  const table = h(ResponsiveDataTable, {
    data: [['alpha']],
    columns,
    columnVisibility: { name: true },
    tableCols: columns,
    updateCols: () => {},
    options: {}
  });
  process.stdout.write(
    renderToString(
      h(CacheProvider, { value: createCache({ key: 'k' }) }, h(SistentThemeProvider, null, table))
    )
  );`;

/**
 * Renders the data table from the ESM bundle, linked by a bundler that gives an
 * `.mjs` importer strict CommonJS interop. Linking cleanly is not enough: a
 * default import that resolves to the wrong object fails only at render.
 */
const renderDataTable = async (): Promise<string> => {
  const esbuild = await loadEsbuild();
  const { outputFiles } = await esbuild.build({
    absWorkingDir: ROOT,
    stdin: {
      contents: tableProgram(
        `import { ResponsiveDataTable, SistentThemeProvider } from './dist/index.mjs';`,
        `[{ name: 'name', options: {} }]`
      ),
      resolveDir: ROOT
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    mainFields: ['module', 'main'],
    logLevel: 'silent'
  });
  return runBundle(outputFiles[0].text);
};

/**
 * Renders a header cell the way Meshery UI does: Sistent's `TableCell`, returned
 * from a column's `customHeadRender`, inside the data table. The package is
 * imported by name so its `package.json` fields pick the build, as they would
 * for a consumer's bundler.
 */
const renderCustomHeader = async (): Promise<string> => {
  const esbuild = await loadEsbuild();
  const consumer = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sistent-consumer-')));
  try {
    const scope = path.join(consumer, 'node_modules', '@sistent');
    fs.mkdirSync(scope, { recursive: true });
    fs.symlinkSync(ROOT, path.join(scope, 'sistent'), 'junction');
    const { outputFiles } = await esbuild.build({
      absWorkingDir: consumer,
      stdin: {
        contents: tableProgram(
          `import { ResponsiveDataTable, SistentThemeProvider, TableCell } from '@sistent/sistent';`,
          `[{ name: 'name', options: { customHeadRender: () => h(TableCell, { key: 'name' }, 'Name') } }]`
        ),
        resolveDir: consumer
      },
      // Symlinks are followed, so the package and this program share one React.
      nodePaths: [path.join(ROOT, 'node_modules')],
      bundle: true,
      write: false,
      platform: 'node',
      format: 'cjs',
      mainFields: ['module', 'main'],
      logLevel: 'silent'
    });
    return await runBundle(outputFiles[0].text);
  } finally {
    fs.rmSync(consumer, { recursive: true, force: true });
  }
};

/** Error from Node natively importing `entry`; empty when it loads. */
const nativeImportError = (entry: string): Promise<string> =>
  new Promise((resolve) => {
    execFile(
      process.execPath,
      ['--input-type=module', '-e', `await import(${JSON.stringify(pathToFileURL(entry).href)});`],
      { cwd: ROOT, maxBuffer: 16 * 1024 * 1024 },
      (error, _stdout, stderr) => resolve(error ? stderr.trim() || error.message : '')
    );
  });

describe('ESM bundle', () => {
  const built = fs.existsSync(ESM);

  // Skipping is right for `jest` on its own, before a build. In CI it is not:
  // CI builds first, so a missing bundle means the guard would pass vacuously.
  it('has the built bundle to link when running in CI', () => {
    if (!process.env.CI) return;
    expect(built).toBe(true);
  });

  (built ? it : it.skip)(
    'links every import against its dependency ESM entry',
    async () => {
      expect(await esmLinkErrors(ESM)).toEqual([]);
    },
    120_000
  );

  // `module` names the CommonJS build. An `exports` map with separate `import`
  // and `require` conditions would ship both builds instead, with two copies of
  // every React context.
  (built ? it : it.skip)(
    'is the one copy a bundler takes, for both import and require',
    async () => {
      expect(await bundledEntries()).toEqual(['dist/index.js']);
    },
    120_000
  );

  // A `require` of billboard.js resolves to a prebuilt file with core-js
  // polyfills inside, which no consumer's browserslist can remove.
  (built ? it : it.skip)(
    'takes billboard.js as ES modules, not its prebuilt file',
    async () => {
      const files = await bundledBillboardFiles();
      expect(files).toContain('dist-esm/index.esm.js');
      expect(files).toContain('dist-esm/index.canvas.js');
      expect(files.filter((file) => file.startsWith('dist/'))).toEqual([]);
    },
    120_000
  );

  (built ? it : it.skip)(
    'renders the data table when bundled',
    async () => {
      expect(await renderDataTable()).toContain('alpha');
    },
    120_000
  );

  // The data table is CommonJS and loads Material UI's CommonJS copy. A header
  // cell from any other copy does not know it is in a header and renders as a
  // plain `<td>`, which 0.25.1 did when bundlers took the ESM build.
  (built ? it : it.skip)(
    'keeps a custom header cell a column header inside the data table',
    async () => {
      expect(await renderCustomHeader()).toMatch(/<th\b[^>]*scope="col"[^>]*>Name</);
    },
    120_000
  );

  (built ? it : it.skip)(
    'loads under native Node ESM resolution',
    async () => {
      expect(await nativeImportError(ESM)).toBe('');
    },
    120_000
  );
});
