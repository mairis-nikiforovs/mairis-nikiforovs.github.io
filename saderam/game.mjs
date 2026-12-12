export const PLAYERS = ["player1", "player2", "player3"];
export const ANSWERS = ["A", "B"];
export const STARTING_POINTS = 3000;
export const QUESTIONS_PER_ROUND = 5;
export const ROUND_CAPS = [20, 30, 50];
export const QUESTION_COUNT = QUESTIONS_PER_ROUND * ROUND_CAPS.length;
export const MIN_PERCENT = 5;
export const questionKey = (index) => `q${index + 1}`;
export const roundOf = (index) => Math.floor(index / QUESTIONS_PER_ROUND) + 1;
export const numberInRound = (index) => index % QUESTIONS_PER_ROUND + 1;
export const playerName = (player, names) => names?.[player] || `Player ${PLAYERS.indexOf(player) + 1}`;

export function betLimits(points, maxPercent) {
  return {
    min: Math.ceil(points * MIN_PERCENT / 100),
    max: Math.floor(points * maxPercent / 100)
  };
}

export function validBet(points, maxPercent, amount, answer) {
  const { min, max } = betLimits(points, maxPercent);
  return Number.isSafeInteger(amount) && amount > 0 && amount >= min &&
    amount <= max && ANSWERS.includes(answer);
}

export function newGame(runId, questions = {}, playerNames = {}) {
  return {
    questions,
    playerNames,
    current: { runId, index: -1, phase: "lobby" },
    players: Object.fromEntries(PLAYERS.map((player) => [player, { points: STARTING_POINTS }]))
  };
}

export function openNext(game, questionId) {
  const { current, questions } = game;
  if (!["lobby", "revealed"].includes(current.phase)) return;
  const index = current.index + 1;
  const question = questions?.[questionKey(index)];
  if (index >= QUESTION_COUNT || !question?.text || !question.A || !question.B) return;

  return {
    ...game,
    current: {
      runId: current.runId,
      index,
      questionId,
      phase: "open",
      maxPercent: ROUND_CAPS[roundOf(index) - 1],
      question: { text: question.text, A: question.A, B: question.B }
    },
    players: Object.fromEntries(PLAYERS.map((player) => [player, { points: game.players[player].points }]))
  };
}

export function lockBets(game) {
  if (game.current.phase !== "open") return;
  if (!PLAYERS.every((id) => game.players[id]?.entry?.questionId === game.current.questionId)) return;
  return { ...game, current: { ...game.current, phase: "locked" } };
}

export function placeBet(game, playerId, entry) {
  const current = game?.current;
  const player = game?.players?.[playerId];
  if (!player || current?.phase !== "open" || current.questionId !== entry.questionId ||
      player.entry || !validBet(player.points, current.maxPercent, entry.amount, entry.answer)) return;

  return {
    ...game,
    players: { ...game.players, [playerId]: { ...player, entry } }
  };
}

export function revealAnswer(game, correctAnswer) {
  const { current } = game;
  if (current.phase !== "locked" || !ANSWERS.includes(correctAnswer)) return;

  const players = Object.fromEntries(PLAYERS.map((player) => {
    const { points, entry } = game.players[player];
    const validEntry = entry?.questionId === current.questionId &&
      validBet(points, current.maxPercent, entry.amount, entry.answer);
    const delta = validEntry ? (entry.answer === correctAnswer ? entry.amount : -entry.amount) : 0;
    return [player, { ...game.players[player], points: points + delta, delta }];
  }));
  return { ...game, players, current: { ...current, phase: "revealed", correctAnswer } };
}

export function undoReveal(game) {
  if (game?.current?.phase !== "revealed") return;
  const { correctAnswer, ...current } = game.current;
  const players = Object.fromEntries(PLAYERS.map((id) => {
    const { delta = 0, ...player } = game.players[id];
    return [id, { ...player, points: player.points - delta }];
  }));
  return { ...game, players, current: { ...current, phase: "locked" } };
}

export function finishGame(game) {
  const { current } = game;
  if (current.phase !== "revealed" || current.index !== QUESTION_COUNT - 1) return;
  return { ...game, current: { runId: current.runId, index: current.index, phase: "finished" } };
}

export function phaseLabel(phase) {
  return {
    lobby: "Gaida sākumu",
    open: "Likmes atvērtas",
    locked: "Likmes slēgtas",
    revealed: "Atbilde atklāta",
    finished: "Spēle pabeigta"
  }[phase];
}

export function progressLabel(index) {
  return `${roundOf(index)}. kārta · ${numberInRound(index)}/${QUESTIONS_PER_ROUND}`;
}
