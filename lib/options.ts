import type { DecisionId } from "./engine/checklist";

/** Ready answers to offer with a question. English only, until somebody can check other languages. */
export const OPTIONS: Partial<Record<DecisionId, string[]>> = {
  features: ["pay online", "send an order that you confirm", "only see the information"],
  images: ["you will send photos", "we take them", "we use stock photos"],
  text: ["you will write it", "we write it and you check it"],
  hosting: ["you already have a domain and hosting", "we set them up for you"],
  revisions: ["1 round of changes", "2 rounds", "3 rounds"],
  payment: ["half before and half after", "three parts", "all on delivery"],
};
