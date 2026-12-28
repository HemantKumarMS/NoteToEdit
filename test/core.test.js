import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { Workspace, render } from "../workspace.js";
export function fixture(t) {
  const tmp = fs.mkdtempSync(os.tmpdir() + "/review-"),
    d = tmp + "/docs";
  fs.mkdirSync(d);
  fs.writeFileSync(d + "/a.md", "# Hello\n\nOne line");
  fs.writeFileSync(d + "/b.txt", "More");
  const w = new Workspace(d, tmp + "/db");
  t.after(() => {
    w.close();
    fs.rmSync(tmp, { recursive: true });
  });
  return { d, w, tmp };
}
test("restart, agent handoff, conflict and snapshot", (t) => {
  const { w, d, tmp } = fixture(t);
  let a = w.read("a.md");
  let n = w.update({
    file: a.name,
    rev: a.rev,
    quote: "One line",
    text: "Fix",
  });
  const cli = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, ["cli.js", d, ...args], {
        env: { ...process.env, REVIEW_HOME: tmp + "/db" },
      }),
    );
  assert.equal(cli("list")[0].id, n.id);
  fs.writeFileSync(d + "/a.md", "Revised");
  let r = cli("changed", n.id, "1", "Updated");
  assert.equal(r.status, "review");
  assert.throws(() => w.update({ ...n, action: "resolve" }), /Another edit/);
  assert.equal(w.snapshot("a.md", a.history[0].id), a.source);
  assert.equal(w.read("a.md").history.length, 2);
  r = w.update({ ...r, action: "resolve" });
  assert.equal(cli("list").length, 0);
  assert.equal(w.update({ ...r, action: "reopen" }).status, "open");
});
test("workspace confines reads, sanitizes input", (t) => {
  const { w, d, tmp } = fixture(t);
  fs.symlinkSync(d + "/b.txt", d + "/link.txt");
  assert.deepEqual(w.files(), ["a.md", "b.txt"]);
  for (let name of ["link.txt", "../a.md", "/tmp/a.md"])
    assert.throws(() => w.read(name));
  assert.equal(
    render(
      "a.html",
      '<script>alert(1)</script><p onclick="x">Safe</p><img src="https://x">',
    ),
    "<p>Safe</p>",
  );
  let s = new Workspace(d + "/b.txt", tmp + "/db");
  assert.throws(() => s.read("a.md"));
  s.close();
});
import { locate } from "../public/anchor.js";
test("ambiguous anchors require manual review", () => {
  const t = {
    offset: 7,
    quote: "hello",
    before: "title: ",
    after: " here",
    rev: "a",
  };
  assert.equal(locate(t, "title: hello here", "a"), 7);
  assert.equal(locate(t, "new title: hello here", "b"), 11);
  assert.equal(locate(t, "title: hello here title: hello here", "b"), -1);
  assert.equal(locate(t, "hello changed", "b"), -1);
});
