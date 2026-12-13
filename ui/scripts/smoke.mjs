import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync("checks", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    offline: true,
  });
  const page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  page.setDefaultTimeout(7000);
  const screen = async (name) => {
    await page.waitForTimeout(1450);
    await page.screenshot({ path: "checks/" + name + ".jpg", quality: 86 });
  };
  const open = async (folder) =>
    page.goto(pathToFileURL(resolve(folder, "index.html")).href + "#water");
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await open("dist");
  await page.getByRole("heading", { name: "Controls" }).waitFor();
  await screen("room");
  // Step through the judge incident from the panel's timeline.
  await page.getByRole("button", { name: /^Isolation/ }).click();
  await page
    .getByText(/nodes? offline/)
    .first()
    .waitFor();
  await screen("isolation");
  await page.getByRole("button", { name: /^Repair\s*30/ }).click();
  await page.getByText("Network online").waitFor();
  await click("Recent events");
  await page.getByText("Restore", { exact: true }).first().waitFor();
  await screen("events");
  await open("share");
  await page.setViewportSize({ width: 390, height: 844 });
  await screen("mobile");
  assert.equal(errors.length, 0);
  console.log("Offline worker, renderer and replay smoke checks passed.");
} finally {
  await browser.close();
}
