import { ensure } from "./workspace.js";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
export function change(w, q) {
  ensure(/\.(md|markdown|txt)$/i.test(q.file), "This format is read only.");
  const file = w.file(q.file);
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
      w.file(q.file) === file &&
        fs.readFileSync(file).equals(Buffer.from(doc.source)),
      "File changed during edit.",
      409,
    );
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  return w.read(q.file);
}
