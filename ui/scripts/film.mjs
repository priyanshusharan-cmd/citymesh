// Render an offline backup from the actual chapter player in Chrome.
// Capture wall-clock frame durations and align the original narration files.
import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
const chapters = JSON.parse(readFileSync("src/chapters.json", "utf8"));
const folder = "checks/film";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const frames = [],
  offsets = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    offline: true,
  });
  await page.goto(pathToFileURL(resolve("dist/index.html")).href);
  await page.waitForTimeout(1500);
  const client = await page.context().newCDPSession(page);
  let start = performance.now();
  client.on("Page.screencastFrame", async ({ data, sessionId }) => {
    const file = frames.length + ".jpg";
    frames.push({ file, t: (performance.now() - start) / 1000 });
    writeFileSync(folder + "/" + file, Buffer.from(data, "base64"));
    await client.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await page.exposeFunction("markChapter", (i) => {
    if (offsets[i] === undefined) {
      offsets[i] = (performance.now() - start) / 1000;
      console.log("Chapter", i + 1, offsets[i]);
    }
  });
  await page.evaluate(() => {
    let last = "";
    new MutationObserver(() => {
      const node = document.querySelector(".film:not(.opening)");
      if (node && node.className !== last) {
        last = node.className;
        window.markChapter(Number(last.match(/scene(\d+)/)[1]));
      }
    }).observe(document.querySelector("#root"), {
      subtree: true,
      attributes: true,
      childList: true,
    });
  });
  await client.send("Page.startScreencast", {
    format: "jpeg",
    quality: 90,
    maxWidth: 1280,
    maxHeight: 720,
    everyNthFrame: 1,
  });
  await page.getByText("Play story", { exact: false }).first().click();
  await page
    .getByText("What would", { exact: true })
    .waitFor({ timeout: 145000 });
  await page.waitForTimeout(10250);
  await client.send("Page.stopScreencast");
} finally {
  await browser.close();
}
if (offsets.length !== chapters.length || frames.length < 150)
  throw Error("Incomplete chapter recording");
writeFileSync(
  folder + "/list.txt",
  frames
    .map(
      (f, i) =>
        "file '" +
        f.file +
        "'\nduration " +
        ((frames[i + 1]?.t ?? f.t + 0.1) - f.t).toFixed(4),
    )
    .join("\n"),
);
writeFileSync(folder + "/offsets.json", JSON.stringify(offsets));
const filters = offsets.map(
  (s, i) =>
    "[" +
    (i + 1) +
    ":a]adelay=" +
    Math.round(1000 * (s - frames[0].t)) +
    ":all=1[a" +
    i +
    "]",
);
const mix =
  offsets.map((s, i) => "[a" + i + "]").join("") +
  "amix=inputs=" +
  offsets.length +
  ":normalize=0,apad[voice]";
const ff = spawnSync(
  "ffmpeg",
  [
    "-loglevel",
    "error",
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    folder + "/list.txt",
    ...offsets.flatMap((s, i) => ["-i", "src/narration/" + i + ".mp3"]),
    "-filter_complex",
    [...filters, mix].join(";"),
    "-map",
    "0:v",
    "-map",
    "[voice]",
    "-shortest",
    "-vf",
    "fps=25,format=yuv420p",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-c:a",
    "aac",
    "-movflags",
    "+faststart",
    "HydraMesh-story.mp4",
  ],
  { stdio: "inherit" },
);
if (ff.status !== 0) throw Error("Video encoding failed");
console.log(frames.length, "frames recorded");
