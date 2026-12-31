import { describe, expect, it } from "vitest";
import { buildAnalysis } from "../lib/engine/analyze";

const order = (...texts: string[]) => {
  const messages = texts.map((text, i) => ({ id: `m${i + 1}`, text }));
  const a = buildAnalysis({ messages, category: "auto", language: "auto" } as never, null);
  return a.points.find((p) => p.field === "Order cakes")!;
};
const ASK = "Customers should be able to order cakes.";

describe("an order question the client has answered", () => {
  it("stays open while nothing is said about paying", () => expect(order(ASK).status).toBe("unclear"));
  it("is settled by a later reply", () => expect(order(ASK, "Customers can pay online with UPI.").status).toBe("confirmed"));
  it("is not settled by cash only", () => expect(order(ASK, "Cash on delivery only.").status).toBe("unclear"));
  it("is not settled by a refusal", () => expect(order(ASK, "We don't need online payment.").status).toBe("unclear"));
  it("is not settled by a maybe", () => expect(order(ASK, "Maybe customers can pay online.").status).toBe("unclear"));
});
