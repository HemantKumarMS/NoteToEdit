import { change } from "../edit.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { Workspace } from "../workspace.js";
import { fixAll, versions } from "../batch.js";
import { parseDocument, DomUtils } from "htmlparser2";
function setup(t, source, quotes) {
  let dir = fs.mkdtempSync(os.tmpdir() + "/notetoedit-batch-");
  let file = "guide.md",
    path = dir + "/" + file;
  fs.writeFileSync(path, source);
  const w = new Workspace(dir, dir + "/.test");
  t.after(() => {
    w.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let doc = w.read(file),
    text = DomUtils.textContent(parseDocument(doc.html));
  let notes = quotes.map((quote) =>
    w.update({
      file,
      rev: doc.rev,
      quote,
      offset: text.indexOf(quote),
      text: "Revise this",
    }),
  );
  return {
    path,
    file,
    w,
    notes,
    q: { file, rev: doc.rev, versions: versions(w.read(file)) },
  };
}
const reply = (edits) => ({ answer: JSON.stringify({ edits }) });
test("one call applies two changes, records summaries, skips ambiguous feedback and preserves the history", async (t) => {
  const initial = "Alpha beta.\n\nGamma.\n\nMaybe.";
  const { w, file, path, notes, q } = setup(t, initial, [
    "Alpha",
    "Gamma",
    "Maybe",
  ]);
  let calls = 0;
  const report = await fixAll(w, q, async ({ provider, prompt }) => {
    calls++;
    assert.equal(provider, "codex");
    assert.ok(!prompt.includes("beta"));
    return reply(
      notes.map(({ id }, i) => ({
        id,
        replacement: ["First", "Last", null][i],
        summary: ["Fixed start", "Fixed end", "Please clarify"][i],
      })),
    );
  });
  assert.equal(calls, 1);
  assert.equal(report.fixed, 2);
  assert.equal(report.skipped[0].reason, "Please clarify");
  assert.equal(fs.readFileSync(path, "utf8"), "First beta.\n\nLast.\n\nMaybe.");
  const doc = w.read(file);
  assert.deepEqual(
    doc.threads.map((n) => n.status),
    ["resolved", "resolved", "open"],
  );
  assert.equal(doc.threads[0].messages.at(-1).text, "Fixed start");
  assert.equal(doc.threads[0].original.quote, "Alpha");
  assert.equal(doc.threads[2].rev, doc.rev);
  assert.equal(w.snapshot(file, doc.history[1].id), initial);
  assert.equal(
    w.update({ ...doc.threads[0], action: "reopen" }).status,
    "open",
  );
});
test("changed files or comments invalidate an in-flight request", async (t) => {
  for (let target of ["file", "note"]) {
    const { w, path, notes, q, file } = setup(t, "Intro", ["Intro"]);
    await assert.rejects(
      fixAll(w, q, async () => {
        if (target === "file") fs.writeFileSync(path, "Outside edit");
        else w.update({ ...notes[0], action: "reply", text: "Wait" });
        return reply([
          { id: notes[0].id, replacement: "Changed", summary: "Done" },
        ]);
      }),
      /changed/,
    );
    assert.equal(w.list(file)[0].status, "open");
    assert.equal(
      fs.readFileSync(path, "utf8"),
      target === "file" ? "Outside edit" : "Intro",
    );
  }
});
test("duplicate and overlapping targets stay open without a model request", async (t) => {
  let { w, q } = setup(t, "Repeat Repeat unique word", [
    "Repeat",
    "unique word",
    "unique",
  ]);
  let report = await fixAll(w, q, async () =>
    assert.fail("must not call agent"),
  );
  assert.equal(report.skipped.length, 3);
});
test("a numbered table note appends a complete row without changing the prior row", async (t) => {
  const row = "| 4 | Desktop |",
    next = "| 5 | Release |";
  const { w, path, q, notes } = setup(
    t,
    "| Phase | Task |\n|---|---|\n" + row + "\n",
    ["4"],
  );
  const suggest =
    (replacement) =>
    async ({ prompt }) => {
      assert.ok(prompt.includes(row));
      return reply([
        { id: notes[0].id, summary: "Added release", replacement },
      ]);
    };
  assert.equal((await fixAll(w, q, suggest("5"))).fixed, 0);
  assert.equal((await fixAll(w, q, suggest(row + "\n" + next))).fixed, 1);
  assert.ok(fs.readFileSync(path, "utf8").endsWith(row + "\n" + next + "\n"));
});
test("malformed and duplicate model responses never resolve a comment", async (t) => {
  const { w, path, q, notes } = setup(t, "Alpha", ["Alpha"]);
  await assert.rejects(
    fixAll(w, q, async () => ({ answer: "no" })),
    /Nothing changed/,
  );
  const edit = { id: notes[0].id, replacement: "Changed", summary: "Done" };
  const result = await fixAll(w, q, async () => reply([edit, edit]));
  assert.equal(result.fixed, 0);
  assert.equal(fs.readFileSync(path, "utf8"), "Alpha");
});

test("restoring the pre-batch version reopens the corresponding notes", async (t) => {
  const { w, notes, q, file } = setup(t, "First draft", ["First"]);
  await fixAll(w, q, async () =>
    reply([
      { id: notes[0].id, replacement: "Edited", summary: "Revised opening" },
    ]),
  );
  const doc = w.read(file);
  const restored = change(w, {
    file,
    op: "restore",
    id: doc.history[1].id,
    rev: doc.rev,
  });
  assert.equal(restored.source, "First draft");
  assert.equal(restored.threads[0].status, "open");
  assert.equal(restored.threads[0].quote, "First");
  assert.equal(restored.threads[0].rev, restored.rev);
});
