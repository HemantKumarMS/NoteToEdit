import { ensure } from "./workspace.js";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const commands = {
  codex: [
    "exec",
    "--ignore-user-config",
    "--ephemeral",
    "--skip-git-repo-check",
    "--sandbox",
    "read-only",
    "-",
  ],
  claude: [
    "-p",
    "--tools",
    "",
    "--no-session-persistence",
    "--strict-mcp-config",
  ],
  copilot: [
    "--silent",
    "--no-ask-user",
    "--deny-tool=shell",
    "--deny-tool=write",
  ],
};
async function runAgent(provider, input) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "notetoedit-"));
  try {
    return await new Promise((resolve, reject) => {
      const child = execFile(
        provider,
        commands[provider],
        { cwd, timeout: 120000, maxBuffer: 2000000 },
        (err, out) => {
          if (err)
            reject(
              Error(
                provider +
                  " failed. Verify installation, sign-in, permissions and CLI version.",
              ),
            );
          else resolve(out.trim());
        },
      );
      child.stdin.on("error", () => {});
      child.stdin.end(input);
    });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}
export async function ask(
  { provider, key, model, prompt, endpoint },
  request = fetch,
  agent = runAgent,
) {
  ensure(
    typeof prompt === "string" && prompt.trim() && prompt.length < 120000,
    "Select a smaller section (under 120,000 characters).",
  );
  let answer;
  if (Object.hasOwn(commands, provider)) answer = await agent(provider, prompt);
  else {
    ensure(
      typeof model === "string" && /^[\w./:-]{1,150}$/.test(model),
      "Enter your provider’s model ID.",
    );
    ensure(
      typeof key === "string" && (key.trim() || provider === "compatible"),
      "Enter an API key.",
    );
    const headers = { "Content-Type": "application/json" };
    let url, body;
    const messages = [{ role: "user", content: prompt }];
    switch (provider) {
      case "openai":
        url = "https://api.openai.com/v1/responses";
        headers.Authorization = "Bearer " + key;
        body = { model, input: prompt, store: false };
        break;
      case "anthropic":
        url = "https://api.anthropic.com/v1/messages";
        headers["x-api-key"] = key;
        headers["anthropic-version"] = "2023-06-01";
        body = { model, messages, max_tokens: 4096 };
        break;
      case "gemini":
        url =
          "https://generativelanguage.googleapis.com/v1beta/models/" +
          encodeURIComponent(model) +
          ":generateContent";
        headers["x-goog-api-key"] = key;
        body = { contents: [{ parts: [{ text: prompt }] }] };
        break;
      case "compatible": {
        let target = new URL(endpoint);
        ensure(
          !target.username &&
            !target.password &&
            !target.search &&
            !target.hash &&
            (target.protocol === "https:" ||
              (target.protocol === "http:" &&
                ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname))),
          "Enter an HTTPS endpoint or a local server.",
        );
        url = target.href;
        if (key) headers.Authorization = "Bearer " + key;
        body = { model, messages, stream: false };
        break;
      }
      default:
        ensure(false, "Select a provider.");
    }
    let res;
    try {
      res = await request(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120000),
        redirect: "error",
      });
    } catch {
      throw Error("Unable to reach provider. Check your network and endpoint.");
    }
    ensure(
      res.ok,
      "Provider returned " +
        res.status +
        ". Check model, key, account limits and request size.",
    );
    let data;
    try {
      data = await res.json();
    } catch {
      throw Error("Provider did not return JSON.");
    }
    if (provider === "openai")
      answer = data.output
        ?.flatMap((o) => o.content || [])
        .filter((c) => c.type === "output_text")
        .map((c) => c.text)
        .join("\n");
    if (provider === "anthropic")
      answer = data.content
        ?.filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
    if (provider === "gemini")
      answer = data.candidates?.[0]?.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text)
        .join("\n");
    if (provider === "compatible") answer = data.choices?.[0]?.message?.content;
  }
  ensure(
    typeof answer === "string" && answer.trim(),
    "No text returned. Try another model.",
  );
  return { answer };
}
