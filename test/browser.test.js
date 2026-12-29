import { chromium } from "playwright";
import { serve } from "../app.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
test("reader, notes, revisions and PDF", async (t) => {
  const tmp = fs.mkdtempSync(os.tmpdir() + "/browser-");
  process.env.REVIEW_HOME = tmp + "/.db";
  fs.copyFileSync("examples/Welcome.md", tmp + "/Welcome.md");
  fs.writeFileSync(tmp + "/book.txt", "Story text");
  fs.writeFileSync(
    tmp + "/site.html",
    "<h1>Website</h1><script>throw Error()</script>",
  );
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1360, height: 830 },
  });
  await page.setContent("<p>Printed draft</p>");
  await page.pdf({ path: tmp + "/z.pdf" });
  const { url, server } = await serve(tmp, undefined, async (q) => ({
    answer: q.prompt.includes("One entry per id")
      ? JSON.stringify({
          edits: JSON.parse(q.prompt.split("\n").at(-1)).map((j) => ({
            id: j.id,
            replacement: "Revised story",
            summary: "Simplified wording",
          })),
        })
      : "It was a bright blue evening.",
  }));
  t.after(async () => {
    await browser.close();
    server.close();
    fs.rmSync(tmp, { recursive: true });
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.setDefaultTimeout(9000);
  assert.equal(
    (await fetch(url.split("#")[0] + "api", { method: "POST" })).status,
    403,
  );
  await page.goto(url);
  await page.waitForSelector("article h1");
  await page
    .frameLocator("iframe")
    .locator("svg")
    .waitFor({ state: "attached" });
  async function select(selector) {
    await page
      .locator(selector)
      .first()
      .evaluate((p) => {
        let r = new Range();
        r.selectNodeContents(p);
        getSelection().removeAllRanges();
        getSelection().addRange(r);
      });
    await page.click("#add");
  }
  await select("article p");
  await page.fill("#comment", "Make this more vivid.");
  await page.click("#save");
  await page.waitForSelector(".card");
  await page.reload();
  await page.locator(".card p").getByText("Make this more vivid.").waitFor();
  await page.click("#ai");
  await page.selectOption("#provider", "codex");
  await page.getByText("Include 1 open notes").click();
  await page.getByText("Use a chat app without a key").click();
  assert.ok(
    (await page.locator("#instruction").inputValue()).includes("more vivid"),
  );
  await page
    .getByPlaceholder("Paste the AI response here")
    .fill("A manual critique");
  await page.getByText("Preview pasted response").click();
  assert.equal(
    await page.locator("#content textarea").inputValue(),
    "A manual critique",
  );
  await page.click("#close");
  await page.getByText("Reply", { exact: true }).click();
  await page.fill("#comment", "Add a color");
  await page.click("#save");
  await page.getByText("Add a color").waitFor();
  await page.click(".card summary");
  await page.waitForSelector(".card:not([open])");
  await page.click(".card summary");
  await page.click(".card .row button:last-child");
  assert.equal(await page.inputValue("#task"), "Reply");
  await page.getByRole("button", { name: "Send request" }).click();
  await page
    .locator(".agent p")
    .getByText("It was a bright blue evening.")
    .waitFor();
  assert.match(
    fs.readFileSync(tmp + "/Welcome.md", "utf8"),
    /On a clear evening/,
  );
  await page.click("#theme");
  await page.reload();
  await page.waitForSelector("html.dark .agent p");
  await page.click("#theme");
  if (process.env.REVIEW_SHOT)
    await page.screenshot({ path: process.env.REVIEW_SHOT });
  await page.getByText("Resolve", { exact: true }).click();
  await page.locator(".card:not([open]) > summary").click();
  await page.getByText("Reopen", { exact: true }).click();
  fs.appendFileSync(tmp + "/Welcome.md", "\nAnother sentence");
  await page.click("#reload");
  await page.getByText("Another sentence").waitFor();
  await page.click("#history");
  await page.waitForSelector("ins");
  await page.getByText("Side by side").click();
  await page.waitForSelector(".comparison ins");
  assert.equal(await page.locator(".comparison pre").count(), 2);
  await page.click("#close");
  await page.getByRole("button", { name: "Suggest edit" }).click();
  await page.getByRole("button", { name: "Send request" }).click();
  await page.getByText("Copy this suggestion.", { exact: false }).waitFor();
  await page.click("#close");
  await select("article p");
  await page.fill("#comment", "Try again");
  await page.click("#save");
  await page.locator(".card p").getByText("Try again").waitFor();
  await page
    .locator(".card")
    .filter({ hasText: "Try again" })
    .getByRole("button", { name: "Suggest edit" })
    .click();
  await page.getByRole("button", { name: "Send request" }).click();
  await page.getByText("Apply to file").waitFor();
  assert.ok(
    !fs.readFileSync(tmp + "/Welcome.md", "utf8").includes("bright blue"),
  );
  page.on("dialog", (dlg) => dlg.accept());
  await page.getByText("Apply to file").click();
  await page
    .locator("article")
    .getByText("It was a bright blue evening.")
    .waitFor();
  await page.click("#history");
  await page.getByText("Restore selected version").click();
  await page
    .locator("article")
    .getByText("On a clear evening", { exact: false })
    .waitFor();
  await page.reload();
  await page.waitForSelector("article td");
  await select("article td");
  await page.fill("#comment", "Add one row");
  await page.click("#save");
  await page.locator(".card p").getByText("Add one row").waitFor();
  await page
    .locator(".card")
    .filter({ hasText: "Add one row" })
    .getByText("Suggest edit")
    .click();
  assert.equal(await page.locator("#provider").inputValue(), "codex");
  assert.match(
    await page.locator("#content details pre").textContent(),
    /Location \| A familiar landmark/,
  );
  await page.click("#close");
  await page.click("#library");
  await page.getByText("site.html").click();
  await page.waitForSelector('article h1:text("Website")');
  await page.getByText("book.txt").click();
  await page.waitForSelector(".plain");
  await select(".plain");
  await page.fill("#comment", "Improve this");
  await page.click("#save");
  await page.click("#fix");
  await page.locator("article").getByText("Revised story").waitFor();
  await page
    .locator(".card:not([open]) > summary")
    .getByText("Simplified wording")
    .waitFor();
  assert.equal(await page.locator("dialog[open]").count(), 0);
  await page.reload();
  await page.locator(".card:not([open]) > summary").click();
  await page.locator(".card ins").getByText("Revised story").waitFor();
  await page.getByText("Reopen", { exact: true }).click();
  await page.waitForSelector("#fix");
  await page.getByText("z.pdf").click();
  await page.waitForSelector(".sheet canvas");
  await select(".sheet .textLayer span");
  await page.fill("#comment", "PDF note");
  await page.click("#save");
  await page.locator(".card p").getByText("PDF note").waitFor();
  assert.deepEqual(errors, []);
});

test("a separate browser receives the active file once without sharing the session URL", async (t) => {
  const tmp = fs.mkdtempSync(os.tmpdir() + "/handoff-");
  process.env.REVIEW_HOME = tmp + "/.db";
  fs.writeFileSync(tmp + "/a.md", "# First");
  fs.writeFileSync(tmp + "/b.md", "# Second");
  let link;
  const { url, server } = await serve(
    tmp,
    undefined,
    undefined,
    async (dest) => {
      link = dest;
    },
  );
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    server.close();
    fs.rmSync(tmp, { recursive: true });
  });
  const first = await browser.newPage(),
    second = await browser.newPage();
  first.setDefaultTimeout(5000);
  second.setDefaultTimeout(5000);
  await first.goto(url);
  await first.click("#library");
  await first.getByText("b.md", { exact: true }).click();
  await first.getByRole("heading", { name: "Second" }).waitFor();
  await second.goto(first.url());
  await second.getByText("This tab isn’t connected").waitFor();
  await first.getByText("Open in browser").click();
  await first
    .getByText("Sent to your default browser.", { exact: false })
    .waitFor();
  assert.ok(
    link.includes("#connect=") && !link.includes(new URL(url).hash.slice(1)),
  );
  await second.goto(link);
  await second.reload();
  await second.getByRole("heading", { name: "Second" }).waitFor();
  assert.equal(new URL(second.url()).hash, "");
  await second.reload();
  await second.getByRole("heading", { name: "Second" }).waitFor();
  const third = await browser.newPage();
  await third.goto(link);
  await third.getByText("This tab isn’t connected").waitFor({ timeout: 5000 });
});
