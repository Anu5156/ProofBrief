# How ProofBrief works, in detail

The [README](../README.md) has the short version.

## How it works

1. The browser sends the project's messages, oldest first, to `POST /api/analyze`.
2. Gemini suggests points as JSON, each with a quote (`lib/engine/gemini.ts`). The answer is checked
   against a schema (`lib/engine/parse.ts`).
3. Our own rules look for obvious points too (`lib/engine/rules.ts`).
4. Compound requirements are split, but only if no part loses its meaning (`lib/engine/split.ts`).
5. **Evidence checks** test every suggestion with plain code (`lib/engine/evidence.ts`):
   1. Is the quote really in a message? If not, it is removed.
   2. Does the quote support the detail? If not, it is Unclear.
   3. Is the wording definite? "Modern", "maybe" and "by Friday" are Unclear. So are two
      amounts or dates that disagree.
   4. Is a checklist decision left out? Then it is Missing.
6. The browser checks every quote again, then shows the labels, brief and questions.

After the checks, one more rule applies (`settleOrders` in `lib/engine/evidence.ts`). An order point that was Unclear only
because payment was not mentioned is settled when the client says customers pay online. "Cash only", a refusal or a "maybe"
does not settle it.

| If the AI | The app |
|---|---|
| fails or times out | retries once, then uses our own rules alone |
| returns an answer that is cut off, or has bad points | retries once, then keeps the good points |
| can't be read at all | does the same as a failure |

In each case it says so on screen, and Missing becomes "Not checked".

### Who stands behind a detail

| Shown as | Meaning | Confirmed? |
|---|---|---|
| Client wrote it | The quote passed every check | Yes |
| Reported by you | The user says the client told them another way, and must say when and how | Yes |
| Your reading | The user says the quote already settles it, and must say why | Yes |
| Our suggestion | The team's own idea | No. It stays open, and we ask the client |
| AI guess | A detail the client never wrote | Never. It is shown as rejected |

- Every label change needs a reason, except a suggestion or an undo. The first label and its quote are always kept.
- In the brief, new words for the same fact are fine. A different fact becomes our suggestion, and the
  point opens again.
- Reading confidence is counted from facts, such as whether the AI and our rules both found a point
  (`lib/confidence.ts`). It never affects a label.
- The history lists every change and every lost quote (`lib/history.ts`). It is in the JSON download.

### The review screen

The client's words are on one side and the points on the other. `lib/view.ts` decides which points show:

- **Next step** (`components/NextStep.tsx`): one line that says what to do now: get answers, check a reply or agree the scope.
- **Filter** by Confirmed, Unclear, Missing, Still open or Edited by you.
- **Search** names, values, quotes, questions and reasons.
- **Sort** by label, topic, importance or order in the messages.
- **AI suggestions left out** lists what the AI said and we did not use. It is never mixed with the points.
- **Keyboard:** up and down arrows, Home and End move through the list, `/` opens search, Escape clears it.
- **Phone:** one side at a time, with a button to switch.

Filters and sorting never change a label, the brief or the questions.

### The brief

`lib/brief.ts` builds 16 sections from the points. The preview, the copied text, the PDF and the JSON all use it.

- An open or empty field says "To be confirmed".
- Our own ideas appear only under Assumptions. This includes anything typed over the client's words, and any
  deliverable reworded to mean something else.
- Out of scope holds only what the client ruled out. Without that, the section is left out.
- The overview is written by plain code from confirmed details. If the user rewrites it, it is marked "our wording".
- A requirement added by the user needs a reason ("the client told me on a call"), or it stays an assumption.
- A removed requirement can be put back, and the preview warns if the client had written about it.
- "Save as PDF" uses the browser's print window, so Hindi and Kannada print correctly.

### Delivery and the definition of done

`lib/delivery.ts` writes criteria, tests, tasks and checklists from the confirmed points.

- A criterion counts as the client's only if it is in their own words ("50 products"), was reported with a reason,
  or was marked as agreed with a reason. Everything we write is "Proposed".
- If a criterion changes, its agreement and its test result no longer count.
- A requirement with no fair way to measure it gets no criterion. It is listed, so the user can ask the client.
- A criterion with a vague word can't be agreed or tested.
- Open points have no criteria at all.
- The project is done when every condition at the top of the tab is met. Nobody can tick those by hand.

### Questions

`lib/questions.ts` turns open points into questions. `lib/engine/impact.ts` says how much each decision matters and why.

- **Critical, Important, Optional.** Decisions that block the work come first. Two different answers are always critical.
- **At most five** are picked. The user can swap them, but never send more than five at once.
- A question that depends on another open answer comes after it, and says so.
- Two points with the same question become one question.
- Confirmed points are never asked about. If the user's own wording asks for a confirmed detail, we warn them.
- WhatsApp messages and emails come in a friendly and a formal tone, in English, Hindi and Kannada. The app sends nothing.

### Several messages, one conversation

The engine reads messages in order. Every point keeps a trail: new, said again, clarified, updated, not wanted, contradicted.

- "Actually the budget is ₹20,000" **updates** the budget, because the client says it is a change.
- "The budget is ₹20,000" after "₹15,000" is a **contradiction**. The point becomes Unclear and we ask.
- "Drop the newsletter" turns a request into an exclusion. "Don't drop the newsletter" doesn't.
- After the user presses "I sent this", numbered replies are matched to the questions. A match is only a suggestion.
- A linked answer goes through the same evidence checks. "Soon" never settles a deadline. "Yes" only agrees to our own suggestion.
- Earlier states in Compare are ProofBrief's reading at that time. "Now" includes the user's changes.

`lib/engine/evidence.ts` writes the trail. `lib/conversation.ts` reads it.

### The reply loop

1. Pick up to five questions and send the message yourself. Press "I sent this".
2. Paste the reply under Questions, Replies. It becomes a new message, so it is evidence like any other.
3. Each question is Answered, Partly answered or Not answered, with its label before and after.
4. "Write the next message" asks only about what is left, and about the unclear part of each answer.

- An answer that names its question by number ("2. Pay online") and passes every evidence check is filled in for the user.
  Any other match waits for the user.
- "This is wrong" undoes one reading. The point goes back to what the client said before. A new check doesn't bring the
  wrong reading back, but newer messages still count.
- The questions we sent go to the AI as context. It may not quote them, and the evidence checks would reject it if it did.

`lib/reply.ts` compares questions and replies. `withoutSteps` in `lib/points.ts` undoes a reading.

### Contradictions

`lib/engine/clash.ts` answers one question in plain code: can these two statements both be true? It covers page counts,
features, budgets, deadlines, quantities, technology, looks, responsibilities, payment, delivery, approval, revisions and
hosting, across messages and inside one message.

- **A change** says so: "Actually", "instead", "make it", "we changed our mind". The newer statement counts, and the word
  that proves it is shown.
- **A contradiction** doesn't. The point becomes Unclear, both statements stay with their proof, and we ask. We never pick one.
- The user records the final decision with a reason: this one, both, or something else. If the client later writes something
  different, the point opens again.
- `tests/clash.test.ts` holds 22 real conflicts, 8 changes of mind and 16 messages that only look like a conflict.

It reads what is written. It can't know that a budget is too small for the work.

### ScopeGuard

1. The user saves version 1 of the scope, and writes when and how the client approved it.
2. Every later message is compared with the latest version (`findChanges` in `lib/scope.ts`).
3. The user accepts, rejects or asks. The client's answer is recorded with when and how they gave it.
4. Only changes that **both** sides approved go into the next version. Earlier versions never change.

- It shows differences. It never says that money is owed or that somebody broke an agreement. A test checks the wording.
- "May add work" is a sign with a reason, such as "The new date is earlier, for the same work". It is not a verdict.
- An answer to a decision that was open when the scope was approved is marked "Was still open", not as a new demand.
- An unclear request can't be accepted. The client has to explain it first.
- Only the user writes what a change means for time or price.
- The client has no account here. The user records their answer. Versions are saved with the project in this browser.
  Download the report or the JSON to keep a copy elsewhere.

### Agreement simulator

`lib/simulate.ts` answers "what if?" on a copy of the project. Open it under Scope, Simulator.

1. The user picks one or more changes: add or remove a feature or deliverable, change the pages, the deadline or anything else.
2. The copy goes through the same code as the real project: delivery plan, dependencies, risks, readiness and ScopeGuard.
   The screen shows both results side by side, with every requirement, link, criterion and scope item that is touched.
3. The user discards it, or turns it into a numbered change request (CR-001).
4. The request changes nothing either. The user sends it, records the client's answer with when and how, and only an approved
   request can be put in the project. ScopeGuard then offers the next version. Earlier versions never change.

- New wording goes through the same checks as the client's words. "A modern gallery" isn't clear, so it can't become a request.
- After an approved request, the point is "Reported by you", because the proof is the user's record, not a quote.
- If the project has changed since the request was written, it has to be simulated again.
- It can't say how many days or how much money a change costs. Only the user writes that.
- An open simulation is never in the brief or the downloads. Change requests are in the JSON.

### ProofGraph

`lib/graph.ts` joins everything the other parts recorded. Each requirement has a number (REQ-001) that is never reused.

- **Links:** the client's words, questions, decisions, deliverables, acceptance criteria, changes, approvals and dependencies.
- **Without the client's words:** confirmed by the user's report, not by a quote. It is allowed, but it is shown.
- **Broken links** are looked up again each time: a quote that is not in its message, a deliverable with no requirement,
  an open point that nobody asks about, or an approved item that the project lost.
- **Gaps** are missing pieces, such as a requirement that nobody can check.
- The graph, the table, the text and the CSV use the same data. Client text can't run as a formula in a spreadsheet.

### Dependencies

`lib/dependencies.ts` works out what depends on what. Open it under Graph, Dependencies.

- **Where links come from:** a fixed table of what is usual, the words of a requirement ("pay online" and "Razorpay"), and
  the user. The table is general knowledge about projects, not a finding about this client.
- **Kinds:** basis, technical, content, outside service, approval and delivery. Each link has a reason.
- **Solid links block.** You can't settle one before the other. **Dotted links** only say that a change may reach further.
- **Impact** is the share of the other requirements that a change can reach: high from 40%, medium from 15%. These limits are
  our own choice. It is a sign of where to look, not a measure of the work.
- **Settle these first** puts the decision that holds up the most at the top, and never before one it needs.
- **Circles** can only come from links the user adds. They are shown with the links to remove.
- The user can add, remove and put back links. The history lists what was added and removed.
- The question order and ScopeGuard use the same links.

### Risks

`lib/risks.ts` finds risks with plain code, from what the other parts already know. No AI is involved.

- **Kinds:** deadline, budget, missing content, responsibilities, outside services and accounts, integrations, deliverables,
  conflicts, approval and scope growth.
- **Severity** starts from how much the decision matters (`lib/engine/impact.ts`). It goes up one step if other requirements
  can't go on without it. A conflict or a circle is always high. The reason is shown on every risk.
- **Evidence** is the client's words with the message number. If there are none, the risk says that we found nothing.
- **Accept** means "I know, and I go on". **Dismiss** means "this isn't a risk here". Both need a reason. If the facts change,
  the risk opens again.
- **Resolved** is never ticked by hand. A risk is resolved when its cause is gone, and it says how.
- ProofBrief can't check if an outside service or account really works. It only knows what the user marked as ready.
- These are fixed rules, not predictions. A short list doesn't mean that nothing can go wrong.

### Readiness score

`lib/readiness.ts` holds the whole formula. It is plain arithmetic: no AI, and the same project always gets the same score.
The Formula view in the app is written from the same tables.

| Part | Share | How it is counted |
|---|---|---|
| Deliverables | 15% | Points about pages, items, numbers and handover |
| Functional requirements | 15% | Points about the project, features, services, quality and technology |
| Deadline | 15% | The point about the deadline |
| Responsibilities | 10% | Points about text, photos, accounts, tasks and who approves |
| Acceptance criteria | 15% | Agreed 100, proposed 50, nothing to check 0. The definition of done counts as one more thing |
| Dependencies | 10% | Free 100, waits for material or access 50, waits for an open decision 0 |
| Contradictions | 10% | 100, minus 50 for each contradiction and 25 for each scope change that isn't settled |
| Budget and other terms | 10% | Points about budget, payment, changes, look, limits, goals and testing |

1. **One point:** 100 if the client wrote it, 80 if it rests on the user's word, 40 if unclear, 0 if missing or contradicting.
   Critical decisions count three times, important ones twice, optional ones once.
2. **The score** is the average of the parts with their shares, rounded down. A part that the project doesn't have is left out,
   and the others grow to fill the gap.
3. **Limits:** at most 59 with an open contradiction or a circle, and at most 79 with an open critical decision.

- Each item shows how much it takes off. All of them together with the average make 100. A test checks this.
- The score is worked out again after every reply, edit and scope version. The app lists each move and its cause.
- We chose the numbers ourselves. They were not measured on real projects.
- The score never says that a contract is complete. The notice is on the screen, in the report and in the JSON, and a test checks
  that no level sounds like a legal go-ahead.

### Project types

`lib/template-data.ts` holds 16 built-in types, and `lib/template.ts` says what a type is. For each type there are:

- **Questions** that only this kind of project needs, on top of the standard ones. Standard questions can be left out or reworded.
- **Usual deliverables**, shown in Delivery. If the user suggests one, it becomes a question for the client, never a fact.
- **Typical dependencies**, **acceptance criteria** (always "Proposed") and **warning signs** (words such as "guaranteed", shown under
  Risks with the client's quote).

A type decides what we ask. It never decides what the client said:

- If the client uses a word about a special question, the point is Unclear with that quote. A word is a lead, not an answer. A test
  tries every word of every type.
- If nobody mentions it, the point is Missing.
- Detect chooses the type from the message, with plain code. The user can always pick another one.
- Every type can be changed, copied, brought back to the original, or saved as a file. A file from somebody else always comes in as a
  new type, and is checked before it is used.
- The user's types are kept in the browser (`localStorage`).
- An open project keeps the type as it was when the messages were read. "Edit details" and "Save details" use the new version.
- The built-in types are general knowledge, written by us with AI. They were not measured on real projects.

### Vague words

`lib/engine/ambiguity.ts` holds the words, and for each one:

- what it could mean, and what to ask the client for
- what settles it. "Fast" is flagged, but "fast, under 3 seconds" is not. "Modern" is flagged, but
  "modern, like apple.com" is not
- when it means something else, such as "fast food", "modern art" or a name such as "Modern Bakery"

The user can mark a word as resolved by saying what it means and how they know. When the last word of a
point is resolved, the point is confirmed as reported by the user, never as the client's own words.

### What it looks for

24 kinds of requirement in 6 topics, listed in `lib/engine/checklist.ts`. Up to 11 of them, depending
on the project, are asked about when missing. The rest, such as technology or payment terms, are
recorded only if the client mentions them, so the question list stays short.

The same requirement said twice becomes one point that lists every place it was said. Two different
budgets or dates become one Unclear point that shows both.

## Where things are

| Path | What it does |
|---|---|
| `components/` | The screens. `ReviewScreen.tsx` holds all edits the user makes |
| `components/Thread.tsx` | The line that ties a point to the client's words |
| `lib/engine/` | The backend: AI call, rules, checklist, vague words and evidence checks |
| `components/Messages.tsx` | Adding and removing messages, with a warning before proof is lost |
| `lib/project.ts` | Project id, categories, message sources and time order |
| `lib/language.ts`, `lib/input.ts` | Language detection, and checks for empty or meaningless text |
| `lib/engine/phrases.ts` | Client questions in English, Hindi and Kannada |
| `lib/points.ts` | Label rules, brief text, question order, and keeping edits when messages change |
| `components/PointDetail.tsx` | Proof checks, label changes and reasons |
| `lib/schema.ts` | The contract between frontend and backend |
| `app/api/analyze/route.ts` | The server route: limits, errors, final safety check |

## Messages to the client

- `lib/compose.ts` writes them with plain code from the open project. No AI is used, so nothing new can be invented.
- Confirmed points, open questions and your own suggestions stay under separate headings. Only finished work is listed as delivered.
- There is no send button, mail link or WhatsApp link. The user copies the text.
- The user's edit is kept for each kind, format and tone. If the project changes afterwards, the screen says so.
- The Hindi and Kannada lines were drafted with AI. Field names and confirmed values stay as they are in the project.

## Saved projects and the dashboard

- `lib/workspace.ts` saves each project in `localStorage` after every change. Only a review link, made by the user, sends a copy of the brief to the server.
- A saved entry is checked before it is opened. A damaged one is left in place and not listed.
- The address bar holds only the project's random id, so a refresh or the Back button stays in place.
- Status, in this order: scope changed, waiting for approval, needs answers (something important or contradicting is open), clarifying, done, in progress (scope approved), ready to agree.
- Progress counts the work marked done on the Delivery tab.
- If two tabs edit the same project, the last change wins.

## Decisions

- `lib/decisions.ts`. A decision is proposed, awaiting client approval, approved, rejected or superseded, and every status change is kept with who and when.
- Approving or rejecting needs a person's name and how they said it. The AI reader has no code path to a decision.
- A replaced decision stays approved until its replacement is approved. Then it is marked superseded.
- A decision is flagged when a requirement behind it changes or has an open scope change.

## Versions

- `lib/versions.ts`. A version is saved at the start, when the conversation or approved scope changes, before a restore, and when the user asks.
- Comparing shows added, removed and modified lines, requirements, labels, criteria, scope, decisions and messages, in words as well as colour.
- Restoring puts back the brief, requirements, conversation and criteria. It never removes history, decisions or approved scope.

## Documents

- `lib/documents.ts` builds each export from the open project. The screen, the copied text, the Word file and print all come from the same data.
- `lib/docx.ts` writes the Word file itself, without a library. PDF is made by the browser's print dialog.

## Client review links

- The link is `/review/<id>#<key>`. The part after `#` isn't sent to the server by the browser; the page sends the key in a header.
- The server stores hashes of the key, the owner's key and the optional access code. Ten wrong codes lock the link.
- The client gets the brief, open questions, requirements, deliverables and decisions awaiting approval. Risks, notes and history are not sent.
- Each item in a reply waits for the freelancer to accept it or set it aside. A change request is added as a message, so ScopeGuard compares it with the approved scope. The approved scope is saved only by the freelancer.
- Deleting a project removes its links from the server.

## Input and projects

- One project holds up to 20 messages of 5,000 characters each, and 30,000 in total.
- Each message has a source (chat, email, notes) and a time, which sets the order.
- Each quote names its message, so proof always points to the right place.
- The category (website, app, design and so on) changes which decisions are checked.
- Adding or removing a message checks the project again. Answers the user typed stay.

