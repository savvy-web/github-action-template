# Bundler notes: the per-need options and their forensic record

The action is bundled by `effected action build` from `@effected/plugin`, configured by the `[action]` tables of `effected.toml`. The bundler is **rolldown** (read from `@effected/plugin`'s `ActionBundle` source at the installed version: `platform: "node"`, tree-shaking on, one self-contained ESM file per entry, `node:` builtins external). It replaced `@savvy-web/github-action-builder`, which was deprecated and bundled with rspack; the rspack-specific cases below are kept as history, and each says what the rolldown build does instead.

`effected.toml` deliberately ships with **no** `ignore` and **no** `externals`. Both exist for real failure modes, both are added per-need, and every entry you add should carry a comment like the ones below — what breaks without it, and how it was proved. The recorded cases come from the migrated silk actions.

## `ignore` — optional plugins a dependency probes for

**When:** a dependency `require`s optional plugins you never invoke and do not install. `[action.build] ignore` aliases the module to a stub that throws when loaded; the dependency's own try/catch falls through gracefully.

**Recorded case (silk-release-action):** `@cyclonedx/cyclonedx-library` (via `@effected/sbom`) ships optional XML serializers/validators and draft-2019 JSON validators behind an `_optPlug` optional-require pattern. Only the JSON serializer is used, the plugins are not installed and would never exist in the deployed action:

```toml
[action.build]
ignore = ["xmlbuilder2", "libxmljs2", "ajv-formats-draft2019"]
```

`ignore` is correct here, not `externals` — `externals` means "available at runtime", which they are not. **Only add this trio when `@effected/sbom` (or another cyclonedx consumer) is actually in your dependency graph**; as inert insurance it just teaches the next reader to cargo-cult.

## Computed `import()` — the old `nativeDynamicImports` has no counterpart

**What it was:** under rspack, a dependency that resolves a module path at runtime and dynamic-imports it (the changesets engine importing the configured changelog module) had that import compiled into a context module, and the deployed action threw `Cannot find module 'file:///…'` even though the file exists — **only in production, because vitest runs source, not the bundle**. The old builder's `nativeDynamicImports: ["@changesets/apply-release-plan"]` rewrote the call with a regex text transform that had no lexical state, so a package whose JSDoc prose contained the literal text `import()` got a `/* webpackIgnore: true */` comment injected inside a doc comment (`@effected/workspaces` could therefore not be listed), and first-party computed imports needed an inline magic comment guarded by a post-build assert.

**What the rolldown build does:** `[action.build]` has no such key, and writing one fails like any unknown key. The plugin's own declaration says rolldown leaves a computed `import()` native by itself. This was probed rather than assumed: a dependency under `node_modules` doing `(await import(p)).default` with a runtime `p`, bundled with the installed `rolldown` (1.3.4) at `platform: "node"`, kept `import(p)` verbatim in the output and loaded its target at runtime with no magic comment. What was **not** reproduced is the changesets case end to end; if you bundle `@changesets/*` and the call fails at runtime, prove it against the built `dist/` (not vitest) and record the finding here.

## The load check

After bundling, the build imports each bundle in a fresh Node with no `PATH` in an isolated directory to prove it loads (`[action.build] importCheck`, on by default). It runs the program for real, which is why every entry here keeps the uniform `if (process.env.GITHUB_ACTIONS)` guard: with the guard, importing runs nothing. An entry without the guard must set `importCheck = false` (a worker may set it in its own `[action.entries.workers.<name>]` table instead).

## Build-time data is a defect surface, not a runtime condition

If your action bakes data into the bundle (an offline version cache, a vendored dataset), **never** degrade its decode failure to an empty value: `Effect.orElseSucceed(() => [])` turned a broken silk-update-action bundle into a truthful-sounding "no versions found". A build-time decode failure is a programming error — let it die, loudly, naming the data.

Prefer bundle-safe standalone functions over post-class static aliases: a static attached to a class after its declaration (`SemVer.parse`-style) can tree-shake out of the full import graph and throw `X is not a function` only in the bundle. (This was recorded under rspack; rolldown tree-shakes too, so the advice stands, but it has not been re-reproduced here.)
