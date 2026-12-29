import { step } from "gagen";

export const checkout = step({
  uses: "actions/checkout@v6",
});

export const setupDeno = step({
  uses: "denoland/setup-deno@v2",
  with: {
    "deno-version": "2.x",
  },
});

export const setupNode = step({
  uses: "actions/setup-node@v6",
  with: {
    "node-version": 24,
  },
});

export const lint = step.dependsOn(checkout, setupDeno)({
  name: "lint",
  run: [
    "deno lint",
    "# todo: renable after https://github.com/denoland/deno/issues/27364 is fixed",
    "# deno doc --lint mod.ts",
  ].join("\n"),
});

export const lintCi = step.dependsOn(checkout, setupDeno)({
  name: "lint ci",
  run: "deno run -A gagen --lint",
});

export const testDeno = step.dependsOn(checkout, setupDeno)({
  name: "Test Deno",
  run: "deno test -P",
});

export const testNode = step.dependsOn(checkout, setupDeno, setupNode)({
  name: "Test Node.js",
  run: "deno task test:node",
});
