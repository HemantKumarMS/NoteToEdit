# Local document reviewer requirements

A writer should be able to open a draft, mark several passages, ask their chosen AI for help, and decide which edits to keep. Developers should be able to review generated docs with a terminal agent. Reading and annotation must work offline without an account.

## Acceptance criteria

1. Open a folder or single file and navigate Markdown, static HTML, text and PDF. Render local content safely. Keep the user's originals untouched while reading. Provide a sample that needs no key.
2. Store review threads and revision snapshots in private local SQLite storage outside the selected project. Keep comments across refresh and restart. Preserve quotes and context, support replies, resolve and reopen. Uncertain anchors need manual intervention.
3. Give a terminal agent a JSON queue, a way to reply and a way to report a change for human review. Preserve history and provide export. Track external edits. Show the reader the actual difference.
4. Support user-provided OpenAI, Anthropic and Gemini keys, a compatible endpoint and installed agents. Let the user request a critique or a suggested edit, then preview, reject or apply it. No automatic paid calls. Show what leaves the machine and where it goes. Never write keys to the review database or browser storage.
5. Allow AI diagram suggestions and offline diagram rendering. For PDF and HTML, protect originals and offer suggested text for copying. For Markdown and plain text, reject stale changes, save recovery copies and require a human action to write.
6. Make one-click Codex batch editing the primary action for open Markdown and text comments. Treat that action as approval for the current file. Keep individual preview available. Save specific explanations and before/after text in collapsed resolved threads. Preserve unclear notes, reject stale batches and support restoring the last batch.
7. Offer desktop launch and browser fallback, setup instructions and reproducible tests. Keep the repository private and exclude personal data, credentials and runtime artifacts.

## Later decisions

ChatGPT account authorization requires a separate eligibility and distribution review. Defer cloud sync, billing, public release, OCR, editing PDF layouts, generated-site source maps and multi-user access. A private build must not imply a public license or subscription entitlement.
