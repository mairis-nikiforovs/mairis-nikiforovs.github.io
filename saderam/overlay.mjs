import { gameRef, onValue } from "./firebase.mjs";
import { ANSWERS, PLAYERS, QUESTIONS_PER_ROUND, ROUND_CAPS, numberInRound, playerName, roundOf } from "./game.mjs";
import { byId } from "./ui.mjs";

const numberText = new Intl.NumberFormat("lv-LV", { useGrouping: "always" }).format;
const COUNT_DURATION = 1800;
const REVEAL_DURATION = 2600;
const QUESTION_FADE_OUT = 220;
const QUESTION_FADE_IN = 400;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const overlay = byId("game");
overlay.style.setProperty("--score-reveal-duration", `${REVEAL_DURATION}ms`);
const title = byId("question");
const roundProgress = byId("round-progress");
const questionProgress = byId("question-progress");
const answers = ANSWERS.map((id) => {
  const key = id.toLowerCase();
  return { id, card: byId(`answer-${key}`), text: byId(`answer-${key}-text`) };
});
const template = byId("player-card");

const players = PLAYERS.map((id) => {
  const card = template.content.firstElementChild.cloneNode(true);
  byId("scoreboard").append(card);
  return {
    id,
    card,
    name: card.querySelector("h2"),
    points: card.querySelector(".balance strong"),
    betValue: card.querySelector(".bet-value"),
    amount: card.querySelector(".bet-amount"),
    change: card.querySelector(".score-change"),
    wager: card.querySelector(".wager"),
    pick: card.querySelector(".pick")
  };
});

const questionParts = [
  title, roundProgress, questionProgress,
  ...answers.map(({ card }) => card),
  ...players.flatMap(({ pick, wager, betValue }) => [pick, wager, betValue])
];

function fitText(text, minSize, maxSize) {
  const box = text.parentElement;
  let low = minSize;
  let high = maxSize;
  while (low < high) {
    const size = Math.ceil((low + high) / 2);
    text.style.fontSize = `${size}px`;
    if (text.offsetHeight <= box.clientHeight && text.scrollWidth <= box.clientWidth) {
      low = size;
    } else {
      high = size - 1;
    }
  }
  text.style.fontSize = `${low}px`;
}

function scaleOverlay() {
  const width = overlay.offsetWidth;
  if (!width) return;
  const scale = Math.min(innerWidth / width, innerHeight / overlay.offsetHeight);
  overlay.style.setProperty("--overlay-scale", scale);
}

let game;
let latestGame;
let switchingQuestion = false;
let leavingQuestion = [];
let enteringQuestion = [];
let readFailed = false;
let frame;
let scoreFrame;
let revealStartedAt = null;

function queueRender() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(render);
}

function renderScores(now) {
  cancelAnimationFrame(scoreFrame);
  const elapsed = revealStartedAt === null ? REVEAL_DURATION : Math.max(0, now - revealStartedAt);
  const active = elapsed < REVEAL_DURATION;
  const progress = reducedMotion.matches ? 1 : Math.min(elapsed / COUNT_DURATION, 1);
  const fraction = 1 - (1 - progress) ** 2;

  for (const { id, card, points, change } of players) {
    const player = game?.players?.[id];
    const delta = active ? player?.delta ?? 0 : 0;
    const total = player ? numberText(player.points - delta + Math.round(delta * fraction)) : "—";
    if (points.textContent !== total) points.textContent = total;

    card.classList.toggle("score-gain", delta > 0);
    card.classList.toggle("score-loss", delta < 0);
    if (delta) {
      const signedBet = `${delta > 0 ? "+" : "−"}${numberText(Math.abs(delta))}`;
      if (change.textContent !== signedBet) change.textContent = signedBet;
    }
    change.hidden = !delta;
  }

  if (active) scoreFrame = requestAnimationFrame(renderScores);
}

function render() {
  const current = game?.current;
  const phase = current?.phase;
  const question = current?.question;
  const finished = phase === "finished";
  const leadingScore = finished ? Math.max(...PLAYERS.map((id) => game.players[id].points)) : null;
  const leaders = finished ? PLAYERS.filter((id) => game.players[id].points === leadingScore).length : 0;

  roundProgress.hidden = questionProgress.hidden = !question;
  if (question) {
    const round = roundOf(current.index);
    const number = numberInRound(current.index);
    roundProgress.textContent = `${round}/${ROUND_CAPS.length}`;
    questionProgress.textContent = `${number}/${QUESTIONS_PER_ROUND}`;
  }
  title.textContent = question?.text ?? (finished ? "Gala rezultāti"
    : readFailed ? "Spēle nav pieejama"
    : game === undefined ? "Savienojas ar spēli…" : "Gaida jautājumu");
  byId("prompt").classList.toggle("has-question", Boolean(question));
  byId("overlay-answers").hidden = !question;

  if (question) {
    for (const { id, card, text } of answers) {
      text.textContent = question[id];
      card.classList.toggle("correct", current.correctAnswer === id);
    }
  }

  for (const { id, card, name, wager, pick, amount } of players) {
    const player = game?.players?.[id];
    const entry = question && player?.entry?.questionId === current.questionId ? player.entry : undefined;
    const showBet = Boolean(entry) && ["locked", "revealed"].includes(phase);
    const winner = finished && player?.points === leadingScore;
    name.textContent = playerName(id, game?.playerNames);

    card.classList.toggle("has-entry", Boolean(entry));
    const revealed = Boolean(entry) && phase === "revealed";
    card.classList.toggle("pick-correct", revealed && entry.answer === current.correctAnswer);
    card.classList.toggle("pick-incorrect", revealed && entry.answer !== current.correctAnswer);
    wager.classList.toggle("winner", winner);
    // Confirm submission without exposing the choice or stake while betting is open.
    pick.textContent = entry ? (showBet ? entry.answer : "✓") : "?";
    amount.hidden = !entry;
    amount.textContent = entry ? (showBet ? numberText(entry.amount) : "•••") : "";
    wager.textContent = entry ? "Likme"
      : winner ? (leaders > 1 ? "Dalīta 1. vieta" : "Uzvarētājs")
      : finished ? ""
      : phase === "open" ? "Izvēlas"
      : question ? "Likme nav iesniegta" : "Gaida jautājumu";
  }

  renderScores(performance.now());
  scaleOverlay();
  fitText(title, 16, 62);
  for (const { name } of players) fitText(name, 16, 42);
  if (question) {
    for (const { text } of answers) fitText(text, 14, 35);
  }
}

function setDisplayedGame(nextGame) {
  const previous = game?.current;
  game = nextGame;
  const current = game?.current;
  if (current?.phase !== "revealed" || current.questionId !== previous?.questionId) {
    revealStartedAt = null;
  } else if (previous?.phase === "open" || previous?.phase === "locked") {
    revealStartedAt = performance.now();
  }
}

function visibleQuestionParts() {
  return questionParts.filter((element) => element.getClientRects().length);
}

async function switchQuestion() {
  switchingQuestion = true;
  leavingQuestion = visibleQuestionParts().map((element) => {
    const { opacity, transform } = getComputedStyle(element);
    return element.animate(
      [{ opacity, transform }, { opacity: 0, transform: "translateY(-7px)" }],
      { duration: QUESTION_FADE_OUT, easing: "ease-in", fill: "forwards" }
    );
  });
  for (const animation of enteringQuestion) animation.cancel();
  await Promise.allSettled(leavingQuestion.map((animation) => animation.finished));

  // Apply the newest snapshot while the old question is invisible.
  setDisplayedGame(latestGame);
  cancelAnimationFrame(frame);
  render();
  for (const animation of leavingQuestion) animation.cancel();
  leavingQuestion = [];

  enteringQuestion = reducedMotion.matches ? [] : visibleQuestionParts().map((element, index) =>
    element.animate(
      [{ opacity: 0, transform: "translateY(9px)" }, { opacity: 1, transform: "translateY(0)" }],
      { duration: QUESTION_FADE_IN, delay: Math.min(index, 5) * 24, easing: "ease-out", fill: "backwards" }
    )
  );
  switchingQuestion = false;
}

onValue(gameRef, (snapshot) => {
  latestGame = snapshot.val();
  if (switchingQuestion) return;

  const before = game?.current;
  const after = latestGame?.current;
  const changed = (before?.questionId ?? before?.phase) !== (after?.questionId ?? after?.phase);
  if (changed && game !== undefined && !reducedMotion.matches) {
    switchQuestion();
  } else {
    setDisplayedGame(latestGame);
    queueRender();
  }
}, () => {
  readFailed = true;
  queueRender();
});
reducedMotion.addEventListener("change", () => {
  if (!reducedMotion.matches) return;
  for (const animation of [...leavingQuestion, ...enteringQuestion]) animation.cancel();
});
window.addEventListener("resize", scaleOverlay);
queueRender();
