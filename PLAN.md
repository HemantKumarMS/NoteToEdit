# Delivery plan

Requirements are in [REQUIREMENTS.md](REQUIREMENTS.md). [Initial research](docs/initial-research.md) records the earlier market and design exploration.

For each phase, run its checks plus the existing suite, record the result here, commit and push. Use invented text, temporary storage and simulated provider responses. Never use a real key or spend credits in tests.

| Phase | Scope | Verification | Status |
| --- | --- | --- | --- |
| 0 | Requirements and sequencing | Check links and remote visibility | Complete |
| 1 | Workspace service, SQLite, revisions and CLI | Temporary workspace tests, conflicts, restart and path restrictions | Passed core and CLI tests |
| 2 | Local reading and comments | Browser smoke test, selection, persistence, navigation and PDF | Passed four checks including Chromium and PDF |
| 3 | AI, diagrams and edits | Mock provider tests, review workflow, stale edit and restore | Passed six checks with simulated AI and browser restore |
| 4 | Desktop delivery and documentation | Package, launch and run regression checks | Linux package launched and all six automated checks passed |
| 5 | Public repository launch | Create an eye-catching README with animated SVGs and project highlights, then make the repository public | Check README rendering, animation, fresh install and anonymous access |

Release criteria include offline use, no silent write on AI response, explicit approval for file edits and a check for private data in Git history. Network provider and OS compatibility results must distinguish simulated calls from live verification.

## NoteToEdit launch checks

- The reading view aligns discussions with passages and supports AI replies, a collapsible file explorer, light and dark appearance, and side-by-side revision comparison.
- All 13 automated tests passed, including the browser review workflow and single-use handoff. The Linux x64 Electron build opened the sample in a temporary profile.
- The public source uses Apache 2.0. Screenshots show synthetic discussions. The Linux binary is built locally and excluded from Git.
