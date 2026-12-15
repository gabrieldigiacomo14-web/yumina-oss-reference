---
id: GOV-CONV
title: Documentation and version-control conventions
status: proposal
version: 0.1
depends_on: []
---

# Documentation and version-control conventions

## 1. Status labels

Every document, and every section whose status differs from its document, carries exactly one label.

| Label | Meaning | Who sets it |
|---|---|---|
| `idea` | Mentioned, not yet worked out | Anyone |
| `proposal` | Worked out, with options and effects, awaiting the director | Designer (Claude) |
| `direction` | Approved in principle; details still open | Director (you) |
| `decision` | Approved; recorded in the decision log with an ID | Director |
| `specified` | Precise enough to build from: numbers, data fields, edge cases | Director approves the spec |
| `implemented` | Exists in a build | Developer |
| `tested` | Survived playtesting against its stated goals | Tester / director |
| `rejected` | Considered and turned down; kept with the reason | Director |
| `superseded` | Replaced by a later decision; links to it | Director |

Illustrative examples and numbers are marked inline with **(illustrative)**. Nothing marked illustrative is canon.

## 2. Two kinds of truth in the fiction

World documents separate:

- **Ground truth**: how the universe actually works. Players may never learn all of it.
- **Belief**: what a culture, religion or scholar thinks is true. Beliefs may be wrong, partial or contradictory, and are tagged with who holds them.

Notation: a ground-truth paragraph starts with `GT:`, a belief with `BELIEF (holder):`.

## 3. Front matter

Each document starts with:

```yaml
id: SYS-MAGIC          # stable ID, never reused
title: Magic system
status: proposal
version: 0.1
depends_on: [FND-META, FND-SIM]   # documents it relies on
affects: [SYS-COMBAT, SYS-CRAFT]  # documents that must be checked when it changes
```

`depends_on` and `affects` keep the system dependency map current. When a document changes, everything listed in `affects` gets reviewed.

## 4. Decisions and questions

- **Decision log** (`decision-log.md`): one entry per decision, `DEC-0001` onward. Each entry gives the decision, the alternatives, the reason, the date, the status and the affected documents. Decisions are never deleted; they are superseded.
- **Open questions** (`open-questions.md`): `Q-0001` onward, each with its blocking impact and the session where it should be answered.
- **Glossary** (`glossary.md`): every coined in-world or design term, with its canonical spelling and an ID.

## 5. Version control

- The design lives in Git as Markdown, so every change is dated, attributable and reversible.
- **One branch per design session.** The session's changes go in as one reviewable set. Merging it is the approval. Nothing reaches the main line without your review.
- **Design version numbers**: `0.x` while foundations are being designed; `1.0` when the first prototype's specification is complete. Minor bumps for approved sessions.
- Session records: each session adds a short entry to `07-production/session-log.md` saying what was decided, what was deferred and what comes next.
- Commit messages say what changed in the design, for example "Magic: approve four-part spell grammar (DEC-0007)".

## 6. Writing rules

- Each rule is written in one place. Other documents link to it instead of restating it.
- Each system document ends with **Interactions** (which systems it touches and how) and **Open questions** (links into the register).
- Each system document separates **Long-term vision** from **First-prototype scope**.
- Numbers in system documents are placeholders until a balancing pass marks them `specified`.
