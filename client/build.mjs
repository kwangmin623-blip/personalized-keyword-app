// Client bundle for the space.
//
// Two bundling paths:
//   - portable build (default): the `Bun.build()` configuration below, written
//     to `client/dist/` together with a standalone `index.html`, so a plain
//     clone, another AI's machine or CI can run `bun install && bun run
//     build:client` with no host SDK present.
//   - host SDK build: `@hatch/space-sdk/build`, which owns bundling inside the
//     Muse (말랑이) artifact builder (entrypoint, outdir, NODE_ENV define, asset
//     naming, tailwind plugin).
//
// The host build is opt-in on purpose. Two flags select it, and they mean the
// same thing:
//   - `HOST_SDK_BUILD=1` — set by hand when running a build inside the Muse
//     sandbox;
//   - `HATCH_SPACES_BUILD_DRIVER=1` — set by the Muse artifact builder itself,
//     so the host build is taken without anyone typing a flag.
// Opt-in matters because:
//   - outside the artifact builder the SDK's manual-build guard can terminate
//     the process, so it is not something a normal `bun run build:client`
//     should run into;
//   - an automatic fallback on any failure used to hide real bundling errors.
//     A missing SDK is not a build result to paper over either — the forced
//     path says so plainly and points at the portable build.
//
//   bun run build:client                            (portable build)
//   PORTABLE_CLIENT_BUILD=1 bun ./client/build.mjs  (same, named explicitly)
//   HOST_SDK_BUILD=1        bun ./client/build.mjs  (host SDK builder; no fallback)
//   HATCH_SPACES_BUILD_DRIVER=1 bun ./client/build.mjs (same host builder; artifact-builder flag)

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const clientDir = path.join(root, "client");
const outDir = path.join(clientDir, "dist");

const forcePortable = process.env.PORTABLE_CLIENT_BUILD === "1";
const forceSdk = process.env.HOST_SDK_BUILD === "1";
/** Set by the Muse artifact builder when it wants the host SDK bundler. */
const artifactDriver = process.env.HATCH_SPACES_BUILD_DRIVER === "1";
const useHostSdk = forceSdk || artifactDriver;

/** True only when the SDK package itself is absent, not when it fails to build. */
function isMissingModule(error) {
  const code = error?.code;
  if (code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND") return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /cannot find (module|package)|could not resolve/i.test(message);
}

async function buildWithHostSdk() {
  let sdk;
  try {
    sdk = await import("@hatch/space-sdk/build");
  } catch (error) {
    if (isMissingModule(error)) {
      throw new Error(
        [
          "@hatch/space-sdk/build is not installed in this environment.",
          "It only ships inside the Muse artifact builder. Run `bun run build:client`",
          "(portable build) or `PORTABLE_CLIENT_BUILD=1 bun ./client/build.mjs` instead.",
        ].join(" "),
        { cause: error },
      );
    }
    throw error;
  }

  // Errors from the SDK's own bundler are reported as they are: no fallback.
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

if (forcePortable && useHostSdk) {
  const hostFlag = forceSdk
    ? "HOST_SDK_BUILD=1"
    : "HATCH_SPACES_BUILD_DRIVER=1";
  throw new Error(
    `PORTABLE_CLIENT_BUILD=1 and ${hostFlag} ask for different bundlers. Pick one.`,
  );
}

if (useHostSdk) {
  await buildWithHostSdk();
} else {
  // Default, and also the explicit PORTABLE_CLIENT_BUILD=1 path.
  await buildPortable();
}
