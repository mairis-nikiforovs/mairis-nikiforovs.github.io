import test from "node:test";
import assert from "node:assert/strict";
import { parseQuestionImport } from "./questions.mjs";

const item = { question: " Question ", answer1: " Yes ", answer2: " No " };
const json = (items) => JSON.stringify(items);

test("maps and trims imported questions into consecutive unopened slots", () => {
  assert.deepEqual(parseQuestionImport(json([item, item]), 5), {
    q6: { text: "Question", A: "Yes", B: "No" },
    q7: { text: "Question", A: "Yes", B: "No" }
  });
  assert.equal(Object.keys(parseQuestionImport(json(Array(15).fill(item)), 0)).length, 15);
});

test("rejects malformed JSON, non-arrays, empty arrays and incorrect object fields", () => {
  for (const text of ["[", "null", "{}", "[]", json([null]), json([[]]),
    json([{ ...item, extra: true }]), json([{ question: "Q", answer1: "A" }])]) {
    assert.throws(() => parseQuestionImport(text, 0));
  }
});

test("rejects invalid text and oversized fields before returning any questions", () => {
  for (const [key, limit] of [["question", 400], ["answer1", 160], ["answer2", 160]]) {
    for (const value of [" ", null, 123, {}, "x".repeat(limit + 1)]) {
      assert.throws(() => parseQuestionImport(json([item, { ...item, [key]: value }]), 0));
    }
    assert.doesNotThrow(() => parseQuestionImport(json([{ ...item, [key]: "x".repeat(limit) }]), 0));
  }
});

test("limits imports to remaining slots and rejects a completed game", () => {
  assert.deepEqual(Object.keys(parseQuestionImport(json([item]), 14)), ["q15"]);
  assert.throws(() => parseQuestionImport(json([item, item]), 14));
  for (const index of [-1, 15, 16, undefined, 0.5]) {
    assert.throws(() => parseQuestionImport(json([item]), index));
  }
});
