import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync("checks", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    offline: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(7000);
  await page.goto(pathToFileURL(resolve("dist/index.html")).href);
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.getByRole("heading", { name: "Control Room" }).waitFor();
  await page.waitForTimeout(1850);
  const target = async () => {
    await page.mouse.move(557, 362);
    await page.mouse.click(557, 362);
  };
  await click("Break");
  await target();
  await page
    .getByText("1 nodes offline")
    .or(page.getByText("1 node offline"))
    .waitFor();
  await page.waitForTimeout(1100);
  await page.screenshot({ path: "checks/live.jpg", quality: 90 });
  await click("Undo last event");
  await page.getByText("Network online").waitFor();
  await page.waitForTimeout(1700);
  await click("Leak");
  await target();
  await page
    .locator("button.report")
    .filter({ hasText: /Direct.*S036/ })
    .waitFor();
  await click("Undo last event");
  await click("Failure Studio");
  await page.getByText("Draw outage region").click();
  await page.waitForTimeout(1800);
  await page.mouse.move(460, 236);
  await page.mouse.down();
  await page.mouse.move(820, 520, { steps: 8 });
  await page.mouse.up();
  await page.getByText(/Restore all/).click();
  await click("Control Room");
  await page.getByText("Network online").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Live node cut, undo, leak, drag selection and restoration passed.",
  );
} finally {
  await browser.close();
}
