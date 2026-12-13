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
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    offline: true,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e);
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.setDefaultTimeout(13000);
  const shot = async (name) => {
    await page.waitForTimeout(1850);
    await page.screenshot({ path: "checks/" + name + ".jpg", quality: 85 });
  };
  const open = async (folder) =>
    page.goto(pathToFileURL(resolve(folder, "index.html")).href + "#water");
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await open("dist");
  await page.getByRole("heading", { name: "Controls" }).waitFor();
  // Same seed, other strategy: the comparison line names HydraMesh.
  await page
    .getByLabel("Routing strategy")
    .selectOption({ label: "Basic reroute" });
  await page.getByText("HydraMesh:").first().waitFor();
  await page
    .getByLabel("Routing strategy")
    .selectOption({ label: "HydraMesh" });
  await click("Chaos");
  await click("Break node");
  await click("Chaos");
  await shot("controls");
  await open("share");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("heading", { name: "Controls" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Chaos" }).count(), 0);
  await shot("mobile");
  assert.equal(errors.length, 0);
  console.log(
    "Controls startup, strategy comparison and share restrictions passed",
  );
} finally {
  await browser.close();
}
