import { AgentPlugin } from "@vitest-agent/plugin";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [
		AgentPlugin({
			console: {
				human: "stream",
				agent: "agent",
			},
			// What the old `strict` level aimed for: the next level up (`full`).
			// A miss is reported as its own verdict and never fails the run;
			// the hard gate is `coverage.thresholds` below.
			coverageTargets: { lines: 90, functions: 90, statements: 90, branches: 85 },
		}),
	],
	test: {
		// One project, named for the package. A test file is collected only if
		// `include` matches it: tests live in `__test__/unit/` or
		// `__test__/integration/*.int.test.ts` (asserted by `structure.test.ts`).
		// `.repos/` (read-only vendored upstream source with its own `*.test.ts`
		// files) sits outside `__test__/`, so `include` never reaches it.
		projects: [
			{
				extends: true,
				test: {
					name: "@savvy-web/github-action-template",
					environment: "node",
					include: ["__test__/**/*.{test,spec}.{ts,tsx,js,jsx}"],
					exclude: [...configDefaults.exclude, "__test__/{fixtures,snapshots,utils}/**"],
				},
			},
		],
		// A test carries a tag because its file says so (`@module-tag`).
		tags: [...AgentPlugin.TAGS],
		pool: "forks",
		globalSetup: ["vitest.setup.ts"],
		coverage: {
			provider: "v8",
			// What the old `strict` level enforced. Literal numbers, so Vitest
			// applies them to every coverage run, including a filtered one.
			thresholds: { lines: 80, functions: 80, statements: 80, branches: 75 },
			// Score never-imported src files as 0% instead of silently omitting them.
			include: ["src/**/*.ts"],
			exclude: [],
		},
	},
});
