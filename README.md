![ProofBrief turns a client's message into confirmed, unclear and missing points](docs/images/cover.png)

# ProofBrief

**Turns a vague client request into a clear brief, with proof for every detail.**

![Next.js 16](https://img.shields.io/badge/Next.js-16-0b1430) ![React 19](https://img.shields.io/badge/React-19-0b1430) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-0b1430) ![Gemini](https://img.shields.io/badge/AI-Gemini-0b1430) ![No database](https://img.shields.io/badge/database-none-0b1430)

ProofBrief is Team Shaurya's entry for the BriefReady problem statement in the We Code Coders hackathon.

> **Status:** working app. It has been tested with a stand-in for Gemini, not yet with the real API.

[See it](#see-it) · [How it works](#how-it-works) · [Run it](#run-it) · [Tests](#tests) · [Limits](#known-limits) · [Team](#team-shaurya)

## The problem

Project requests often arrive as a line or two, such as "I need a website for my shop, something modern." The scope, deadline, budget and definition of "done" are left unsaid, and the gaps tend to surface only after work has started.

An AI can write a brief from that line. It may also invent a deadline that the client never gave.

## The idea

**No quote, no confirmation.** AI may suggest a detail, but plain code decides if the client really said it.

| The client writes | A typical AI brief might say | ProofBrief says |
| --- | --- | --- |
| "Budget is ₹15,000" | Budget: ₹15,000 | **Confirmed**, with the quote |
| "a modern website" | Clean, minimal design | **Unclear.** Modern in which way? |
| "need it ASAP" | Deadline: 2 weeks | **Unclear.** ASAP is not a date |
| nothing about pages | Home, About, Contact | **Missing.** Ask the client |

## See it

These are screens from the app, using our own rules without AI. That is why it says "Not checked" instead of "Missing".

### Every detail is tied to the client's words

Click a point and a line leads to the exact phrase. Vague words are explained, not guessed.

![The client's message on the left, and confirmed and unclear points on the right](docs/images/review.png)

### It writes the questions for you

Up to five, the ones that block the work first, as a WhatsApp message or an email. Paste the reply, and it shows which questions were answered.

![A ready WhatsApp message with five questions](docs/images/message.png)

### It notices when the client contradicts themselves

"Actually, make it ₹25,000" is a change. A second budget with no explanation is a conflict, so ProofBrief shows both and asks.

![Two different budgets shown side by side, each with its own message](docs/images/conflict.png)

### ScopeGuard compares new requests with the agreed scope

It shows what is different. It never says that money is owed or that anybody broke an agreement. A change counts only when both sides approve it.

![The approved deadline next to the new one, with buttons to accept, reject or ask](docs/images/scope.png)

### ProofGraph shows where everything came from

Every requirement has its own number and links to its message, questions, deliverables, criteria, changes and approvals. Broken links are found automatically.

![A graph from messages to requirements to deliverables and approvals](docs/images/graph.png)

## How it works

```mermaid
flowchart LR
  M["Client's messages"] --> G["Gemini suggests<br/>details and quotes"]
  M --> R["Our own rules<br/>find the obvious ones"]
  G --> E{"Evidence checks<br/>plain code"}
  R --> E
  E -->|"quote is real,<br/>clear and complete"| C["Confirmed"]
  E -->|"vague, undecided<br/>or contradicting"| U["Unclear"]
  E -->|"nobody said it"| X["Missing"]
  E -->|"quote was invented"| D["Left out"]
  C --> B["Brief, scope<br/>and delivery plan"]
  U --> Q["Questions<br/>for the client"]
  X --> Q
  Q -->|"client replies"| M
```

Four checks decide the label, and the same input always gives the same result:

1. **Is the quote really in the message?** If not, the suggestion is left out.
2. **Does the quote support the detail?** If the AI added something, the point is Unclear.
3. **Is the wording definite?** "Modern", "maybe" and two different budgets are not.
4. **Is anything left out?** Decisions that nobody mentioned are Missing.

If Gemini fails, the app retries once and then carries on with our own rules. It says so on the screen.

More detail: [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md)

## What is inside

| Tab | What it does |
| --- | --- |
| **Review** | Points next to the client's words, with filters, search and conflicts |
| **Brief** | 16 editable sections. Our own ideas stay under Assumptions. Copy, PDF or JSON |
| **Questions** | Critical, Important and Optional questions, messages and replies |
| **Scope** | ScopeGuard: approved versions, changes and a report. The simulator tries a change on a copy first |
| **Delivery** | Acceptance criteria, tests, tasks and handover checklists |
| **Risks** | What to check, how serious it is, the proof, and what to do. Accept or dismiss each one, with a report |
| **Readiness** | A score for how clear the project is, with its formula and what to do next. It is not legal advice |
| **Decisions** | Decision records linked to requirements and the client's words. Only a named person can approve one; an old one is superseded, never deleted |
| **Client** | A private, expiring review link. The client answers, approves or asks for changes; nothing changes until you accept it |
| **Export** | Ten documents as Word, print or PDF, and copied text, with sources, date and version |
| **Write** | Ten kinds of client message, for WhatsApp or email, in a friendly, formal or concise tone. You edit, copy and send them yourself |
| **Graph** | ProofGraph: the full trace of every requirement, what depends on what, and what to settle first |
| **History** | What each message changed, saved versions, a comparison of any two, and restore |

**Your projects:** a dashboard with each project's status, readiness, progress, open questions, approvals, scope changes,
contradictions and risks. You can search, filter, sort, archive and delete. Projects are saved in your browser only.

**Project types:** website, mobile app, web application, software, UI/UX, graphic design, logo, branding, digital marketing,
content, AI, data analytics, consulting, e-commerce, video, or your own. Each one brings its own questions, usual deliverables,
dependencies, acceptance criteria and warning signs. You can change every type, and share it as a file.

It reads English best. It also knows common phrases in Hindi and Kannada, and can write its questions in all three.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/Anu5156/ProofBrief.git
cd ProofBrief
npm install
npm run dev
```

Open http://localhost:3000, choose the **Bakery** example and press **Check this request**. It works without a key.

**To switch on Gemini:** get a key at https://aistudio.google.com/apikey, copy `.env.example` to `.env.local`, and put the key after `GEMINI_API_KEY=`. Then start the app again. Git ignores `.env.local`. Never commit a key.

## Tests

```bash
npm run typecheck
npm test                          # 647 tests of the rules
npx playwright install chromium   # the first time only
npm run e2e                       # 112 browser tests, laptop and phone
```

The browser tests use a stand-in for Gemini that makes mistakes on purpose, such as inventing a quote. We wrote the test cases ourselves, so passing them is not a measure of accuracy on real messages.

## Project structure

```text
app/          Page, styles and one API route: POST /api/analyze
components/   The screens
lib/engine/   Reading and checking: evidence, rules, Gemini, vague words, contradictions
lib/          One file for each part: brief, questions, reply, scope, delivery, graph, dependencies, risks, readiness, simulator, project types
tests/        Tests of the rules
e2e/          Browser tests and the stand-in for Gemini
```

To understand the idea, start with [`lib/engine/evidence.ts`](lib/engine/evidence.ts).

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 16, React 19, TypeScript, plain CSS |
| Backend | Next.js routes for the AI check and the review links, with every input checked by Zod |
| AI | Google Gemini, with our own rules as a fallback |
| Database | None. Projects are saved in your browser (`localStorage`). Review links are small files on the server, in `.data/` |
| Tests | Vitest and Playwright |

## Known limits

- It proves that the client **wrote** something, not that we understood it. The user has the final say.
- Our own rules know common phrases only. Without Gemini, unusual wording is missed.
- Hindi and Kannada lines were drafted with AI, and a fluent speaker still has to check them.
- Projects live in one browser. They don't move to another device, clearing browser data removes them, and they aren't encrypted. Download the brief to keep a copy.
- The client has no login. The name on a reply isn't verified, so check it came from them before you accept it.
- Review links need a server with a disk that lasts, such as your own machine or a virtual server. They don't work on serverless hosting such as Vercel. A `localhost` link opens only on the same computer.
- Making a link puts a copy of the brief on that server until a week after it expires. Set `REVIEW_DIR` to choose the folder.
- Replies are checked while the app is open. There are no email notifications.
- The app keeps the last 20 versions of a project.
- On Gemini's free plan, Google may use the text to improve its products. Don't paste private details.


## Team Shaurya

- **Anushka Acharya**, team leader, [@Anu5156](https://github.com/Anu5156)
- **V Rohith**, [@RockyRohith12](https://github.com/RockyRohith12)


