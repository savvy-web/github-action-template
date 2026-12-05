# CLAUDE.md

This file provides guidance to Claude Code when working with code in this repository.

## Project Overview

A **working template** for building GitHub Marketplace actions on the [`@effected`](https://github.com/spencerbeggs/effected) Effect v4 kit, bundled by `effected action build` from `@effected/plugin` (rolldown; the old `@savvy-web/github-action-builder` is deprecated and not a dependency). The shipped action is a deliberately small demo (greet → job summary → typed outputs → post-phase duration) whose value is its structure: every convention has one live, tested example.

The **effected Claude Code plugin is enabled by default** (`.claude/settings.json`) and carries the system knowledge — start at its `building-a-github-action` skill to route any capability question, `designing-an-action` to sequence a new build, and the `action-engineer` agent for whole tasks. This file covers only what is repo-specific; do not expect it to restate kit APIs.

## Bootstrapping this template

To turn a fresh copy of this repository into your own action, invoke the plugin's **`bootstrapping-an-action`** skill (`/effected:bootstrapping-an-action`). It is user-invoked only — never auto-loaded — and runs a fixed eight-question interview, writes one plan file under `.claude/plans/`, then hands off to the `action-engineer` agent running `designing-an-action`. Do not hand-edit the scaffold into a new action instead; the interview records decisions the canon forces (phases, GitHub access, line-list vs JSON inputs, whether outputs publish a versioned schema) that the build sequence depends on.

The skill ships in the **`effected` plugin from the `spencerbeggs/effected` marketplace**, enabled here as `effected@spencerbeggs` in `.claude/settings.json`. The dev container registers that marketplace in `.devcontainer/postCreate.sh`. To verify it loaded outside the container:

```sh
claude plugin marketplace add spencerbeggs/effected   # once, if not already registered
claude plugin list                                    # `effected@spencerbeggs` must appear enabled
```

If it does not appear, the skills below are absent and the guidance in this file has no backing — fix the plugin before building. Working against a local checkout of the plugin instead: `pnpm claude` (a `package.json` script) runs `claude --plugin-dir=../../spencerbeggs/effected/plugins/claude-code`, which expects the `effected` checkout at that path relative to this repo.

## Layout

- `action.yml` — the single source of input/output names AND defaults. Code mirrors it; `__test__/unit/schema/*.test.ts` enforce the mirror (declared ↔ tuple ↔ actually-read, and the runner-shaped environment decoding to exactly the code's own defaults) through the kit's `ActionManifest` (`readActionManifest` in `__test__/utils/runner.ts` decodes this repo's file).
- `src/` — entry points (`main.ts`, `post.ts`, guard + `Action.run` only), `program.ts` (pure composition), `steps/` (one module per step), `layers/app.ts`, `schema/` (`inputs.ts`, `outputs.ts`, and `result.ts` — the published `result` output contract and its `HostedSchema` identity), `shims/` (see the register below), `state.ts`, `format.ts` (every rendered string). Conventions: `src/CLAUDE.md`.
- `__test__/` — `unit/` mirrors `src/`; `integration/bundle.int.test.ts` runs the committed `dist/` as a runner would; `utils/` holds recording doubles, the manifest decoder and the runner-file harness (not tests). Conventions: `__test__/CLAUDE.md`.
- `effected.toml` — the `[action]` tables: entries (`main`, `post`), `[action.build] minify`, and `[action.persistLocal]` (`.github/actions/local`, `actTemplate = false` because `.actrc` and `act-test.yml` are hand-owned and a regenerated stub would lack the `permissions` block, the guests rehearsal and the schema-validation steps).
- `dist/` + `.github/actions/local/` — **committed** bundles; the runner executes these, and the `Test` workflow rebuilds and diffs them (dist freshness). Never hand-edit.
- `schemastore.config.ts` + `schemas/<version>/` — the JSON Schema for the `result` output and the committed document the `effected schema` command (`@effected/plugin`) emits from it. The entry is `hosted:` the same `RunResultIdentity` the payload stamps into `$schema`, so `$id`, path and URL derive from one value. It ships `drift: "open"` (every change regenerates in place) — **switch it to `"semantic"` at the first real release**; from then a contract change is refused until a version is appended to the identity. The artifact is **generated, never hand-edited**. `pnpm schema:check` is the freshness gate in CI — this repo does not re-test the kit.
- `.github/workflows/act-test.yml` (`Local Test`) — the self-dogfood loop: on every pull request the action runs itself from `.github/actions/local` on a real runner (main and post, a real run and a rehearsal with `guests`), and each `result` payload is validated against the committed document its `$schema` names.
- `docs/` — getting started, the optional GitHub App auth module, the bundler forensic notes, and the output-schema contract.
- `.repos/` — read-only vendored upstream source, pinned to the version this repo installs (`effect` at `effect@4.2.0`). Never edit it; the tree is filesystem-locked. Read it to settle what v4 actually exports, and re-pin it in the SAME commit as any `effect` catalog bump (`/silk:repos`).

## Commands

- `pnpm test` — vitest (`it.effect` + `assert`, strict coverage), unit AND integration. The integration suite runs the committed `dist/`, so after a source change run `pnpm build` first. Read the `Tests:` line, not the exit code, when scoping a subset.
- `pnpm typecheck` — turbo `types:check`: `effect-tsgo tsc --noEmit` with the Effect language service rules from `@effected/plugin/tsconfig/effect.json` (the tsconfig extends the kit's `action.json` then `effect.json`). An Effect error fails it; warnings do not. Today it prints `duplicatePackage` warnings for `@effected/commands`, `git`, `walker` and `workspaces`, which come from the vitest-agent tool closure resolving older kit releases, not from this repo's imports — do not silence them with `allowedDuplicatedPackages`, clear them when the tool's closure catches up.
- `pnpm build` — turbo: `types:check` and `schema:build`, then `effected action build` (configured by the `[action]` tables of `effected.toml`) → `dist/` and `.github/actions/local/`. Never run the builder directly outside turbo.
- `pnpm local [input=value …] [--debug]` — run the built `dist/` main then post over temp runner files (every declared input present, defaults from `action.yml`) and print outputs and the job summary. Same harness as the integration test (`__test__/utils/runner.ts`).
- `pnpm validate` — `effected action build --check`: validates `action.yml` and the entries, then compares the committed `dist/` and `.github/actions/local/` with a fresh build and writes nothing (it stages into a transient `.action-staging/`, gitignored). Validation also runs inside every `pnpm build`.
- `pnpm schema:build` / `pnpm schema:check` — `effected schema build` regenerates the committed `result` schema (content-compared; under `drift: "semantic"`, a contract change is refused, exit 1, until the next label is appended to `RunResultIdentity`'s `versions` — the old label stays as a frozen file); `effected schema check` is the same walk with no writes and fails whenever a build would write anything — the CI schema-freshness gate. `pnpm build` runs `schema:build` first via turbo. Never `--force` a schema a consumer pins.
- `pnpm claude` — Claude Code against a local checkout of the effected plugin (see above).
- `pnpm lint` / `lint:fix` / `lint:md` — Biome and markdownlint via the silk presets.

## Repo-specific rules

- **Entry idiom is uniform**: `if (process.env.GITHUB_ACTIONS) { await Action.run(...) }` with a `v8 ignore` comment, on every entry file. Those guards (plus `vitest.setup.ts`, which strips `GITHUB_ACTIONS`/`INPUT_*`/`STATE_*` so CI test processes stay hermetic) are the only sanctioned ambient `process.env` reads in `src/` — everything else goes through `ActionEnvironment`. (The runner harness in `__test__/utils/runner.ts` inherits only `PATH`/`HOME`/`SystemRoot` into the processes it spawns, so ambient runner variables never leak into a bundle run.)
- **`action.yml` owns names and defaults.** Change inputs/outputs there first, then follow the failing sync tests — the defaults are enforced too. Tests arrange inputs RUNNER-SHAPED (`ActionManifest.runnerInputs(manifest, supplied)`: every declared input present, carrying its manifest default or `""`), never an empty `ActionInput.layer({})`, which is a state no runner produces.
- **An error class exists only if src constructs it**, and each step decides its failure posture at design time (fail-the-job / degrade-to-warning / double-netted). `post` never fails the workflow.
- **Dependency honesty is tested**: every `dependencies` entry must be imported by `src/` or peer-required by one that is (`__test__/unit/structure.test.ts` resolves the peer closure). Add a dep only with its import.
- **Outputs are emitted before any work.** `program.ts` writes the full baseline as its first statement, never from an `Effect.onError` handler — a failure handler that re-emits the baseline overwrites an output describing work that actually happened. A step whose result must survive a later failure emits its own output as soon as it lands.
- **Adding a service the default runtime does not supply must fail to COMPILE.** `__test__/unit/layers/app.test.ts` asserts it two-sided — over the app layer's requirements AND, separately, over the program's — because a service resolved inside a step *method* is invisible to the layer's input channel. A runtime check is not a substitute; a compile failure cannot regress silently.
- **Structural guards live in the suite** — test placement (`unit/` or `integration/*.int.test.ts`, nowhere else) and the `@effect/vitest` harness are asserted, not assumed.

## Shim register

Local stand-ins for kit surfaces that were checked and found absent live in `src/shims/<contract>.ts`, one module per missing contract. **Audited against `@effected/github-actions@0.40.1`, `@effected/schemastore@0.37.1` and `@effected/plugin@0.8.4` (2026-12-05).** Restamp with the version and date at every kit bump; an unstamped register is the fossil it exists to prevent.

| Shim | Stands in for | Upstream / tracking | Remove when |
| --- | --- | --- | --- |
| *(none)* | | | |

Retired at the 2026-11-02 audit, both because the kit now ships the contract:

- `src/shims/step-debug.ts` ([effected#853](https://github.com/spencerbeggs/effected/issues/853) / [#113](https://github.com/savvy-web/github-action-template/issues/113)) — `Action.run` lowers `References.MinimumLogLevel` to `Debug` under `RUNNER_DEBUG=1` itself (`ActionRunOptions.stepDebugLogLevel`, default on).
- `__test__/utils/manifest.ts` ([effected#856](https://github.com/spencerbeggs/effected/issues/856) / [#112](https://github.com/savvy-web/github-action-template/issues/112)) — replaced by `ActionManifest` (`decodeResult`, `runnerInputs`, `diff`) and `ActionInput.recording`.

Each shim's header must record: the surfaces checked absent and at which kit versions, the tracking issue, and the removal condition. Protocol when you spot code that belongs upstream in `@effected/*`: **ask the user** whether to dogfood the change upstream now or shim it here — and either way file an issue in `spencerbeggs/effected` plus a linked tracking ticket in this repo. Re-audit this register (and every kit-surface claim in comments and docs) on every `@effected/*` version bump; a fossilized "the kit doesn't ship X" comment is the recorded failure mode.
