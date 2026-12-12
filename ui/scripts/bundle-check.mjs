import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
for (const dir of ["dist", "share"]) {
  const html = readFileSync(dir + "/index.html", "utf8");
  assert.equal(html.includes("new Worker("), dir === "dist");
  assert.equal(html.includes("self.onmessage="), dir === "dist");
  assert.ok(!/<script[^>]*\ssrc=|<link[^>]+stylesheet/i.test(html));
  assert.equal((html.match(/data:audio\/mpeg/g) || []).length, 0);
  console.log(
    dir,
    html.length,
    "characters, self-contained with correct worker boundary",
  );
}
