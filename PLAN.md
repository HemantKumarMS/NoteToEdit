# Delivery plan

Requirements are in [REQUIREMENTS.md](REQUIREMENTS.md). [Initial research](docs/initial-research.md) records the earlier market and design exploration.

For each phase, run its checks plus the existing suite, record the result here, commit and push privately. Use invented text, temporary storage and simulated provider responses. Never use a real key or spend credits in tests.

| Phase | Scope | Verification | Status |
| --- | --- | --- | --- |
| 0 | Requirements and sequencing | Check links and remote visibility | Complete |
| 1 | Workspace service, SQLite, revisions and CLI | Temporary workspace tests, conflicts, restart and path restrictions | Passed core and CLI tests |
| 2 | Local reading and comments | Browser smoke test, selection, persistence, navigation and PDF | Passed four checks including Chromium and PDF |
| 3 | AI, diagrams and edits | Mock provider tests, review workflow, stale edit and restore | Passed six checks with simulated AI and browser restore |
| 4 | Desktop delivery and documentation | Package, launch and run regression checks | Linux package launched and all six automated checks passed |

Release criteria include offline use, no silent write on AI response, explicit approval for file edits and a clean private Git history. Network provider and OS compatibility results must distinguish simulated calls from live verification.
