import { locate } from "./anchor.js";
const $ = (id) => document.getElementById(id);
const page = $("page"),
  modal = $("modal"),
  content = $("content");
let ws,
  doc,
  selection,
  draft,
  reply,
  attaching,
  ranges = new Map(),
  timer,
  epoch = 0;
if (location.hash) {
  sessionStorage.token = location.hash.slice(1);
  history.replaceState(null, "", "/");
}
function el(tag, text, cls) {
  const a = document.createElement(tag);
  if (text != null) a.textContent = text;
  if (cls) a.className = cls;
  return a;
}
function button(label, fn, cls) {
  let b = el("button", label, cls);
  b.onclick = () => run(fn);
  return b;
}
function toast(s) {
  let a = $("toast");
  a.textContent = s;
  a.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (a.hidden = true), 4500);
}
async function run(fn) {
  try {
    await fn();
  } catch (e) {
    if (modal.open) content.prepend(el("p", e.message, "warn"));
    else toast(e.message);
  }
}
window.addEventListener("unhandledrejection", (e) => toast(e.reason.message));
async function api(op, data = {}) {
  const r = await fetch("/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + sessionStorage.token,
    },
    body: JSON.stringify({
      op,
      root: ws?.root,
      single: ws?.single,
      file: doc?.name,
      ...data,
    }),
  });
  if (!r.ok) throw Error((await r.json()).error);
  return op === "pdf" ? r.arrayBuffer() : r.json();
}
function dialog(title) {
  content.replaceChildren();
  $("heading").textContent = title;
  modal.showModal();
}
$("close").onclick = () => modal.close();
function files() {
  const box = $("files");
  box.replaceChildren();
  for (let f of ws.files.filter((p) =>
    p.toLowerCase().includes($("search").value.toLowerCase()),
  )) {
    box.append(button(f, () => openDoc(f), f === doc?.name ? "active" : ""));
  }
}
function cancel() {
  draft = null;
  reply = null;
  attaching = null;
  $("draft").hidden = true;
  $("comment").value = "";
  $("toolbar").hidden = true;
}
function okLeave() {
  return !$("comment").value || confirm("Discard this unsaved note?");
}
window.onbeforeunload = (e) => {
  if ($("comment").value) {
    e.preventDefault();
    e.returnValue = true;
  }
};
async function start(info) {
  if (!info) return;
  ws = info;
  doc = null;
  cancel();
  $("search").value = "";
  $("export").title = "Local review data: " + ws.dir;
  const name = ws.files.find((f) => f === localStorage[ws.root]) || ws.files[0];
  if (name) await openDoc(name);
  else {
    files();
    $("left").classList.remove("collapsed");
    page.textContent = "Open a folder containing Markdown, HTML, PDF or text.";
    $("threads").replaceChildren();
    $("outline").replaceChildren();
    $("filename").textContent = "No documents";
  }
}
async function openDoc(name, keep = false) {
  if (!name || !okLeave()) return;
  let id = ++epoch,
    old = $("reader").scrollTop;
  const d = await api("read", { file: name });
  if (id !== epoch) return;
  doc = d;
  cancel();
  localStorage[ws.root] = name;
  files();
  $("filename").textContent = name;
  $("filename").title = ws.root;
  $("history").disabled = d.pdf;
  $("outline").replaceChildren();
  if (innerWidth <= 1050) $("left").classList.add("collapsed");
  if (innerWidth <= 760) $("right").classList.add("collapsed");
  page.className = d.pdf ? "pdf" : "";
  page.innerHTML = d.html;
  if (d.pdf) await pdf(id);
  if (id !== epoch) return;
  for (let h of page.querySelectorAll("h1,h2,h3,.sheet")) {
    $("outline").append(
      button(h.dataset.label || h.textContent, () => {
        h.scrollIntoView();
        if (innerWidth <= 1050) $("left").classList.add("collapsed");
      }),
    );
  }
  $("reader").scrollTop = keep ? old : 0;
  draw();
}
async function pdf(id) {
  page.textContent = "Opening PDF…";
  const lib = await import("/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
  const pdf = await lib.getDocument({
    data: await api("pdf"),
    isEvalSupported: false,
  }).promise;
  if (id !== epoch) return;
  page.replaceChildren();
  const observer = new IntersectionObserver(
    (entries) => {
      for (let e of entries) {
        const a = e.target;
        if (!e.isIntersecting) {
          if (a.canvas && !a.busy) {
            a.canvas.remove();
            a.canvas = null;
          }
          continue;
        }
        if (!a.canvas) {
          let c = (a.canvas = el("canvas"));
          a.prepend(c);
          a.busy = true;
          c.width = a.view.width;
          c.height = a.view.height;
          a.page
            .render({ canvasContext: c.getContext("2d"), viewport: a.view })
            .promise.finally(() => (a.busy = false));
        }
      }
    },
    { root: $("reader"), rootMargin: "500px" },
  );
  for (let n = 1; n <= pdf.numPages; n++) {
    let p = await pdf.getPage(n);
    if (epoch !== id) {
      observer.disconnect();
      return;
    }
    let a = el("div", null, "sheet"),
      layer = el("div", null, "textLayer");
    let scale = Math.min(
      1.7,
      Math.max(275, page.clientWidth - 44) / p.getViewport({ scale: 1 }).width,
    );
    let v = p.getViewport({ scale });
    a.dataset.label = "Page " + n;
    a.style.cssText =
      "width:" +
      v.width +
      "px;height:" +
      v.height +
      "px;--total-scale-factor:" +
      scale +
      ";--scale-factor:" +
      scale;
    a.view = v;
    a.page = p;
    a.append(layer);
    page.append(a);
    observer.observe(a);
    await new lib.TextLayer({
      textContentSource: p.streamTextContent(),
      container: layer,
      viewport: v,
    }).render();
  }
}
function draw() {
  const text = page.textContent,
    walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT),
    nodes = [];
  let p = 0,
    n;
  while ((n = walker.nextNode())) {
    if (n.length) nodes.push([p, n]);
    p += n.length;
  }
  ranges.clear();
  for (let t of doc.threads) {
    let start = locate(t, text, doc.rev);
    if (start < 0) continue;
    let end = start + t.quote.length;
    let a = nodes.find(([i, n]) => i + n.length > start),
      b = nodes.find(([i, n]) => i + n.length >= end);
    if (!a || !b) continue;
    let r = new Range();
    r.setStart(a[1], start - a[0]);
    r.setEnd(b[1], end - b[0]);
    ranges.set(t.id, r);
  }
  CSS.highlights.clear();
  CSS.highlights.set(
    "notes",
    new Highlight(
      ...doc.threads
        .filter((t) => t.status !== "resolved" && ranges.has(t.id))
        .map((t) => ranges.get(t.id)),
    ),
  );
  cards();
}
function focus(t) {
  let r = ranges.get(t.id);
  if (r) {
    CSS.highlights.set("focused", new Highlight(r));
    r.startContainer.parentElement.scrollIntoView({ block: "center" });
  }
  if (innerWidth <= 760) $("right").classList.add("collapsed");
}
function cards() {
  let list = $("threads");
  list.replaceChildren();
  let rows = doc.threads.filter(
    (t) => !$("filter").value || t.status === $("filter").value,
  );
  $("notes").textContent =
    "Notes " + doc.threads.filter((t) => t.status !== "resolved").length;
  if (!rows.length)
    list.append(
      el(
        "p",
        doc.threads.length
          ? "No matching notes."
          : "Select a passage to leave your first note. Your comments stay on this computer.",
        "hint",
      ),
    );
  for (let t of rows.reverse()) {
    let card = el("div", null, "card");
    card.id = "thread-" + t.id;
    card.append(
      el(
        "small",
        { open: "Open", resolved: "Resolved", review: "For review" }[t.status] +
          "  ·  " +
          new Date(t.created).toLocaleDateString(),
      ),
    );
    card.append(button(t.quote, () => focus(t), "quote"));
    if (!ranges.has(t.id))
      card.append(
        el("small", "Passage changed or unclear. ", "warn"),
        button("Reattach", () => {
          attaching = t;
          toast("Select the new passage and click Attach.");
          if (innerWidth <= 760) $("right").classList.add("collapsed");
        }),
      );
    for (let m of t.messages) {
      if (t.messages.length > 1) card.append(el("small", m.author));
      card.append(el("p", m.text));
    }
    let controls = el("div", null, "row");
    controls.append(
      button("Reply", () => compose(t)),
      button(t.status === "resolved" ? "Reopen" : "Resolve", () =>
        post({
          id: t.id,
          version: t.version,
          action: t.status === "resolved" ? "reopen" : "resolve",
        }),
      ),
    );
    card.append(controls);
    list.append(card);
  }
}
async function post(data) {
  let name = doc.name;
  let t = await api("comment", data);
  if (doc?.name !== name) return;
  doc.threads = doc.threads.filter((n) => n.id !== t.id).concat(t);
  $("filter").value = "";
  draw();
  toast("Saved on this computer");
}
document.addEventListener("selectionchange", () => {
  let s = getSelection();
  $("toolbar").hidden = true;
  if (
    !doc ||
    s.isCollapsed ||
    !s.rangeCount ||
    !page.contains(s.anchorNode) ||
    !page.contains(s.focusNode)
  )
    return;
  const r = s.getRangeAt(0),
    q = r.toString();
  if (!q.trim()) return;
  const left = new Range();
  left.selectNodeContents(page);
  left.setEnd(r.startContainer, r.startOffset);
  let offset = left.toString().length,
    source = page.textContent;
  selection = {
    offset,
    quote: q,
    before: source.slice(Math.max(0, offset - 120), offset),
    after: source.slice(offset + q.length, offset + q.length + 120),
    rev: doc.rev,
  };
  let rect = r.getBoundingClientRect(),
    bar = $("toolbar");
  $("add").textContent = attaching ? "Attach" : "+ Comment";
  bar.hidden = false;
  bar.style.left =
    Math.max(4, Math.min(innerWidth - bar.offsetWidth - 8, rect.x)) + "px";
  bar.style.top =
    Math.min(innerHeight - 60, Math.max(4, rect.bottom + 6)) + "px";
});
function compose(t) {
  if (!okLeave()) return;
  reply = t;
  draft = t || selection;
  $("excerpt").textContent = draft.quote;
  $("draft").hidden = false;
  $("comment").value = "";
  $("right").classList.remove("collapsed");
  $("right").scrollTop = 0;
  getSelection().removeAllRanges();
  $("comment").focus();
}
$("toolbar").onmousedown = (e) => e.preventDefault();
$("add").onclick = async () => {
  if (attaching) {
    await post({
      ...selection,
      action: "attach",
      id: attaching.id,
      version: attaching.version,
    });
    cancel();
  } else compose(null);
};
$("cancel").onclick = cancel;
$("save").onclick = async () => {
  $("save").disabled = true;
  try {
    await post({
      ...(reply
        ? { id: reply.id, version: reply.version, action: "reply" }
        : draft),
      text: $("comment").value,
    });
    cancel();
  } finally {
    $("save").disabled = false;
  }
};
$("filter").onchange = cards;
$("search").oninput = files;
$("library").onclick = () => $("left").classList.toggle("collapsed");
$("notes").onclick = () => $("right").classList.toggle("collapsed");
$("file").onclick = $("folder").onclick = async (e) => {
  if (okLeave())
    await start(await api("pick", { folder: e.target.id === "folder" }));
};
$("reload").onclick = async () => {
  if (!okLeave()) return;
  let info = await api("info");
  if (info.root !== ws.root || !info.files.includes(doc?.name))
    return start(info);
  ws = info;
  await openDoc(doc.name, true);
};
$("font").onclick = () => {
  let size = (Number(localStorage.size) || 20) + 2;
  localStorage.size = size > 26 ? 16 : size;
  document.body.style.setProperty("--size", localStorage.size + "px");
};
document.body.style.setProperty(
  "--size",
  (Number(localStorage.size) || 20) + "px",
);
$("history").onclick = () => {
  if (!doc) return;
  dialog("Compare with current draft");
  if (doc.history.length < 2) {
    content.textContent =
      "Reopen or reload after editing the file to compare versions.";
    return;
  }
  const sel = el("select"),
    view = el("pre");
  for (let v of doc.history.slice(1))
    sel.add(
      new Option(
        new Date(v.stamp).toLocaleString() + "  ·  " + v.hash.slice(0, 7),
        v.id,
      ),
    );
  sel.onchange = async () => {
    let parts = await api("diff", { id: Number(sel.value) });
    view.replaceChildren(
      ...parts.map((p) =>
        el(p.added ? "ins" : p.removed ? "del" : "span", p.value),
      ),
    );
  };
  content.append(sel, view);
  sel.onchange();
};
$("export").onclick = async () => {
  let a = el("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(await api("export"), null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "review-notes.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
run(async () => start(await api("info")));
