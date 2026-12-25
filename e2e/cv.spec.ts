import { readFileSync } from "node:fs";
import { expect, test as base } from "@playwright/test";
import { createTestApp } from "void/testing";
import { codeKey, cvKey, digestCode, pdfKey } from "../lib/cv.ts";

const CODE = "open-sesame";
const example = readFileSync("data/example.json", "utf8");

const test = base.extend<{ cv: { url: URL; kv: KVNamespace } }>({
  cv: async ({}, use) => {
    const app = await createTestApp();
    const kv = app.env.KV as KVNamespace;
    for (const locale of ["en", "zh"] as const) await kv.put(cvKey("job", locale), example);
    await kv.put(
      pdfKey("job", "en"),
      JSON.stringify({ filename: "Alex Example.pdf", base64: btoa("%PDF-1.7") }),
    );
    await kv.put(codeKey("job"), JSON.stringify(await digestCode(CODE)));
    await use({ url: app.url, kv });
    await app.dispose();
  },
  baseURL: async ({ cv }, use) => use(cv.url.origin),
});

test("a locked reader never receives the hidden text or the PDF", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toContain("Software Engineer");
  for (const hidden of ["Alex Example", "alex@example.com", "Example University"]) {
    expect(html).not.toContain(hidden);
  }
  expect((await request.get("/pdf")).status()).toBe(404);
});

test("a code unlocks the CV and its PDF, and hiding locks both again", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const code = page.getByLabel("Access code");
  await code.fill("wrong-code");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("alert")).toHaveText("That code doesn't unlock this CV.");

  await code.fill(CODE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Alex Example" })).toBeVisible();
  await expect(page.getByRole("link", { name: "alex@example.com" })).toBeVisible();
  const pdf = await page.request.get("/pdf");
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect(pdf.headers()["content-disposition"]).toContain("Alex%20Example.pdf");

  await page.getByRole("button", { name: "Hide details" }).click();
  await expect(code).toBeVisible();
  expect((await page.request.get("/pdf")).status()).toBe(404);
});

test("changing the code signs out readers who used the old one", async ({ page, cv }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByLabel("Access code").fill(CODE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("Full CV for job applications")).toBeVisible();
  await cv.kv.put(codeKey("job"), JSON.stringify(await digestCode("a-new-code")));
  await page.reload();
  await expect(page.getByLabel("Access code")).toBeVisible();
});

test("language and theme choices survive a reload", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(page.locator(".theme")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "中文" }).click();
  await expect(page.locator(".theme")).toHaveAttribute("lang", "zh");
  await expect(page).toHaveTitle("简历");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.locator(".theme")).toHaveAttribute("data-theme", "dark");
});
