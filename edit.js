import { ensure } from "./workspace.js";
import fs from "node:fs";
import { randomUUID, createHash } from "node:crypto";
export function change(w, q) {
  ensure(/\.(md|markdown|txt)$/i.test(q.file), "This format is read only.");

  const doc = w.read(q.file);
  ensure(
    q.rev === doc.rev,
    "File changed on disk. Reload before editing.",
    409,
  );
  let source = doc.source;
  if (q.op === "restore") source = w.snapshot(q.file, q.id);
  else {
    const { quote, value } = q;
    ensure(
      typeof quote === "string" &&
        quote.trim() &&
        typeof value === "string" &&
        value.trim(),
      "Empty replacement.",
    );
    ensure(
      source.includes(quote) &&
        source.indexOf(quote) === source.lastIndexOf(quote),
      "Cannot uniquely locate this passage in the source. Copy the suggestion instead.",
    );
    source = source.replace(quote, () => value);
  }
  if (q.op === "restore") {
    const base = createHash("sha256").update(source).digest("hex");
    w.db.exec("BEGIN IMMEDIATE");
    try {
      for (const t of w.list(q.file)) {
        const last = t.messages.at(-1);
        if (
          t.status !== "resolved" ||
          !last.anchor ||
          last.rev !== doc.rev ||
          last.base !== base
        )
          continue;
        Object.assign(t, last.anchor, {
          status: "open",
          version: t.version + 1,
        });
        t.messages.push({
          author: "NoteToEdit",
          text: "Reopened after restoring the previous draft.",
          at: Date.now(),
        });
        w.db
          .prepare("UPDATE threads SET data=?,version=? WHERE id=?")
          .run(JSON.stringify(t), t.version, t.id);
      }
      writeSource(w, doc, source);
      w.db.exec("COMMIT");
    } catch (e) {
      w.db.exec("ROLLBACK");
      throw e;
    }
  } else writeSource(w, doc, source);
  return w.read(q.file);
}
export function writeSource(w, doc, source) {
  const file = w.file(doc.name);
  ensure(Buffer.byteLength(source) <= 3145728, "Edited file too large.");
  ensure(!source.includes("\0"), "Binary content rejected.");
  const stat = fs.statSync(file);
  ensure(
    stat.nlink === 1 && stat.mode & 0o222,
    "Use an editable, unlinked copy.",
  );
  let tmp = file + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(tmp, source, { mode: stat.mode & 0o777, flag: "wx" });
    ensure(
      w.file(doc.name) === file &&
        fs.readFileSync(file).equals(Buffer.from(doc.source)),
      "File changed during edit.",
      409,
    );
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
