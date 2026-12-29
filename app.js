import { createServer } from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Workspace, ensure } from "./workspace.js";
import { diffWordsWithSpace } from "diff";
const root = path.dirname(fileURLToPath(import.meta.url));
import { ask } from "./ai.js";
import { fixAll } from "./batch.js";
import { change } from "./edit.js";
const assets = {
  "/mermaid.js": "node_modules/mermaid/dist/mermaid.min.js",
  "/diagram.html": "public/diagram.html",
  "/diagram.js": "public/diagram.js",
  "/": "public/index.html",
  "/ui.js": "public/ui.js",
  "/style.css": "public/style.css",
  "/anchor.js": "public/anchor.js",
  "/pdf.mjs": "node_modules/pdfjs-dist/build/pdf.min.mjs",
  "/pdf.worker.mjs": "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
  "/pdf.css": "node_modules/pdfjs-dist/web/pdf_viewer.css",
};
async function choose(folder) {
  try {
    return (
      await promisify(execFile)("zenity", [
        "--file-selection",
        ...(folder ? ["--directory"] : []),
      ])
    ).stdout.trim();
  } catch (e) {
    if (e.code === 1) return null;
    throw Error(
      "File picker unavailable. Start the app with a file or folder path.",
    );
  }
}
function openBrowser(url) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      process.platform === "darwin" ? "open" : "xdg-open",
      [url],
      (error) => {
        if (error)
          reject(
            Error(
              "Could not open the default browser. Check your desktop browser settings.",
            ),
          );
        else resolve();
      },
    );
    child.unref();
  });
}

export async function serve(
  initial = path.join(root, "examples"),
  picker = choose,
  assistant = ask,
  launch = openBrowser,
) {
  const key = randomBytes(32).toString("hex");
  // Send only a short-lived, single-use handoff to the browser launcher.
  let handoff;
  let busy = false;
  let w = new Workspace(initial),
    origin;
  const info = () => ({
    browserLaunch: true,
    root: w.root,
    files: w.files(),
    dir: w.dir,
    single: w.single,
  });
  const server = createServer(async (req, res) => {
    const send = (out, type = "application/json", status = 200) => {
      res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'; font-src 'self' data: blob:",
      });
      res.end(type === "application/json" ? JSON.stringify(out) : out);
    };
    try {
      ensure("http://" + req.headers.host === origin, "Wrong host", 403);
      if (req.method === "GET" && Object.hasOwn(assets, req.url)) {
        let type =
          req.url === "/" || req.url === "/diagram.html"
            ? "text/html"
            : req.url.endsWith(".css")
              ? "text/css"
              : "text/javascript";
        return send(
          fs.readFileSync(path.join(root, assets[req.url])),
          type + "; charset=utf-8",
        );
      }
      if (req.method === "POST" && req.url === "/connect") {
        ensure(
          req.headers.origin === origin &&
            handoff &&
            handoff.expires > Date.now() &&
            req.headers.authorization === "Bearer " + handoff.code,
          "This browser link expired. Open it again from NoteToEdit.",
          403,
        );
        const file = handoff.file;
        handoff = null;
        return send({ key, file });
      }
      ensure(
        req.method === "POST" &&
          req.url === "/api" &&
          req.headers.origin === origin &&
          req.headers.authorization === "Bearer " + key,
        "Access denied",
        403,
      );
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        ensure(raw.length <= 6000000, "Request too large");
      }
      let q = JSON.parse(raw);
      if (q.op === "info") return send(info());
      ensure(
        q.root === w.root && q.single === w.single,
        "Workspace changed. Refresh this window.",
        409,
      );
      if (busy)
        ensure(
          ["read", "diff", "pdf", "export"].includes(q.op),
          "A batch is already running. Wait for it to finish.",
          409,
        );
      switch (q.op) {
        case "browser": {
          if (q.file) w.file(q.file);
          const code = randomBytes(32).toString("hex");
          handoff = { code, file: q.file, expires: Date.now() + 60000 };
          try {
            await launch(origin + "/#connect=" + code);
          } catch {
            if (handoff?.code === code) handoff = null;
            throw Error("Could not open your default browser.");
          }
          return send({ opened: true });
        }
        case "fix": {
          busy = true;
          try {
            return send(await fixAll(w, q, assistant));
          } finally {
            busy = false;
          }
        }
        case "pick": {
          const target = await picker(!!q.folder);
          if (!target) return send(null);
          let next = new Workspace(target);
          handoff = null;
          w.close();
          w = next;
          return send(info());
        }
        case "read":
          return send(w.read(q.file));
        case "pdf":
          ensure(/\.pdf$/i.test(q.file));
          return send(fs.readFileSync(w.file(q.file)), "application/pdf");
        case "ai":
          return send(await assistant(q));
        case "edit":
        case "restore":
          return send(change(w, q));
        case "comment":
          return send(w.update(q));
        case "export":
          return send(w.list());
        case "diff": {
          const then = w.snapshot(q.file, q.id),
            now = w.read(q.file).source;
          return send(
            diffWordsWithSpace(then, now, { timeout: 800 }) || [
              { value: then, removed: true },
              { value: now, added: true },
            ],
          );
        }
        default:
          ensure(false, "Unknown operation");
      }
    } catch (e) {
      if (!res.headersSent)
        send({ error: e.message }, "application/json", e.status || 400);
    }
  });
  server.on("close", () => w.close());
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  origin = "http://127.0.0.1:" + server.address().port;
  return { server, url: origin + "/#" + key };
}
if (
  !process.versions.electron &&
  process.argv[1] &&
  pathToFileURL(fs.realpathSync(process.argv[1])).href === import.meta.url
) {
  const { url } = await serve(process.argv[2]);
  console.log("Private local session (do not share this link):", url);
  if (!process.env.NO_OPEN)
    execFile(
      process.platform === "darwin" ? "open" : "xdg-open",
      [url],
      () => {},
    );
}
