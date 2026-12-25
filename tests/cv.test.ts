import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { codeKey, cvKey, digestCode, pdfKey, reveal, viewCv } from "../lib/cv";
import { MESSAGES } from "../lib/i18n";
import { codeSchema, cvSchema } from "../lib/schema";

const example = cvSchema.parse(JSON.parse(readFileSync("data/example.json", "utf8")));

const hiddenSpans = [...JSON.stringify(example).matchAll(/\[\[(.+?)\]\]/g)].map(
  (match) => match[1]!,
);

it("keeps every sensitive span out of a locked view", () => {
  const locked = JSON.stringify(viewCv(example, false));
  const words = hiddenSpans.filter((span) => /[a-z]{4}/i.test(span));
  expect(words.length).toBeGreaterThan(3);
  for (const span of words) expect(locked).not.toContain(span);
});

it("shows the same spans once unlocked, marked as sensitive", () => {
  const { name, contacts } = viewCv(example, true);
  expect(name).toEqual([{ kind: "text", text: "Alex Example", sensitive: true }]);
  expect(contacts[0]!.href).toBe("mailto:alex@example.com");
});

it("withholds the address of a link whose label hides a span, and only that one", () => {
  const [email, github] = viewCv(example, false).contacts;
  expect(email!.href).toBeNull();
  expect(github!.href).toBe("https://github.com/example");
});

it("measures hidden spans in ch, counting CJK characters twice", () => {
  const { headline } = viewCv({ ...example, headline: "在 [[诺丁汉 UK]] 工作" }, false);
  expect(headline).toEqual([
    { kind: "text", text: "在 ", sensitive: false },
    { kind: "hidden", width: 9 },
    { kind: "text", text: " 工作", sensitive: false },
  ]);
});

it("keeps absent roles, periods and tags absent", () => {
  const entry = { title: "Skills", role: null, period: null, links: [], points: [], tags: null };
  const view = viewCv({ ...example, sections: [{ title: "Skills", entries: [entry] }] }, false);
  expect(view.sections[0]!.entries[0]).toMatchObject({ role: null, period: null, tags: null });
});

it("removes only the markers when revealing a source string", () => {
  expect(reveal("[[3]] years of [[developer tooling]].")).toBe("3 years of developer tooling.");
});

it("digests a code without its surrounding space", async () => {
  const digest = await digestCode("open-sesame");
  expect(digest).toMatch(/^[0-9a-f]{64}$/);
  expect(await digestCode("  open-sesame\n")).toBe(digest);
});

it("names KV keys by version and locale", () => {
  expect([cvKey("job", "en"), pdfKey("grad", "zh"), codeKey("grad")]).toEqual([
    "cv:job:en",
    "pdf:grad:zh",
    "code:grad",
  ]);
});

it("rejects short codes and malformed CVs", () => {
  expect(codeSchema.safeParse(" 12345 ").success).toBe(false);
  expect(
    cvSchema.safeParse({ ...example, contacts: [{ label: "Site", href: "nope" }] }).success,
  ).toBe(false);
});

it("translates every message", () => {
  expect(Object.keys(MESSAGES.zh)).toEqual(Object.keys(MESSAGES.en));
  for (const { unlockedAs } of Object.values(MESSAGES)) {
    expect(unlockedAs("grad")).not.toBe(unlockedAs("job"));
  }
});
