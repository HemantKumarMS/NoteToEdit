#!/usr/bin/env node
import { fixAll, versions } from "./batch.js";
import { Workspace } from "./workspace.js";
const [dir, command = "list", id, v, ...message] = process.argv.slice(2);
if (!dir) {
  console.error(
    "Usage: docreview <folder-or-file> list|export|reply|changed|fix [id version message]",
  );
  process.exit(1);
}
const w = new Workspace(dir);
try {
  let result;
  if (command === "list" || command === "export")
    result = w
      .list()
      .filter((t) => command === "export" || t.status !== "resolved");
  else if (["changed", "reply"].includes(command))
    result = w.update({
      id,
      version: Number(v),
      action: command,
      text: message.join(" "),
      agent: true,
    });
  else if (command === "fix") {
    if (!w.single) throw Error("Choose a single Markdown or text file to fix.");
    const doc = w.read(w.single);
    result = await fixAll(w, {
      file: doc.name,
      rev: doc.rev,
      versions: versions(doc),
    });
  } else throw Error("Unknown command");
  console.log(JSON.stringify(result, null, 2));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  w.close();
}
