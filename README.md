![ProofBrief turns a client's message into confirmed, unclear and missing points](docs/images/cover.png)

# ProofBrief

**Turns a vague client request into a clear brief, with proof for every detail.**

![Next.js 16](https://img.shields.io/badge/Next.js-16-0b1430) ![React 19](https://img.shields.io/badge/React-19-0b1430) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-0b1430) ![Gemini](https://img.shields.io/badge/AI-Gemini-0b1430) ![No database](https://img.shields.io/badge/database-none-0b1430)

ProofBrief is Team Shaurya's entry for the BriefReady problem statement in the We Code Coders hackathon.

**Live:** https://proofbrief-production.up.railway.app · **Code:** https://github.com/Anu5156/ProofBrief

> **Status:** working app, deployed. Automated tests use a stand-in for Gemini. The real API has been checked by hand with a few made-up messages only.

[Try it](#try-it-in-two-minutes) · [See it](#see-it) · [How it works](#how-it-works) · [Run it](#run-it) · [Deploy](#deploy-it) · [Tests](#tests) · [Limits](#known-limits) · [Roadmap](#roadmap) · [Team](#team-shaurya)

## Try it in two minutes

No account or key is needed. Leave the AI box unticked to use our own rules only.

1. Open the [live app](https://proofbrief-production.up.railway.app). If a project list shows, press **New project**.
2. Choose **Bakery**, then **Check this request**.
3. Press a highlighted phrase to see why it has its label.
4. In the next step box, press **See the questions**.
5. Under the message, press **I sent this**, then **Paste the reply**.
6. Paste `Customers can pay online with UPI` and press **Read this reply**. "Order cakes" becomes Confirmed.
7. Open **Client**, add your name and press **Create link** to see what your client gets.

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

Click a point and a line leads to the exact phrase. Vague words are explained, not guessed. A next step box says what to do now.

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

If the client says customers pay online, the question "pay online, or send an order?" is settled and not asked again. "Cash only", a refusal or a "maybe" does not settle it that way.

If Gemini fails, the app retries once and then carries on with our own rules. It says so on the screen.

More detail: [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md)

## What is inside

| Tab | What it does |
| --- | --- |
| **Review** | A next step guide, and points next to the client's words, with filters, search and conflicts |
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

## Teams, languages and privacy

### Team workspaces

Open **Team**, make a workspace and send teammates a private invite link. There are no passwords. From a project's **Team** tab, share its requirements, deliverables and open questions to the board.

| Role | Can do |
|---|---|
| Owner | Everything, including roles, removing people and deleting the workspace |
| Manager | Share projects, assign work, add tasks, invite members and viewers, mark notes for the client |
| Member | Change the status of their own work, write comments and internal notes |
| Viewer | Read only |

Every change is checked on the server and written to the audit history (the latest 2,000 entries). Comments and notes are internal. Only a note that an owner or manager marks for the client goes into the next review link, after the project's Team tab has been opened. The board is shared; editing the brief itself is not, so each project stays in its owner's browser.

The invite link works once, for 7 days. Sign-in is a cookie that page scripts can't read, and lasts 14 days. The owner gets a recovery key, shown once.

### Languages

English, Hindi, Kannada and mixed messages are read. Quotes stay exactly as the client wrote them, and the **Language** tab checks every one against its message. Questions use the client's language, or the one you choose.

The finished brief can be translated. Headings come from our own list. Tool names, numbers, amounts and quotes are held back from the translator; a line that loses one is left as written. It is machine translation, so ask a reader of that language to check it.

### Security and privacy

- The Gemini key stays on the server.
- Nothing goes to Gemini until you tick the box. Without it, only our own rules run.
- Before sending, phone numbers, email addresses, UPI, PAN, ID and card numbers, keys and passwords are replaced with placeholders. **Names and postal addresses are not.**
- Pasted messages are treated as material, never as instructions, and text that looks like an instruction is flagged.
- Requests are validated, limited in size and rate, and refused if they come from another site. Security headers include a Content Security Policy.
- Errors are logged by place and kind only, not with message text.
- **Privacy** on the projects screen sets how long projects are kept, and deletes all your data.
- A person must approve: the AI can't approve a decision, accept a client reply or confirm a point on its own.

### How the AI processes data

| When | What is sent to Google's Gemini API | What is not sent |
|---|---|---|
| Checking a request | The message text with the items above hidden, the project type and the questions asked earlier | Project title, notes, decisions, risks, team data |
| Translating a brief | The brief's lines with the items above, tool names, numbers and quotes held back | Original messages as a whole |

The app keeps no copy of either on its server. Google's own terms decide what Google keeps; on the free plan it may use the text to improve its products.

## Files, exports and other tools

- **Bring in files:** add up to 5 `.txt`, `.pdf`, `.docx` or `.eml` files (4 MB each), or paste a WhatsApp export. You tick who the client is, so only their words count. Long conversations are fitted to 20 messages and 30,000 characters, and the app says what it left out. Scanned PDFs and images are not read. The file checks are not a virus scanner.
- **Export:** Word, PDF (through Print), plain text, JSON, a requirements CSV and a software requirements specification.
- **Backup:** download all projects from the dashboard and restore them in another browser. The file isn't encrypted.
- **API:** set `PROOFBRIEF_API_KEY` (20 characters or more), then `POST /api/v1/analyze` with `Authorization: Bearer <key>` and `{ "messages": ["…"] }`. Gemini is used only if you add `"ai": true`.
- **Webhook:** set `WEBHOOK_URL` to be told when a client replies on a review link. It sends the link ID and time, never client text. With `WEBHOOK_SECRET`, the body is signed in `X-ProofBrief-Signature`.

The analysis runs in three tracked steps (read with AI, check the evidence, verify the result). These are steps in one pipeline, not separate AI agents.

## Quality, testing and insights

**Checks on every AI answer.** The answer must match a fixed JSON shape. A quote that isn't in the message is rejected, repeats are counted once, and a date that doesn't exist (31 February) is never confirmed. If Gemini is out of quota, too slow, refused or unreadable, the app says which and uses its own rules.

**Insights** (`/insights`) shows the benchmark, your correction rate, question ratings, analysis time and readiness changes. Server usage, tokens, cost, failure rates and feedback open with `INSIGHTS_KEY`. Cost is shown only after you set the token prices in `.env.local`.

### Benchmark

120 made-up requests in [`benchmark/dataset.ts`](benchmark/dataset.ts), labelled by us. Rules only, without Gemini:

| Measure | First run | After fixes |
|---|---|---|
| Requirement precision | 92.1% | 92.1% |
| Requirement recall | 85.3% | 85.3% |
| Quotes matching the message | 100% (155 of 155) | 100% (155 of 155) |
| Confirmed when it shouldn't be (lower is better) | 12.5% | 10.3% |
| Contradictions found | 42.9% (6 of 14) | 42.9% (6 of 14) |
| Scope changes found | 7 of 8 | 7 of 8 |

The fixes were made after seeing these cases, so the second column is on the hopeful side. None of this measures accuracy on real client messages. The weakest part is contradictions: more than half are missed.

```bash
npm run benchmark                 # rules only
npm run benchmark:ai              # with Gemini, needs your key. Not run yet.
```

### User testing

Not done yet. To do it: ask a freelancer to open the demo project, find an unclear point, and copy the questions, without help. Note where they stop, then ask them to press **Give feedback**.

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

## Deploy it

The live app runs on [Railway](https://railway.com) with a storage volume, so review links and team boards survive a new deployment.

1. Create a service from this code. It builds with `npm run build` and starts with `npm start`.
2. Add a volume, for example at `/data`.
3. Set these variables:

| Variable | Example | Why |
|---|---|---|
| `GEMINI_API_KEY` | your key | Turns on the AI reader. Optional |
| `GEMINI_MODEL` | a current Gemini model | Optional. The default is in `.env.example` |
| `REVIEW_DIR` | `/data/reviews` | Keeps review links |
| `TEAM_DIR` | `/data/teams` | Keeps team boards |
| `METRICS_DIR` | `/data/metrics` | Keeps the Insights numbers |

With the Railway CLI, `railway up` deploys the folder you are in. Run one copy of the app only.

## Tests

```bash
npm run typecheck
npm test                          # 752 tests of the rules, routes, teams, privacy and benchmark
npx playwright install chromium   # the first time only
npm run e2e                       # 144 browser tests, including keyboard, tablet and accessibility
```

The browser tests use a stand-in for Gemini that makes mistakes on purpose, such as inventing a quote. We wrote the test cases ourselves, so passing them is not a measure of accuracy on real messages.

## Project structure

```text
app/          Pages, styles and API routes
benchmark/    The 120 labelled cases and the scoring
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
| Backend | Next.js routes for the AI check, file reading, the API and the review links, with every input checked by Zod |
| AI | Google Gemini, with our own rules as a fallback |
| Database | None. Projects are saved in your browser (`localStorage`). Review links and team workspaces are small files on the server, in `.data/` |
| Tests | Vitest and Playwright |

## Known limits

- It proves that the client **wrote** something, not that we understood it. The user has the final say.
- There are no user accounts and no database. Cloud document import and project-management tool integrations are not built.
- Our own rules know common phrases only. Without Gemini, unusual wording is missed.
- Team workspaces, like review links, need a server with a disk that lasts and one running copy of the app. Use https, so the sign-in cookie is protected.
- Anyone holding an unused invite link can join with it, so send it privately.
- Rate limits count by the address a proxy reports, and reset when the app restarts.
- Stored files on the server are not encrypted.
- Hiding personal details uses patterns, so it can miss some.
- Hindi and Kannada lines were drafted with AI, and a fluent speaker still has to check them.
- Projects live in one browser. They don't move to another device, clearing browser data removes them, and they aren't encrypted. Download a backup to keep a copy.
- The client has no login. The name on a reply isn't verified, so check it came from them before you accept it.
- Review links need a server with a disk that lasts, such as your own machine or a virtual server. They don't work on serverless hosting such as Vercel. A `localhost` link opens only on the same computer.
- Making a link puts a copy of the brief on that server until a week after it expires. Set `REVIEW_DIR` to choose the folder.
- Replies are checked while the app is open. There are no email notifications.
- The app keeps the last 20 versions of a project.
- On Gemini's free plan, Google may use the text to improve its products. Don't paste private details.


## Roadmap

Three improvements are planned for Round 3. None of them is built yet.

| Improvement | Why | Done when |
|---|---|---|
| **Meaning and contradiction checker**: a second Gemini pass that tests whether each quote supports its point, and finds clashes. The user decides | A real quote can still be read wrongly, and only 6 of 14 contradictions are found | On 30 new cases, fewer wrong confirmations than the rules alone, with both scores published |
| **Screenshots and voice notes as evidence**: turned into text that the user checks | Clients send chat screenshots and Hindi or Kannada voice notes | On the live link, a screenshot or short voice note becomes checked text, and each point links to it |
| **Accounts and a real database**: sign-in, access control and sync | A project lives in one browser | Sign in on a laptop, open the project on a phone, and another account cannot read it |

Round 3 also tests bad input, empty screens and repeated tries. After that: interviews with people who take client work, and a measure of the time from paste to copied questions.

## How AI was used

Much of the code and documentation was written with AI coding assistants, including Claude, ChatGPT, Google Gemini. While it runs, the app can use Google Gemini to read messages, only if the user allows it.

## Team Shaurya

| Person | Work area |
|---|---|
| **Anushka Acharya**, team leader, [@Anu5156](https://github.com/Anu5156) | Core engine: request reading and proof checks, brief, questions, contradictions, ScopeGuard, ProofGraph, delivery checklists, risks, readiness score, simulator |
| **V Rohith**, [@RockyRohith12](https://github.com/RockyRohith12) | Product, sharing and quality: project types, message writer, dashboard, decisions and history, exports, client review link, teams, languages, privacy, AI checks, benchmark, interface, deployment |


