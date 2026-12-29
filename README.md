# NoteToEdit

![NoteToEdit animation showing a reader asking for an example and AI revising the selected sentence](docs/review.svg)

**Review a draft without switching between the document and a chat window.** Highlight a passage, leave a note and keep reading. When you’re ready, ask Codex to apply the open notes in one pass. Each completed thread shows what changed and keeps the original wording.

[Quick start](#quick-start) · [Try a review](#try-a-review) · [AI connections](#choose-your-ai) · [CLI and storage](docs/guide.md) · [Apache 2.0](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dark.png">
  <img alt="NoteToEdit showing a field guide with two highlighted passages and an AI reply beside the first one" src="docs/reader.png" width="100%">
</picture>

*The sample field guide with two example discussions. [Light view](docs/reader.png) · [Dark view](docs/dark.png)*

## Quick start

Use **Node.js 24**, **pnpm 11** and a recent Chromium browser. Linux x64 is the tested platform. You can read, annotate and compare drafts offline after installation, without an account or API key.

```sh
git clone https://github.com/HemantKumarMS/NoteToEdit.git
cd NoteToEdit
pnpm install --frozen-lockfile --ignore-scripts
pnpm start
```

This opens the [sample field guide](examples/Welcome.md) in your browser. Keep the terminal running. If the browser doesn’t open, use the private link printed in the terminal. Stop the server with **Ctrl+C**.

Already have a draft? Start with a file or folder instead.

```sh
node app.js "/path/to/your/chapter.md"
node app.js "/path/to/your/book"
```

## Try a review

1. **Highlight** “give your eyes a little time” in the first paragraph. Choose **Comment**, type “How long should I wait? Give me a specific time.” and save.
2. **Keep reading.** Add a second note on “What moved, and how far?” asking for a sample log entry. Reload the tab. Both notes are still there, and the Markdown file is unchanged.
3. **Choose how to respond.** Use **Ask AI** inside a thread to discuss the passage. Choose **Suggest edit** to preview a replacement. You can also use **Reply** to add your own context without contacting a provider.
4. **Apply a batch** with **Fix all · Codex** if you have Codex CLI installed and signed in. This sends eligible passages and discussions to Codex and **writes matching changes to the current file immediately**. Try it on a copy first.
5. **Check the result.** Expand a resolved thread for its summary and original wording. Open **History → Side by side** to compare versions. Restoring the snapshot immediately before a batch also reopens the notes it resolved.

A stale document or a changed set of notes stops the batch. Ambiguous and overlapping selections stay open. For a Markdown table, the request can include the entire source row. Check the resulting text before publishing your draft.

## Choose your AI

| What you want to do | How to do it |
| --- | --- |
| Apply several notes in one pass | **Fix all** uses the installed Codex CLI, regardless of your **Ask AI** connection. |
| Discuss, explain, rewrite or diagram a passage | In **Ask AI**, choose OpenAI, Anthropic, Gemini or an OpenAI-compatible endpoint, including a local model. |
| Use a signed-in terminal tool | Choose Codex, Claude Code or GitHub Copilot CLI. Install and authenticate it first. CLI adapters are experimental. |
| Use an existing chat without an API key | Choose **Use a chat app without a key**. Copy the request, then paste the response back for review. |
| Give a terminal agent the review queue | Run `node cli.js ./examples list`. See the [CLI workflow](docs/guide.md#terminal-workflow) for replies, change reports and batch fixes. |

**Your draft stays on your machine while you read.** AI requests can send content to a provider and incur charges. Inspect the outgoing text in **Ask AI** before sending. API keys stay in session memory until you forget them, reload or exit. NoteToEdit has no hosted account or built-in ChatGPT subscription sign-in.

## What can I open?

| Format | Highlight and discuss | Compare versions | Apply AI edits |
| --- | :---: | :---: | :---: |
| Markdown and plain text | Yes | Yes | Yes |
| Static HTML | Yes | Yes | Copy suggestions |
| PDF with selectable text | Yes | — | Copy suggestions |

The reading surface has no manual document editing controls. HTML uses a simplified view. Scanned PDFs need OCR elsewhere. Text files are limited to 3 MiB and PDFs to 50 MiB.

<details>
<summary><strong>Where are my comments? Can I open a second browser?</strong></summary>

Threads and snapshots live in unencrypted SQLite databases under <code>~/.local/share/docreview/</code>, separate from your drafts. Reopen the same workspace path to resume. Moving a folder changes its identity. Back up the data directory with the app closed. See the [storage guide](docs/guide.md#storage-and-limits).

Open **☰ → Open in browser** to create a single-use connection to the current file. Copying the address bar alone won’t authorize another tab. Reload after edits in another window. On Linux, the browser file picker uses Zenity. You can always start with a path instead.

</details>

<details>
<summary><strong>Build the Linux desktop app</strong></summary>

After installing dependencies, run these commands from the repository root in a graphical Linux x64 session.

```sh
./package-linux.sh
./test-desktop.sh
./dist/NoteToEdit/NoteToEdit
```

The build downloads a pinned Electron runtime, verifies its SHA-256 digest and creates <code>dist/NoteToEdit-linux-x64.tar.gz</code>. It needs Bash, curl, unzip, tar, gzip, coreutils and esbuild. Extract the entire unsigned archive before launching. Keep Chromium sandbox support enabled.

</details>

## Contributing

A good first contribution is a small sample document that reproduces a misplaced highlight. Include the format, the exact selection, the edit and what you expected to stay attached. Use invented text. Please keep real drafts, keys, session links and review databases out of issues and pull requests.

```sh
pnpm exec playwright install chromium
pnpm test
```

The tests use temporary workspaces, generated PDF pages and simulated provider replies. They require no paid credentials. For changes to desktop packaging, also run the Linux build and smoke test above.

[Requirements](REQUIREMENTS.md) · [Delivery plan](PLAN.md) · [Research notes](docs/initial-research.md) · [User guide](docs/guide.md)

Licensed under the [Apache License, Version 2.0](LICENSE).
