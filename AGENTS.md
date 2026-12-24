# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.

## Skills live in `.agents/skills`, and only there

`.agents/skills` is the single source of truth for this repo's agent skills. `.claude/skills` is a
relative symlink to it (`../.agents/skills`), because Claude Code does not discover `.agents/skills`
on its own. Add a new skill under `.agents/skills/<name>/SKILL.md`; never add one under
`.claude/skills`, which would write through the symlink and land in the wrong place conceptually.

There is deliberately no `.codex/skills` or `.opencode/skills` link: both tools already read
`.agents/skills` natively (Codex via `repo_agents_skill_roots` in `codex-rs/core-skills/src/loader.rs`;
OpenCode per its skills docs), so a link would be redundant rather than load-bearing.

That rule is aimed at a human, but the actor that will actually write to `.claude/skills` is a tool:
the AXI skills installer, which produced commit `5482d046` ("Install AXI agent tooling") and
maintains the tracked `skills-lock.json`. That lockfile records four installer-managed skills -
`chrome-devtools-axi`, `gh-axi`, `lavish`, `quota-axi` - and the installer's own layout is content
under `.agents/skills/<name>/` **plus** a per-skill `.claude/skills/<name>` symlink, which is exactly
what this change replaced with the single directory-level link. So on its next install or update run
the installer will try to create `.claude/skills/<name>`; because `.claude/skills` is now itself a
symlink to `../.agents/skills`, that final path component resolves to `.agents/skills/<name>`, which
already exists as a real directory. Best case it errors with `EEXIST` and does nothing. Worst case an
installer that force-replaces its destination (`rm -rf` followed by `symlink`) deletes the canonical
skill directory and leaves a self-referential `.agents/skills/<name> -> ../../.agents/skills/<name>`
loop, destroying the skill content.

Which of those happens has **not** been established: no installer CLI managing `skills-lock.json` is
present in this repo or on `PATH`, and the destructive path was deliberately not tested by running
it. Establish the installer's replace semantics before re-running it against this layout.

## Releasing

Automation-driven; do not `npm publish`, `npm version`, or tag by hand. Merge to `master`, let
Release Drafter update the draft, then publish the draft - `release.yml` does the rest.
Runbook: [`.agents/skills/cut-release/SKILL.md`](.agents/skills/cut-release/SKILL.md).

Resolve "what is currently released" from the npm `latest` dist-tag and publish timestamps
(`npm view @sistent/sistent dist-tags time --json`), not by eyeballing semver order.

A consumer-visible breaking change - a published type that gains a required field, narrows, or
changes shape - is a **minor** here, not a major: sistent is pre-1.0, so `major` would assert 1.0
stability rather than describe the break. Label the PR `minor`, and note that the label is the only
signal that moves the version: [`.github/release-drafter.yml`](.github/release-drafter.yml) owns the
label-to-bump mapping and defaults to `patch`, so an unlabelled PR publishes a breaking change as a
patch.

Verify a published release **by content**, not by the version number moving. Two properties carry
the three-repo chain, and losing either fails downstream with errors that point nowhere near sistent:

1. `dist/` still exports `MESHERY_EXTENSION_CONTRACT_VERSION` (present in `index.js`, `index.mjs`,
   and both `.d.ts` files) - meshery-extensions gates compatibility on it.
2. `dist/` still has no module-scope require of an optional peer - see the check below.

## The barrel must not require an optional peer

`src/index.tsx` re-exports nearly everything, so **a module-scope `import` of an optional peer in
any reachable file makes `import { anything } from '@sistent/sistent'` throw** for consumers who
did not install it - with a message naming sistent rather than the missing peer. Optional peers
are listed under `peerDependenciesMeta` in `package.json`.

An optional dependency must be either used conditionally (`React.lazy` / dynamic `import()`, as
`src/base/DateTimePicker/DateTimePicker.tsx` does) or declared honestly as a real dependency.
`import type` is fine - it is erased at runtime.

Two complementary guards, and you need both:

**1. Source level, in CI.** [`src/__testing__/optionalPeerDependencies.test.ts`](src/__testing__/optionalPeerDependencies.test.ts)
scans `src/` for every load-time form (`import from`, `export ... from`, bare `import`, `require`)
of an enforced optional peer, and fails `jest` if one appears. `await import()` is deliberately not
matched - deferring resolution is the fix, not the defect. That file is also the source of truth for
_which_ optional peers are enforced: `react` / `react-dom` are marked optional in `package.json` but
exempted there on the record, because every component imports React at module scope and always will.

**2. Built artifact, by hand.** The CI guard reads source, so it cannot speak for what the bundler
actually emitted or for a tarball already on npm. That only shows up in a downstream clean install -
and requiring `./dist/index.js` from inside the repo tree does not reproduce one, because Node
resolves the optional peers out of the repo's own `node_modules`. Pack the build and load it from a
throwaway consumer:

```bash
npm run build
tgz="$PWD/$(npm pack --silent | tail -1)"   # published build: npm pack @sistent/sistent@<version> --silent

( set -e
  cd "$(mktemp -d)" && npm init -y >/dev/null
  npm install "$tgz"                        # npm installs required peers, NOT optional ones
  for p in @mui/x-date-pickers date-fns; do # fail closed: if one is present the load proves nothing
    [ ! -e "node_modules/$p" ] || { echo "ABORT: optional peer $p is installed"; exit 1; }
  done
  node -e "require('@sistent/sistent')"     # throws iff an optional peer resolves at module scope
) && echo "clean-consumer load OK"
```

Keep that peer list in step with the enforced set in the test above. Use the
`npm pack @sistent/sistent@<version>` form to verify a release that is already published.

Known live instance: [#1735](https://github.com/layer5io/sistent/issues/1735) (`date-fns` in
`src/custom/UniversalFilter.tsx`).

## Bundlers get the CommonJS build, on purpose

`main` and `module` both name `dist/index.js`. Do not point `module` at `dist/index.mjs`, or add an
`exports` map that offers it, while `@sistent/mui-datatables` ships CommonJS only: the ESM build
loads Material UI's ESM copy and the data table its CommonJS copy, so their React contexts differ.
A `TableCell` from sistent in a column's `customHeadRender` then renders as a plain `<td>`, as it did
in 0.25.1. [`src/__testing__/esmBundleLoads.test.ts`](src/__testing__/esmBundleLoads.test.ts) guards it.

`dist/index.mjs` still ships. A default import of a CommonJS-only package there is its whole exports
object, even when it sets `__esModule`, so unwrap `.default` as `src/custom/ResponsiveDataTable.tsx`
does; the build succeeds either way and only rendering fails.

## A type in the public API needs a real dependency, not a devDependency

The runtime bundle and the declaration bundle disagree about externals. `tsup` inlines
`@meshery/schemas` (`noExternal` in `tsup.config.ts`), but `rollup-plugin-dts` still emits
`export { Key } from '@meshery/schemas/permissions'` into `dist/index.d.ts`. A `devDependency`
satisfies that reference inside this repo and nowhere else, so the package builds green here and
then, for a consumer who did not install the package independently:

- `skipLibCheck: false` -> `TS2307: Cannot find module`, pointing at sistent's own `.d.ts`;
- `skipLibCheck: true` (the common default) -> the re-exported type **silently becomes `any`**.

The silent case is the one that bites. `Key` is the permission-key contract behind `permissionKey`
on Button/IconButton/MenuItem/ListItem/ListItemButton, `PermissionShield`, `PermissionProvider` and
`useHasPermission`; when it collapses to `any` those props stop being checked and nothing reports it.

So: **if a package's types reach `dist/index.d.ts`, it must be a `dependency` or a _non-optional_
`peerDependency`.** A peer marked optional in `peerDependenciesMeta` does not discharge it either -
a consumer is entitled to skip that peer, and the reference then fails the same two ways. Bundling
the runtime does not discharge it either; only the type reference matters here. This is the
declaration-side twin of the optional-peer rule above, and the two fail in opposite directions:
that one is broken by a _runtime_ import, this one by a _type_ re-export.

[`src/__testing__/publishedTypeSurfaceDependencies.test.ts`](src/__testing__/publishedTypeSurfaceDependencies.test.ts)
is the guard. It reads the built `dist/index.d.ts` (CI's `node-checks.yml` runs `make build` before
`make tests`, so it is present; a local `jest` with no build skips, and skipping is itself a failure
when `CI` is set). It is also the source of truth for the two exemption lists and the per-package
rationale behind each: packages that leak _undeclared_ (today the redux-facing surface reached
through `src/actors/*` and `src/redux-persist/*`, whose remedy is its own opt-in entry point, not a
dependency), and packages that _are_ declared but only as optional peers, whose remedy is to stop
naming them in the public type surface. Every entry is asserted to still be needed, so it cannot
outlive its problem - read that file, not a copy here, before touching either list.

Declaring one has a downstream consequence a `devDependency` did not: a real `dependency` takes part
in the consumer's own dedupe, so installing sistent can lift the consumer's copy of that package to
satisfy sistent's range. `.github/workflows/test-meshery-integration.yml` pins a Meshery commit for
exactly this reason, and the pin must be on or after the commit where Meshery UI itself adopted the
`@meshery/schemas` range sistent declares. Behind an older pin npm resolves one shared copy from the
newer range, and Meshery UI fails to build on a generated RTK hook that release renamed.

## Permission keys are owned by `meshery/schemas`, not by sistent

sistent consumes the `Key` _interface_ (`id`, `category`, `subcategory`, `function`, `description`)
from `@meshery/schemas/permissions` and nothing else - it never names a key moniker, never re-exports
the generated `Keys` / `PermissionKeys` map, and must not acquire a local copy of either. If a key is
wrong, orphaned, or misspelled, the fix belongs in `meshery/schemas` (and upstream of it, the
canonical permissions Google Sheet that `build/permissions.csv` is refreshed from), never here.

Worth knowing when triaging a downstream key error: the generated constant _name_ is derived from the
sheet's human-readable category + function text, while the UUID is stable. Editing that prose - a
typo fix, a plural made singular - renames the exported constant and orphans the old one. That is how
`1.3.35 -> 1.3.36` renamed 10 keys with every UUID unchanged, in a patch release.

## Wire shapes are derived from `@meshery/schemas`, never re-declared

Any type that is decoded from or encoded to a Meshery/Layer5 API is owned by `meshery/schemas`.
Sistent is upstream of every Meshery UI, so a shape hand-copied here propagates to all of them and a
rename upstream reaches consumers as a silent `undefined` rather than an error. Derive from the
canonical construct instead
(`import type { components } from '@meshery/schemas/constructs/<ver>/<c>/<C>'`), and express any
divergence as an explicit `Pick`/`Omit`/`&` carrying the reason.

**`Omit<T, 'gone'>` where `T` has no `gone` is a silent no-op**, so derivation alone does not survive
the rename it was adopted to catch: the omit stops removing anything and the override quietly becomes
an addition. [`src/__testing__/fixtures/schemaConstructAliases.ts`](src/__testing__/fixtures/schemaConstructAliases.ts)
closes that by asserting every omitted/narrowed key still exists upstream, and is the source of truth
for which local types are bound to which construct and why each divergence is kept. Read it before
adding or widening one. It is compiled by a `tsc` guard, not by `jest` - see the `tsc`-over-a-fixture
note under "Repo state that looks broken but is pre-existing".

When the canonical is the wrong one, keep the narrower local shape, link a filed `meshery/schemas`
issue from the type's doc comment, and verify the claim against the actual server struct before
filing - open examples: [#1142](https://github.com/meshery/schemas/issues/1142) (catalog data),
[#1143](https://github.com/meshery/schemas/issues/1143), [#1144](https://github.com/meshery/schemas/issues/1144)
(share/revoke), [#1145](https://github.com/meshery/schemas/issues/1145).

Such a workaround needs an expiry date, not just an issue link, or it outlives its upstream fix in
silence. Pair it with an `// @ts-expect-error` + `RequiresKey<Canonical, 'theMissingKey'>` entry in
the fixture: the suppression goes unused the moment the canonical gains the key, and tsc reports
TS2578. `TeamHasNoTeamId`, `EventResultHasNoAvatarUrl` and the two `CatalogDataHasNo*` entries are
the worked examples.

A wire mismatch here is not loud. meshery-cloud decodes request bodies with a strict `json.Unmarshal`
into `omitempty` structs and still answers 200, so a stale outbound key name is a successful no-op -
which is how sistent's share modal granted nothing for three months after the Phase 4 camelCase flip.
Outbound payload shapes therefore get their own module and a test pinning the literal key names, as
[`src/custom/ShareModal/resourceAccessPayload.ts`](src/custom/ShareModal/resourceAccessPayload.ts) does.
Those modules are root-exported so hosts stop hand-rolling the body, which makes them public API: the
validation that keeps an unusable value off the wire belongs in the builder, not only in the caller
that happens to render the error. A component-level guard is defence in depth on top of it.

## `disabled` on a MUI `MenuItem` does not stop a click

MUI enforces `disabled` on non-`<button>` elements (a `MenuItem` renders `<li>`) purely with
`pointer-events: none` in the `Mui-disabled` class - the handlers stay attached. `PermissionShield`
blocks its children the same way (`pointerEvents: 'none'` on the wrapper). jsdom applies neither, so
`fireEvent.click` on a "disabled" item still fires `onClick`, and a test that only asserts the
disabled styling proves nothing. Anything that must be genuinely unreachable has to be made inert in
JS - see `useIsNavigationItemPermitted` and its callers in
[`src/custom/NavigationNavbar/navigationNavbar.tsx`](src/custom/NavigationNavbar/navigationNavbar.tsx),
which withhold both `onClick` and the expand toggle so an unpermitted section cannot navigate or
open its children.

## Declarations and runtime must export the same names

The runtime bundle (esbuild) and the declaration bundle (TypeScript, via tsup's dts step) resolve
`import './foo'` by extension in opposite orders: esbuild tries `.tsx` first, TypeScript `.ts`. So a
`foo.ts` beside a `foo.tsx` makes each build export a different list, silently. That is how
`src/custom/` once had two barrels and 0.22.x shipped 130 undeclared exports (`WorkspaceCard`,
`TeamTable`, ...) and declared two it never shipped (`HelperTextPopover`, `RenderMarkdownTooltip`) -
long misread as a `rollup-plugin-dts` "nested-barrel drop", which is why `src/index.tsx` still
carries explicit re-exports that are no longer load-bearing.

[`src/__testing__/declarationRuntimeExportParity.test.ts`](src/__testing__/declarationRuntimeExportParity.test.ts)
is the guard: it compares the built `dist/index.d.ts` value exports with `dist/index.js` and
`dist/index.mjs` in both directions (skips without a build, fails in CI without one - same contract
as the type-surface guard above). It compares export *names* only, in built output: a `.ts`/`.tsx`
pair shows up there after `make build` when the two files export different names, but a pair that
exports the same names from different implementations passes. Do not add such a pair.

The dts step type-checks everything reachable from `src/index.tsx`, so code newly exported must
type-check under `strict`, and a package it imports must have types. `@sistent/mui-datatables`
ships none: import its types with `import type { ... } from 'mui-datatables'` (typed by the
`@types/mui-datatables` dependency) - the ambient shim in `src/types/sistent-mui-datatables.d.ts`
covers only the runtime default import and is not published.

## Repo state that looks broken but is pre-existing

`prettier --check` fails on dozens of files and `tsc --noEmit` reports errors across `src/`
(including missing `@types/jest` wiring for `src/__testing__`). Neither is a CI gate - CI runs
`.github/workflows/node-checks.yml` (lint + build) and `jest`. Do not assume you caused these;
do not mass-reformat to "fix" them.

A type contract can still be gated, just not by a type-only assertion file: jest transforms with
`@swc/jest`, which strips types without checking them, so such a file passes no matter what it
asserts. Shell out to `tsc` over a scoped fixture, assert the fixture is in the compiled program
(`--listFiles`) before trusting an empty diagnostic list, then filter the diagnostics to that
fixture. [`src/__testing__/helpers/tscFixture.ts`](src/__testing__/helpers/tscFixture.ts) is that
harness, and documents each check that keeps the filter from turning the guard vacuous - call
`typeCheckFixture(fixture, project)` from a new guard rather than copying it, because a fix to one
copy silently leaves the other unguarded. `navigationItemTitleTypes.test.ts` and
`schemaConstructAliasTypes.test.ts` are the two worked callers; both assert "compiles the fixture"
before the emptiness assertions, and the ordering is load-bearing.

## Every commit needs a sign-off matching its own author

DCO is a blocking required check with nothing enforcing it locally, and the trailer must match that
commit's own author identity. The rule, the enforcement, and the repair recipe live in
[`CONTRIBUTING.md`](CONTRIBUTING.md#commit-signing) - read it before rewriting history.

The agent-specific trap: the usual offender is a follow-up commit (review fix, doc update, rebase
fixup), not the first one. Sign every commit you add, including the ones an automated pass makes
for you.

## No AI attribution

Never add AI attribution anywhere - commits, pull request descriptions, issues, comments, or
files: no `Co-Authored-By` or session trailers, no "Generated with" footers, no session links.
This is enforced for Claude Code sessions, local and cloud, by `.claude/hooks/no-ai-attribution.sh`
and the `attribution` keys in `.claude/settings.json`.

## Worktrees and landing a change

- **Work in a treehouse worktree, never in the main clone.** Other agent sessions and the
  no-mistakes pipeline share the main clone. Take a worktree with
  `treehouse get --lease -b <branch>` (it prints the path; `--base <branch>` starts it from
  another branch), work there, and release it with `treehouse return <path>` once the change
  has merged. `treehouse status` lists the pool. Never make one with `git worktree add` or a
  second clone.
- **Land every change through no-mistakes, at most three runs per pull request.** Commit in
  the worktree, then run `no-mistakes axi run --intent "<goal>"` (a clone without a
  `no-mistakes` remote needs `no-mistakes init` once). `no-mistakes axi status` shows the step
  and its findings, and `no-mistakes axi respond` answers a review gate. The pipeline reviews,
  tests, pushes and opens the pull request. Drive it with the vendored skill at
  `.agents/skills/no-mistakes/SKILL.md`. After the third run, open an issue for anything
  still flagged and hand the pull request to a human. A run that stopped on a usage limit
  counts; one cancelled before it did anything does not. Three runs do not waive the merge gate.
- **A pull request that changes any path outside documentation, the website, and CI merges only with a green no-mistakes run on its current head.** Documentation is `docs/**`. The website (`design.layer5.io`) is `site/**` and root `CNAME`. CI is `.github/workflows/**`. The check is `PR must be raised via no-mistakes`: `review`, `test`, and `document` must each be `completed` in a head-bound attestation.

## Theme tokens

Use Sistent theme exports and semantic palette tokens documented in [`DESIGN.md`](DESIGN.md) instead of raw MUI defaults or hardcoded color literals.

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.

`AGENTS.md` is the single authoritative agent-instruction file ([`.github/copilot-instructions.md`](.github/copilot-instructions.md) redirects here). Do not duplicate shared rules there; if Copilot-specific behavior is ever added to `.github/copilot-instructions.md`, keep it non-overlapping and treat `AGENTS.md` as taking precedence on any conflict. Note that clients which only load `.github/copilot-instructions.md` without expanding Markdown links (such as JetBrains Copilot Chat) do not load `AGENTS.md` automatically.
