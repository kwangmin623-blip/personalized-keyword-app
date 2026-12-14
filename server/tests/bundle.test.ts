import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { KEYWORD_POOL } from "../src/keywords/data";

const root = resolve(import.meta.dir, "../..");

describe("화면 번들", () => {
  test("유료 키워드 풀이 화면 코드에 들어가지 않는다", async () => {
    const build = Bun.spawnSync(["bun", "./client/build.mjs"], { cwd: root, stdout: "ignore", stderr: "pipe" });
    expect(build.exitCode).toBe(0);
    const dir = join(root, "client/dist/assets");
    const js = readdirSync(dir).filter((f) => f.endsWith(".js")).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
    const catalog = readFileSync(join(root, "shared/catalog.ts"), "utf8");
    const leaked = KEYWORD_POOL.filter((k) => !catalog.includes(k.kw) && js.includes(k.kw)).map((k) => k.kw);
    expect(leaked).toEqual([]);
    const why = KEYWORD_POOL.filter((k) => js.includes(k.why)).map((k) => k.kw);
    expect(why).toEqual([]);
  }, 60_000);
});
