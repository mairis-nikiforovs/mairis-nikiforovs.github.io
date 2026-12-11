import { gameRef, connectionRef, onValue, runTransaction } from "./firebase.mjs";
import { betLimits, validBet, phaseLabel, progressLabel, placeBet, playerName } from "./game.mjs";
import { byId, pointsText } from "./ui.mjs";

const playerId = document.body.dataset.role;
const form = byId("bet-form");
const bet = byId("bet");
const feedback = byId("bet-feedback");
let current;
let player;
let connected = false;
let readFailed = false;
let pending = false;
feedback.hidden = true;
form.reset();

function render() {
  const connection = byId("connection");
  connection.hidden = connected && !readFailed;
  connection.textContent = readFailed
    ? "Firebase liedza piekļuvi spēlei. Sazinies ar vadītāju."
    : "Nav savienojuma ar spēli. Gaida savienojumu…";

  byId("points").textContent = player ? pointsText(player.points) : "—";
  const phase = current?.phase;
  const question = current?.question;
  const entry = player?.entry?.questionId === current?.questionId ? player?.entry : undefined;
  byId("progress").textContent = question ? progressLabel(current.index) : "";
  byId("phase").textContent = phase ? phaseLabel(phase) : "";
  byId("question").textContent = question?.text ?? (phase === "finished" ? "Tavs gala rezultāts"
    : current === undefined ? "Ielādē spēli…" : "Gaida, kad vadītājs atvērs jautājumu");

  const canBet = Boolean(phase === "open" && player && !entry);
  const showForm = canBet || (phase === "open" && pending);
  form.hidden = !showForm;
  byId("read-only-options").hidden = !question || showForm;
  byId("submission").hidden = !question;

  if (!question) return;
  byId("option-a").textContent = question.A;
  byId("option-b").textContent = question.B;
  byId("read-a").textContent = question.A;
  byId("read-b").textContent = question.B;
  byId("read-a").parentElement.classList.toggle("correct", current.correctAnswer === "A");
  byId("read-b").parentElement.classList.toggle("correct", current.correctAnswer === "B");

  if (showForm && player) {
    const { min, max } = betLimits(player.points, current.maxPercent);
    const hasRange = max > 0 && min <= max;
    bet.min = min;
    bet.max = max;
    byId("limits").textContent = hasRange
      ? `Min. ${pointsText(min)} · Maks. ${pointsText(max)}`
      : "Punktu atlikums ir par mazu likmei šajā kārtā.";
    byId("bet-fields").disabled = pending || !connected || readFailed || !hasRange;
    byId("submit-bet").textContent = pending ? "Nosūta…" : "Apstiprināt atbildi un likmi";
  }

  let message = "";
  if (phase === "revealed") {
    const delta = player?.delta ?? 0;
    const correct = `Pareizā atbilde · ${current.correctAnswer}`;
    const result = entry ? `Tava atbilde · ${entry.answer}. ${delta >= 0 ? "+" : "−"}${pointsText(Math.abs(delta))} punkti.`
      : "Likme netika iesniegta.";
    message = `${correct}. ${result}`;
  } else if (pending) {
    message = "Gaida likmes apstiprinājumu…";
  } else if (entry) {
    message = `Likme pieņemta · ${entry.answer} · ${pointsText(entry.amount)} punkti`;
  } else if (phase === "locked") {
    message = "Likmes ir slēgtas. Gaida pareizo atbildi.";
  }

  byId("submission").textContent = message;
  byId("submission").hidden = !message;
}

onValue(gameRef, (snapshot) => {
  const game = snapshot.val();
  const name = playerName(playerId, game?.playerNames);
  byId("player-name").textContent = name;
  document.title = `Saderam · ${name}`;
  const previousQuestion = current?.questionId;
  current = game?.current ?? null;
  player = game?.players?.[playerId];
  if (current?.questionId !== previousQuestion) {
    form.reset();
    feedback.hidden = true;
  }
  render();
}, () => {
  readFailed = true;
  render();
});
onValue(connectionRef, (snapshot) => {
  connected = snapshot.val() === true;
  render();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!connected || pending || readFailed || !player || current?.phase !== "open") return;
  const { questionId, maxPercent } = current;
  if (player.entry?.questionId === questionId) return;

  const amount = bet.valueAsNumber;
  const answer = new FormData(form).get("answer");
  if (!validBet(player.points, maxPercent, amount, answer)) {
    feedback.textContent = "Izvēlies atbildi un likmi norādītajās robežās.";
    feedback.hidden = false;
    return;
  }

  pending = true;
  feedback.hidden = true;
  render();
  let message = "";
  try {
    const result = await runTransaction(gameRef, (latest) => {
      return placeBet(latest, playerId, { questionId, amount, answer });
    }, { applyLocally: false });
    if (!result.committed) {
      message = "Likmi nevarēja pieņemt. Pārbaudi, vai tā jau nav iesniegta un likmes vēl ir atvērtas.";
    }
  } catch {
    message = "Likmi neizdevās saglabāt. Pārbaudi savienojumu vai paziņo vadītājam.";
  } finally {
    if (message && current?.questionId === questionId) {
      feedback.textContent = message;
      feedback.hidden = false;
    }
    pending = false;
    render();
  }
});

render();
