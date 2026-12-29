# Margin

A private desktop prototype for reading drafts, collecting feedback and checking AI edits. Open a local folder, select any passage, leave a note and come back later. No account is required to read or annotate.

![Sample document and a saved discussion in the reading pane](docs/reader.png)

## Start on Linux

If you have the unpacked build, open **dist/Margin/Margin**. Keep the executable alongside its supporting files. The portable archive is **dist/Margin-linux-x64.tar.gz**. Extract it before starting the executable. The unsigned build targets Linux x86-64 with a graphical session and working Chromium sandbox support.

To run from source, use Node.js 24 and pnpm 11. From the repository root, run

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm start
# Or start on a specific folder or file
node app.js /path/to/drafts
```

This opens a browser on a private loopback session. Keep the printed link private. Use Ctrl+C to stop the process. The browser fallback uses Zenity for file selection on Linux. You can pass a path directly if Zenity is unavailable. Use a recent Chromium browser.

**Opening in another browser.** Use the files menu (☰) and choose **Open in browser** to open the active file in your default browser. The connection link expires after one minute and works once. Copying the plain address cannot authorize a second tab. Saved comments are shared, but drafts and API keys stay in the original window. Reload to see changes made elsewhere.

To build the desktop app from source, run `./package-linux.sh`. It downloads the pinned Electron Linux runtime, verifies its SHA-256 digest and builds under dist. It requires Bash, curl, unzip, tar, gzip, coreutils and a working esbuild binary. Previous unpacked builds remain in dist/stage.* when rebuilding.

## Review a draft

1. Choose **Open folder** or **File**. The included field guide is a safe place to practice. Use the outline to jump to a section and Aa to change reading size.
2. Highlight a passage, choose **Comment** and save. Click the highlight to see the thread. Reply, resolve, reopen or filter threads. Use **Export notes** to save the workspace discussion as JSON.
3. In **Notes**, choose **Fix all open comments** for Markdown or text. This is the approval to send eligible passages and their discussion to your signed-in Codex CLI and write changes to the current file. Table cell feedback includes its whole source row. No separate dialog appears. Each completed note collapses with a summary. Expand it for the before and after text, or reopen it. Unclear, stale, overlapping and non-unique targets stay open. A file or comment change during processing stops the write. Restoring the immediate pre-batch snapshot also reopens the corresponding completed notes.
4. For an optional preview instead, use **Ask AI** on a passage or on the whole document. Choose Review, Rewrite, Explain or Diagram. Include open notes if needed. Check the outgoing text before sending anything. **Suggest edit** on a note includes that thread.
5. For a chat website, choose **Use a chat app without a key**. Copy the request, run it in your chat and paste its reply into the preview. No integration or automatic chat import is required.
6. Inspect the reply, copy it, save a passage suggestion as a note or discard it. **Apply to file** appears only for a unique, current selection found literally in Markdown or plain text. Review the replacement and confirm the write. A changed note remains for human review.
7. Reload after an external edit. Compare snapshots in **History** or use **Changes since note**. Manual reattachment preserves the original quote. Restore a prior Markdown or text snapshot from History when needed.

## Connections and cost

- OpenAI Responses, Anthropic Messages and Gemini generateContent accept the selected provider's own API key. Enter a model ID available to your account. Defaults are editable examples. Provider availability, billing and limits vary.
- For another OpenAI-compatible service, enter the full chat completions endpoint. Use HTTPS for remote services. For local servers you can leave the key blank and specify the model already installed. Only use a server you trust.
- Codex, Claude Code and GitHub Copilot CLI must already be installed on PATH and authenticated before launching the app. These experimental adapters pass the request over stdin in a temporary folder. They depend on CLI version, account access and local configuration. Review CLI permissions and hooks before use.
- Reading is local. Sending text to a provider or using a networked CLI can transfer text off the computer and incur charges. There is no built-in ChatGPT subscription sign-in. Copying a request into another service is a separate user action. No model calls run on file open.
- The app keeps entered keys in session memory until you forget them, reload or exit. Keys do not belong in drafts, comments or Git. Only the provider selected for a request receives its configured key.

## Terminal workflow

Use the same workspace root as the app. A single-file workspace uses the parent directory and restricts the queue to that file. Replace the example ID and version with values returned by list.

```sh
node cli.js ./examples list
node cli.js ./examples reply THREAD_ID 1 "Which edition should change?"
node cli.js ./examples changed THREAD_ID 2 "Updated the opening paragraph."
node cli.js ./examples export
```

List returns open and pending threads as JSON. Export includes resolved notes. The list, export, reply and changed commands never write source files. A separate agent edits the source under its own permissions. Reload the reader to see the result. A changed report records the current file digest and a message. It cannot prove an instruction was followed. The human compares the actual changes and resolves each thread.

For the same one-pass workflow from the terminal, run the following on one file. It sends the eligible notes and marked passages to Codex and applies matching edits immediately. Never run this command as a read-only check.

```sh
node cli.js ./examples/Welcome.md fix
```

The batch command always uses the installed Codex CLI, independent of the connection in Ask AI. It requires authentication and can use plan allowance. It excludes resolved notes and notes already awaiting human review. Skipped reasons are shown for this run. Review the resulting text in History. A summary describes the requested edit and does not guarantee factual correctness.

## Storage and limits

SQLite databases live under `~/.local/share/docreview/<workspace-hash>/`. Set REVIEW_HOME to override the base for both the reader and CLI. Hover over Export notes to inspect the location. Storage is local, unencrypted and includes document snapshots. Close the app and back up the full workspace data folder before moving or deleting it. Renames and moves do not migrate notes automatically. JSON exports contain private text and are for inspection, not full database restoration.

Markdown, static HTML and UTF-8 text have a 3 MiB limit. HTML uses a safe reading view without scripts, active links, images or original page styling. Text-based PDFs up to 50 MiB support selection and notes. There is no OCR or PDF version comparison. Large PDFs can take time to index. Inline diagrams support simple Mermaid flowcharts. AI requests are limited to under 120,000 characters, and selection notes to 30,000 characters. Use smaller selections for lengthy drafts.

History records distinct versions observed when a document opens or reloads. The history menu shows the latest 100 snapshots. Direct edits use file checks and temporary-file replacement. Avoid simultaneous writes by other editors. Keep original backups. Matching is conservative and can lose a highlight after substantial changes. Reattach manually before applying to a changed draft. Generated HTML is read-only. Edit the actual source separately and rebuild it.

## Verification

```sh
pnpm exec playwright install chromium
pnpm test
./test-desktop.sh
```

The last check needs the Linux build and a graphical session. Automated tests use synthetic drafts, browser-generated PDF pages, temporary SQLite stores and simulated AI responses. Live account connectivity, usage costs, signed distribution and non-Linux desktop builds are unverified.

See [requirements](REQUIREMENTS.md), [delivery stages](PLAN.md) and [early research](docs/initial-research.md). This repository is private. Public licensing remains undecided.
