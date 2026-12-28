import { ask } from "../ai.js";
import test from "node:test";
import assert from "node:assert/strict";
import { change } from "../edit.js";
import { Workspace } from "../workspace.js";
import fs from "node:fs";
import os from "node:os";
const q = {
  model: "model",
  key: "test-key",
  prompt: "review me",
  endpoint: "http://localhost:9090/v1/chat/completions",
};
test("BYOK requests and replies", async () => {
  for (const [provider, host, response] of [
    [
      "openai",
      "api.openai.com",
      { output: [{ content: [{ type: "output_text", text: "ok" }] }] },
    ],
    [
      "anthropic",
      "api.anthropic.com",
      { content: [{ type: "text", text: "ok" }] },
    ],
    [
      "gemini",
      "generativelanguage.googleapis.com",
      { candidates: [{ content: { parts: [{ text: "ok" }] } }] },
    ],
    ["compatible", "localhost", { choices: [{ message: { content: "ok" } }] }],
  ]) {
    let sent;
    let result = await ask({ ...q, provider }, async (url, req) => {
      sent = { url, req };
      return Response.json(response);
    });
    assert.equal(result.answer, "ok");
    assert.equal(new URL(sent.url).hostname, host);
    assert.equal(sent.req.redirect, "error");
    assert.ok(sent.req.body.includes(q.prompt));
    assert.ok(!sent.url.includes(q.key) && !sent.req.body.includes(q.key));
  }
  await assert.rejects(
    ask({ ...q, provider: "compatible", endpoint: "http://insecure.test" }),
    /HTTPS/,
  );
  for (const provider of ["claude", "copilot", "codex"])
    assert.deepEqual(
      await ask({ ...q, provider }, null, async (p, input) => p + input),
      { answer: provider + q.prompt },
    );
});
test("explicit replacement, exact matching, stale checks and restoration", (t) => {
  const d = fs.mkdtempSync(os.tmpdir() + "/edit-");
  fs.writeFileSync(d + "/t.txt", "one two two");
  const w = new Workspace(d, d + "/.db");
  t.after(() => {
    w.close();
    fs.rmSync(d, { recursive: true });
  });
  const initial = w.read("t.txt");
  const edit = { file: "t.txt", rev: initial.rev, quote: "one", value: "$&" };
  assert.throws(() => change(w, { ...edit, quote: "two" }), /uniquely/);
  const next = change(w, edit);
  assert.equal(next.source, "$& two two");
  assert.throws(() => change(w, edit), /changed/);
  assert.equal(
    change(w, {
      op: "restore",
      file: "t.txt",
      rev: next.rev,
      id: initial.history[0].id,
    }).source,
    initial.source,
  );
  assert.throws(() => change(w, { file: "p.pdf" }), /read only/);
});
