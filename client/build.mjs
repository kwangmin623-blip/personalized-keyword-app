// 화면 빌드: 자바스크립트는 Bun.build, CSS는 Tailwind CLI로 만들고
// 해시가 붙은 파일 이름으로 client/dist/index.html을 씁니다.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const dist = join(root, "client/dist");
const assets = join(dist, "assets");
rmSync(dist, { recursive: true, force: true });
mkdirSync(assets, { recursive: true });

const js = await Bun.build({
  entrypoints: [join(root, "client/src/main.tsx")],
  outdir: assets,
  naming: "[name]-[hash].[ext]",
  target: "browser",
  minify: true,
  sourcemap: "none",
  define: { "process.env.NODE_ENV": '"production"' },
});
if (!js.success) {
  for (const log of js.logs) console.error(log);
  process.exit(1);
}
const jsFile = js.outputs.find((o) => o.kind === "entry-point")?.path.split("/").pop();

const tmpCss = join(dist, "app.css");
const tw = Bun.spawnSync(
  [join(root, "node_modules/.bin/tailwindcss"), "-i", join(root, "client/src/theme.css"), "-o", tmpCss, "--minify"],
  { cwd: root, stdout: "inherit", stderr: "inherit" },
);
if (tw.exitCode !== 0) process.exit(tw.exitCode ?? 1);
const css = readFileSync(tmpCss);
rmSync(tmpCss);
const cssFile = `app-${createHash("sha256").update(css).digest("hex").slice(0, 10)}.css`;
writeFileSync(join(assets, cssFile), css);

const html = readFileSync(join(root, "client/index.html"), "utf8")
  .replace("<!-- CSS -->", `<link rel="stylesheet" href="/assets/${cssFile}" />`)
  .replace("<!-- JS -->", `<script type="module" src="/assets/${jsFile}"></script>`);
writeFileSync(join(dist, "index.html"), html);
console.log(`client/dist 빌드 완료: ${jsFile}, ${cssFile}`);
