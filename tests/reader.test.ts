import { Hono, type Context } from "hono";
import { afterAll, beforeAll, beforeEach, expect, it } from "vite-plus/test";
import { kv } from "void/kv";
import { createTestEnv, type TestEnv } from "void/testing";
import { codeKey, digestCode } from "../lib/cv";
import { access, cookieOptions, preferences, versionFor } from "../lib/reader";

let t: TestEnv;
beforeAll(async () => {
  t = await createTestEnv();
});
beforeEach(() => t.reset());
afterAll(() => t.dispose());

async function read<T>(headers: Record<string, string>, reader: (c: Context) => T | Promise<T>) {
  const app = new Hono().get("/", async (c) => c.json(await reader(c)));
  return (await app.request("/", { headers })).json();
}

it.each([
  ["zh-CN,zh;q=0.9,en;q=0.8", "zh"],
  ["en-GB,en;q=0.9,zh;q=0.8", "en"],
  ["fr", "en"],
])("reads the locale from Accept-Language %s", async (header, locale) => {
  expect(await read({ "Accept-Language": header }, preferences)).toEqual({
    locale,
    theme: "system",
  });
});

it("prefers saved choices and ignores invalid ones", async () => {
  const chosen = { "Accept-Language": "zh", Cookie: "cv_locale=en; cv_theme=dark" };
  expect(await read(chosen, preferences)).toEqual({ locale: "en", theme: "dark" });
  const invalid = { "Accept-Language": "zh", Cookie: "cv_locale=fr; cv_theme=blue" };
  expect(await read(invalid, preferences)).toEqual({ locale: "zh", theme: "system" });
});

it("sends cookies over HTTPS only outside local development", async () => {
  const app = new Hono().get("/", (c) => c.json(cookieOptions(c, 60)));
  const options = async (url: string) => (await app.request(url)).json();
  expect(await options("https://cv.example/")).toMatchObject({ httpOnly: true, secure: true });
  expect(await options("http://localhost/")).toMatchObject({ httpOnly: true, secure: false });
});

it("matches a code to its version until the code changes", async () => {
  const digest = await digestCode("graduate-code");
  await t.run(() => kv.put(codeKey("grad"), digest));
  expect(await t.run(() => versionFor(digest))).toBe("grad");
  const replacement = await digestCode("another-code");
  await t.run(() => kv.put(codeKey("grad"), replacement));
  expect(await t.run(() => versionFor(digest))).toBeNull();
});

it("grants nothing without a well-formed access cookie", async () => {
  expect(await read({}, access)).toBeNull();
  expect(await read({ Cookie: "cv_access=not-a-digest" }, access)).toBeNull();
});
