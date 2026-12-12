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
    page.goto(pathToFileURL(resolve(folder, "index.html")).href);
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await open("dist");
  await page.getByTitle("English voiceover").click();
  await page.getByText("Play story", { exact: false }).first().click();
  await page.getByTitle("Pause story").waitFor();
  await page.waitForTimeout(700);
  await page.getByTitle("Pause story").click();
  await page.getByTitle("Transcript", { exact: true }).click();
  await page.getByTitle("Close transcript").click();
  for (const s of [
    "The trench",
    "Shared risk",
    "The detour",
    "Isolation",
    "Pressure traces",
    "The evidence",
  ]) {
    await click(s);
    await shot(s.replace(" ", "-"));
  }
  await click("Enter control room");
  await click("Research Lab");
  await shot("lab");
  await page.getByLabel("Seed count").fill("2");
  await click("Run 144 trials");
  await page.getByText(/144 runs/).waitFor();
  await page
    .getByText(/Seed 1 · Scattered/)
    .first()
    .click();
  await page.getByText("Counterfactual replay").waitFor();
  await page.getByTitle("Restore judge timeline").click();
  await click("Failure Studio");
  await click("Cut gateways");
  await page.getByText("0.0%", { exact: true }).first().waitFor();
  await click("Restoration");
  await click("Rank 2 repairs");
  await click("Restore");
  await page.getByText("120 / 120 watched").waitFor();
  await click("Twin Graph");
  await shot("twin");
  await open("share");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("The evidence");
  await shot("evidence-mobile");
  await click("Explore replay");
  assert.equal(await page.getByTitle("Failure Studio").count(), 0);
  assert.equal(await page.getByTitle("Restoration").count(), 0);
  await click("Research Lab");
  await shot("mobile-lab");
  assert.equal(errors.length, 0);
  console.log(
    "Story transport, sweep, counterfactual, restore and share restrictions passed",
  );
} finally {
  await browser.close();
}
