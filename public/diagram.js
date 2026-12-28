mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  flowchart: { htmlLabels: false },
  maxTextSize: 20000,
  theme: "neutral",
});
window.onmessage = async (e) => {
  if (e.source !== parent || typeof e.data !== "string") return;
  try {
    const code = e.data.trim();
    if (
      !/^flowchart (TD|LR|TB|BT|RL)\b/.test(code) ||
      /%%|<|\bclick\b/i.test(code)
    )
      throw Error();
    const { svg } = await mermaid.render("preview", code);
    document.body.innerHTML = svg;
  } catch {
    document.body.textContent =
      "Cannot draw this flowchart. Check the Mermaid source.";
  }
};
parent.postMessage("ready", "*");
