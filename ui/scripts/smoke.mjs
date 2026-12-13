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
    page.goto(pathToFileURL(resolve(folder, "index.html")).href);
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  // Extra panels now open from the "More tools" popover in the Controls panel.
  const panel = async (name) => {
    await click("More tools");
    await click(name);
  };
  await open("dist");
  await page.getByRole("heading", { name: "Controls" }).waitFor();
  await screen("room");
  await panel("Failure Studio");
  await click("Isolate + leak");
  await page.getByText("Isolation", { exact: false }).last().waitFor();
  await panel("Investigation");
  await page.getByText("Received evidence").waitFor();
  await screen("evidence");
  await panel("Restoration");
  await page.getByText(/Rank .*repairs/).click();
  await page.getByText("Restore", { exact: true }).first().waitFor();
  await panel("Algorithm Arena");
  await screen("arena");
  await open("share");
  await page.setViewportSize({ width: 390, height: 844 });
  await screen("mobile");
  assert.equal(errors.length, 0);
  console.log("Offline worker, renderer and replay smoke checks passed.");
} finally {
  await browser.close();
}
