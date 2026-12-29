# Handover to V Rohith

State of the project on 29 December 2026. Written with Claude, like the first version of the code.

## Start here

1. Follow **Run it** in the [README](README.md). The app works without a key, with our own rules only.
2. Open it, choose the **Bakery** example and press **Check this request**.
3. Go through the seven tabs once. The README explains each part.

## What works

- All 13 modules of our plan: input, extraction, evidence, vague words, review, brief, delivery, questions,
  conversation, replies, contradictions, ScopeGuard and ProofGraph.
- 474 rule tests and 90 browser tests pass, on laptop and phone sizes. The browser tests use a **pretend** Gemini.

## What is not done

| Task | Why it matters |
| --- | --- |
| **Test with a real Gemini key** | Nobody has done this yet. It is the biggest risk |
| Put it online (Vercel, steps in the README) | Judges need a link |
| Try it with real freelancers or clients | We have no real feedback yet |
| Ask a fluent speaker to check the Hindi and Kannada lines | They were written by AI. See `lib/engine/phrases.ts`, `impact.ts`, `lib/questions.ts` and `lib/scope.ts` |
| Update **AI disclosure** in the README with what each of us changed | The rules ask for it |

### How to test the real Gemini

1. Get a key at https://aistudio.google.com/apikey
2. Copy `.env.example` to `.env.local` and put the key there. Git ignores this file. Never put a key in code, chat or a commit.
3. Run `npm run dev`, choose **Bakery** and check the request.
4. If the orange box "The AI reader isn't available" appears, look in the terminal. It prints the kind of failure:
   `400` wrong request fields, `401` or `403` wrong key, `404` wrong model name, `429` too many requests.
   Change the model with `GEMINI_MODEL` in `.env.local`. All AI code is in `lib/engine/gemini.ts`.

## Read the code in this order

1. `lib/engine/evidence.ts`: the main idea. Finds each quote, checks it and gives the label.
2. `lib/engine/rules.ts` and `gemini.ts`: the two readers. Neither is trusted.
3. `lib/engine/ambiguity.ts` and `clash.ts`: vague words and contradictions.
4. `lib/points.ts`: what happens when the user edits something.
5. `lib/brief.ts`, `questions.ts`, `reply.ts`, `scope.ts`, `graph.ts`, `delivery.ts`: one file for each tab.
6. `components/ReviewScreen.tsx`: holds the state and connects everything.

## Before you push a change

```bash
npm run typecheck
npm test
npm run e2e     # the first time: npx playwright install chromium
```

Work on a branch and open a pull request.

## Rules we don't break

- No quote, no confirmation. Our own ideas never look like the client's words.
- ScopeGuard shows differences. It never says that money is owed or that somebody broke an agreement.
- Don't say "100% accurate". Our test cases are ones we wrote ourselves.
