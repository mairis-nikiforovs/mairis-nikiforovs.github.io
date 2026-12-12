import test from "node:test";
import assert from "node:assert/strict";
import { newGame, openNext, placeBet, lockBets, revealAnswer, undoReveal, finishGame } from "./game.mjs";

function lockedGame() {
  const question = { text: "Question", A: "Yes", B: "No" };
  let game = openNext(newGame("run", { q1: question, q2: question }), "question-1");
  game = placeBet(game, "player1", { questionId: "question-1", answer: "A", amount: 600 });
  game = placeBet(game, "player2", { questionId: "question-1", answer: "B", amount: 150 });
  game = placeBet(game, "player3", { questionId: "question-1", answer: "A", amount: 150 });
  return lockBets(game);
}

test("undo restores winners and losers without changing bets or input state", () => {
  const locked = lockedGame();
  const revealed = revealAnswer(locked, "A");
  const snapshot = structuredClone(revealed);
  assert.deepEqual(Object.values(revealed.players).map(p => p.points), [3600, 2850, 3150]);
  assert.deepEqual(undoReveal(revealed), locked);
  assert.deepEqual(revealed, snapshot);
});

test("correcting the answer recalculates from original scores, and repeated undo does not drift", () => {
  const locked = lockedGame();
  const corrected = revealAnswer(undoReveal(revealAnswer(locked, "A")), "B");
  assert.deepEqual(Object.values(corrected.players).map(p => p.points), [2400, 3150, 2850]);
  assert.deepEqual(undoReveal(corrected), locked);
  assert.equal(undoReveal(undoReveal(corrected)), undefined);
});

test("undo is rejected outside the revealed phase, including after advancing or finishing", () => {
  assert.equal(undoReveal(null), undefined);
  assert.equal(undoReveal(newGame("run")), undefined);
  const locked = lockedGame();
  assert.equal(undoReveal({ ...locked, current: { ...locked.current, phase: "open" } }), undefined);
  assert.equal(undoReveal(locked), undefined);
  const revealed = revealAnswer(locked, "A");
  assert.equal(undoReveal(openNext(revealed, "question-2")), undefined);
  const final = { ...revealed, current: { ...revealed.current, index: 14 } };
  assert.deepEqual(undoReveal(final).current, { ...locked.current, index: 14 });
  assert.equal(undoReveal(finishGame(final)), undefined);
});

test("undo on a later question preserves points earned on earlier questions", () => {
  let game = openNext(revealAnswer(lockedGame(), "A"), "question-2");
  game = placeBet(game, "player1", { questionId: "question-2", answer: "B", amount: 200 });
  game = placeBet(game, "player2", { questionId: "question-2", answer: "A", amount: 150 });
  game = placeBet(game, "player3", { questionId: "question-2", answer: "A", amount: 200 });
  const locked = lockBets(game);
  assert.equal(locked.players.player1.points, 3600);
  assert.deepEqual(undoReveal(revealAnswer(locked, "A")), locked);
});

test("locking requires all three players' bets for the current question", () => {
  const question = { text: "Question", A: "Yes", B: "No" };
  let game = openNext(newGame("run", { q1: question }), "question-1");
  assert.equal(lockBets(game), undefined);
  for (const id of ["player1", "player2"]) {
    game = placeBet(game, id, { questionId: "question-1", answer: "A", amount: 150 });
    assert.equal(lockBets(game), undefined);
  }
  game.players.player3.entry = { questionId: "old-question", answer: "B", amount: 150 };
  assert.equal(lockBets(game), undefined);
  delete game.players.player3.entry;
  game = placeBet(game, "player3", { questionId: "question-1", answer: "B", amount: 150 });
  const snapshot = structuredClone(game);
  const locked = lockBets(game);
  assert.equal(locked.current.phase, "locked");
  assert.deepEqual(locked.players, game.players);
  assert.deepEqual(game, snapshot);
  assert.equal(lockBets(locked), undefined);
});

test("undo remains compatible with older games that locked with a missing bet", () => {
  const locked = lockedGame();
  delete locked.players.player3.entry;
  const revealed = revealAnswer(locked, "A");
  assert.equal(revealed.players.player3.points, 3000);
  assert.deepEqual(undoReveal(revealed), locked);
});
