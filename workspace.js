import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, createHash } from "node:crypto";
import MarkdownIt from "markdown-it";
import sanitize from "sanitize-html";

const hash = (b) => createHash("sha256").update(b).digest("hex");
const md = new MarkdownIt({ html: false });
const allowed = /\.(md|markdown|txt|html?|pdf)$/i;
export function ensure(ok, message = "Invalid request", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function clean(s, max = 10000) {
  ensure(
    typeof s === "string" && s.trim() && s.length <= max,
    "Enter valid text (up to " + max + " characters).",
  );
  return s.trim();
}
export function render(name, source) {
  const text = /\.txt$/i.test(name);
  const html = text
    ? '<pre class="plain">' + md.utils.escapeHtml(source) + "</pre>"
    : /\.html?$/i.test(name)
      ? source
      : md.render(source);
  return sanitize(html, {
    allowedTags: [
      ...sanitize.defaults.allowedTags,
      "details",
      "summary",
      "mark",
      "del",
      "kbd",
      "sup",
      "sub",
    ],
    allowedAttributes: {
      code: [{ name: "class", values: ["language-mermaid"] }],
      pre: [{ name: "class", values: ["plain"] }],
    },
    nonTextTags: [
      "script",
      "style",
      "textarea",
      "option",
      "head",
      "iframe",
      "svg",
      "math",
      "template",
      "noscript",
    ],
  });
}
export class Workspace {
  constructor(
    input,
    base = process.env.REVIEW_HOME ||
      path.join(os.homedir(), ".local", "share", "docreview"),
  ) {
    const target = fs.realpathSync(input);
    this.single = fs.statSync(target).isFile() ? path.basename(target) : null;
    this.root = this.single ? path.dirname(target) : target;
    ensure(
      !this.single || allowed.test(this.single),
      "Choose Markdown, text, HTML or PDF.",
    );
    this.dir = path.join(base, hash(this.root).slice(0, 24));
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path.join(this.dir, "review.sqlite"));
    this.db.exec(`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS threads (id TEXT PRIMARY KEY,file TEXT,version INTEGER,data TEXT);
 CREATE TABLE IF NOT EXISTS revisions (id INTEGER PRIMARY KEY,file TEXT,hash TEXT,stamp INTEGER,source TEXT);
 CREATE INDEX IF NOT EXISTS byfile ON revisions(file,id);`);
  }
  close() {
    this.db.close();
  }
  files() {
    if (this.single) return [this.single];
    let out = [];
    const visit = (dir, depth) => {
      if (depth > 16 || out.length >= 3000) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (
          e.name.startsWith(".") ||
          ["node_modules", "dist", "vendor", "target", "build"].includes(e.name)
        )
          continue;
        let p = path.join(dir, e.name);
        if (e.isDirectory()) visit(p, depth + 1);
        else if (e.isFile() && allowed.test(p))
          out.push(path.relative(this.root, p));
      }
    };
    visit(this.root, 0);
    return out.sort();
  }
  file(name) {
    ensure(
      typeof name === "string" &&
        allowed.test(name) &&
        !path.isAbsolute(name) &&
        (!this.single || name === this.single),
      "File outside selection",
    );
    let p = path.resolve(this.root, name);
    ensure(
      path.relative(this.root, p) === name &&
        !name
          .split(path.sep)
          .some(
            (x) =>
              x.startsWith(".") ||
              ["node_modules", "dist", "vendor", "target", "build"].includes(x),
          ) &&
        fs.realpathSync(p) === p,
      "Invalid path",
    );
    const stat = fs.statSync(p);
    ensure(
      stat.isFile() && stat.size <= (/\.pdf$/i.test(p) ? 50 : 3) * 1024 * 1024,
      "File unavailable or too large",
    );
    return p;
  }
  read(name) {
    const bytes = fs.readFileSync(this.file(name)),
      rev = hash(bytes),
      pdf = /\.pdf$/i.test(name);
    const source = pdf
      ? null
      : new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
          bytes,
        );
    this.db
      .prepare(
        "INSERT INTO revisions(file,hash,stamp,source) SELECT ?,?,?,? WHERE COALESCE((SELECT hash FROM revisions WHERE file=? ORDER BY id DESC LIMIT 1),'')<>?",
      )
      .run(name, rev, Date.now(), source, name, rev);
    return {
      name,
      rev,
      source,
      pdf,
      html: pdf ? "" : render(name, source),
      threads: this.list(name),
      history: this.db
        .prepare(
          "SELECT id,hash,stamp FROM revisions WHERE file=? ORDER BY id DESC LIMIT 100",
        )
        .all(name),
    };
  }
  snapshot(name, id) {
    this.file(name);
    let row = this.db
      .prepare("SELECT source FROM revisions WHERE file=? AND id=?")
      .get(name, id);
    ensure(row?.source != null, "Revision unavailable");
    return row.source;
  }
  list(file = this.single) {
    ensure(!this.single || file === this.single);
    return (
      file
        ? this.db
            .prepare("SELECT data FROM threads WHERE file=? ORDER BY rowid")
            .all(file)
        : this.db.prepare("SELECT data FROM threads ORDER BY rowid").all()
    ).map((x) => JSON.parse(x.data));
  }
  update(q) {
    const at = Date.now();
    if (!q.id) {
      const doc = this.read(q.file);
      ensure(doc.rev === q.rev, "Document changed. Reload first.", 409);
      const t = {
        id: randomUUID(),
        version: 1,
        file: q.file,
        rev: q.rev,
        created: at,
        status: "open",
        messages: [
          {
            at,
            text: clean(q.text, 50000),
            author: q.agent ? "Agent" : "Reader",
          },
        ],
      };
      Object.assign(t, anchor(q));
      t.original = { quote: t.quote, rev: q.rev };
      this.db
        .prepare("INSERT INTO threads VALUES(?,?,?,?)")
        .run(t.id, t.file, 1, JSON.stringify(t));
      return t;
    }
    const row = this.db
      .prepare("SELECT data FROM threads WHERE id=?")
      .get(q.id);
    ensure(row, "Thread missing");
    const t = JSON.parse(row.data);
    ensure(!this.single || this.single === t.file);
    ensure(
      t.version === q.version,
      "Another edit arrived. Reload and retry.",
      409,
    );
    if (q.action === "attach") {
      ensure(q.rev === this.read(t.file).rev, "Document changed", 409);
      Object.assign(t, anchor(q), { rev: q.rev });
    } else if (["resolve", "reopen"].includes(q.action))
      t.status = q.action === "resolve" ? "resolved" : "open";
    else {
      ensure(["reply", "changed"].includes(q.action));
      const changed = q.action === "changed";
      t.status = changed ? "review" : "open";
      const m = {
        at,
        text: clean(q.text, 50000),
        author: q.agent ? "Agent" : "Reader",
      };
      if (changed) m.rev = this.read(t.file).rev;
      t.messages.push(m);
    }
    t.version++;
    ensure(
      this.db
        .prepare("UPDATE threads SET version=?,data=? WHERE id=? AND version=?")
        .run(t.version, JSON.stringify(t), t.id, q.version).changes,
      "Refresh required",
      409,
    );
    return t;
  }
}
function anchor(q) {
  ensure(
    typeof q.quote === "string" && q.quote.trim() && q.quote.length <= 30000,
    "Select a shorter passage.",
  );
  return {
    quote: q.quote,
    offset: Number.isInteger(q.offset) ? q.offset : -1,
    before: String(q.before || "").slice(-120),
    after: String(q.after || "").slice(0, 120),
  };
}
