// Client bundle for the space.
//
// Inside the Muse (말랑이) artifact runtime, bundling is owned by the host SDK
// (`@hatch/space-sdk/build`, see the SDK for the canonical Bun.build()
// configuration: entrypoint, outdir, NODE_ENV define, asset naming, tailwind
// plugin). That package exists only in the sandbox, so this script falls back
// to an equivalent Bun.build() run when it cannot be imported — a plain clone,
// another AI's machine or CI can then `bun install && bun run build:client`.
//
// Force a path explicitly with:
//   PORTABLE_CLIENT_BUILD=1 bun ./client/build.mjs   (portable build only)
//   HOST_SDK_BUILD=1        bun ./client/build.mjs   (fail if the SDK is absent)

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const clientDir = path.join(root, "client");
const outDir = path.join(clientDir, "dist");

const forcePortable = process.env.PORTABLE_CLIENT_BUILD === "1";
const forceSdk = process.env.HOST_SDK_BUILD === "1";

async function buildWithHostSdk() {
  const sdk = await import("@hatch/space-sdk/build");
  await sdk.buildClient();
}

async function buildPortable() {
  const { default: tailwind } = await import("bun-plugin-tailwind");

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const result = await Bun.build({
    entrypoints: [path.join(clientDir, "src/main.tsx")],
    outdir: outDir,
    target: "browser",
    format: "esm",
    splitting: false,
    minify: true,
    sourcemap: "linked",
    naming: "[name].[ext]",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [tailwind],
  });

  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("portable client build failed");
  }

  // Standalone page for the bundle, so the result can be opened from any
  // static file server instead of the host runtime.
  const html = await readFile(path.join(clientDir, "index.html"), "utf8");
  const page = html
    .replace(
      /<script src="\.\/src\/main\.tsx" type="module"><\/script>/,
      '<script src="./main.js" type="module"></script>',
    )
    .replace(
      "    <title>",
      '    <link rel="stylesheet" href="./main.css" />\n    <title>',
    );

  await writeFile(path.join(outDir, "index.html"), page);
  console.log(`portable client build → ${path.relative(root, outDir)}/index.html`);
}

if (forcePortable) {
  await buildPortable();
} else {
  try {
    await buildWithHostSdk();
  } catch (error) {
    if (forceSdk) throw error;
    console.warn("host SDK build unavailable, falling back to the portable build");
    await buildPortable();
  }
}
