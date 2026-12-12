import { gameRef, connectionRef, onValue, runTransaction } from "./firebase.mjs";
import {
  PLAYERS, QUESTION_COUNT, questionKey, playerName, phaseLabel, progressLabel,
  newGame, openNext, lockBets, revealAnswer, undoReveal, finishGame
} from "./game.mjs";
import { byId, pointsText } from "./ui.mjs";
import { parseQuestionImport } from "./questions.mjs";

const slot = byId("question-slot");
const editor = byId("editor");
const fields = [byId("question-text"), byId("answer-a"), byId("answer-b")];
const namesForm = byId("names-form");
const nameFields = Object.fromEntries(PLAYERS.map((id) => [id, byId(`name-${id}`)]));
const savedNames = {};
const tabs = [byId("game-tab"), byId("settings-tab")];

function showTab(active) {
  for (const tab of tabs) {
    const selected = tab === active;
    tab.setAttribute("aria-selected", selected);
    tab.tabIndex = selected ? 0 : -1;
    byId(tab.getAttribute("aria-controls")).hidden = !selected;
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => showTab(tab));
  tab.addEventListener("keydown", (event) => {
    const next = {
      ArrowLeft: tabs.find((other) => other !== tab),
      ArrowRight: tabs.find((other) => other !== tab),
      Home: tabs[0],
      End: tabs.at(-1)
    }[event.key];
    if (!next) return;
    event.preventDefault();
    showTab(next);
    next.focus();
  });
}

for (let index = 0; index < QUESTION_COUNT; index++) {
  slot.add(new Option(progressLabel(index), index));
}

for (const action of ["initialize", "advance", "prepare", "lock", "correct-a", "correct-b", "undo", "finish", "reset"]) {
  byId(action).addEventListener("click", () => controls[action]());
}
editor.addEventListener("submit", (event) => {
  event.preventDefault();
  controls.save();
});
editor.addEventListener("input", () => controls.render());
byId("import-form").addEventListener("submit", (event) => {
  event.preventDefault();
  controls.importQuestions();
});
slot.addEventListener("change", () => controls.select());
namesForm.addEventListener("submit", (event) => {
  event.preventDefault();
  controls.saveNames();
});
namesForm.addEventListener("input", render);

function sameQuestion(first, second) {
  return first?.text === second?.text && first?.A === second?.A && first?.B === second?.B;
}

function readEditor() {
  const [text, A, B] = fields.map((field) => field.value.trim());
  return { text, A, B };
}

function activeEntries(game) {
  return PLAYERS.filter((id) => {
    const entry = game.players[id].entry;
    return entry && entry.questionId === game.current.questionId;
  }).length;
}

function renderPlayers(game) {
  const { current, players } = game;
  const top = Math.max(...PLAYERS.map((id) => players[id].points));
  const finished = current.phase === "finished";
  const order = finished ? [...PLAYERS].sort((a, b) => players[b].points - players[a].points) : PLAYERS;
  const rows = order.map((id) => {
    const { points, entry, delta } = players[id];
    const row = document.createElement("div");
    row.className = "player-row";

    const name = document.createElement("strong");
    name.textContent = playerName(id, game.playerNames);
    const score = document.createElement("strong");
    score.textContent = `${pointsText(points)} p.`;
    row.append(name, score);

    const note = document.createElement("p");
    note.className = "muted";
    if (finished && points === top) {
      note.classList.add("winner");
      note.textContent = PLAYERS.filter((player) => players[player].points === top).length > 1
        ? "Dalīta 1. vieta" : "1. vieta";
    } else if (current.question) {
      note.textContent = entry?.questionId === current.questionId
        ? `${entry.answer} · Likme ${pointsText(entry.amount)} p.`
        : current.phase === "open" ? "Gaida likmi" : "Likme nav iesniegta";
      if (current.phase === "revealed" && delta) {
        note.textContent += ` · ${delta > 0 ? "+" : "−"}${pointsText(Math.abs(delta))} p.`;
      }
    }
    if (note.textContent) row.append(note);
    return row;
  });
  byId("players").replaceChildren(...rows);
}

let game;
let connected = false;
let pending = false;
let readFailed = false;
let message = "";
let selected = 0;
let baseline = { text: "", A: "", B: "" };
slot.value = "0";
editor.reset();

function loadQuestion() {
  slot.value = selected;
  const saved = game?.questions?.[questionKey(selected)];
  baseline = saved ?? { text: "", A: "", B: "" };
  fields[0].value = baseline.text;
  fields[1].value = baseline.A;
  fields[2].value = baseline.B;
}

function editedNames() {
  return PLAYERS.filter((id) => nameFields[id].value.trim() !== (savedNames[id] ?? ""));
}

function loadNames(force = false) {
  const edited = editedNames();
  for (const id of PLAYERS) {
    if (force || !edited.includes(id)) {
      savedNames[id] = game?.playerNames?.[id] ?? "";
      nameFields[id].value = savedNames[id];
    }
    byId(`link-${id}`).textContent = playerName(id, game?.playerNames);
  }
}

function render() {
  const ready = connected && !pending && !readFailed;
  const status = byId("admin-status");
  status.textContent = readFailed ? "Firebase liedza piekļuvi spēlei. Pārbaudi /saderam/game datubāzes noteikumus."
    : !connected ? "Nav savienojuma ar spēli. Gaida savienojumu…"
    : game === undefined ? "Ielādē spēli…"
    : pending ? "Saglabā…" : message;
  status.hidden = !status.textContent;
  byId("setup").hidden = game !== null;
  byId("initialize").disabled = !ready;
  byId("dashboard").hidden = !game;
  if (!game) return;

  const { current, questions } = game;
  const { phase, index, question, correctAnswer } = current;
  const next = index + 1;
  const canAdvance = ["lobby", "revealed"].includes(phase) && next < QUESTION_COUNT;
  const unsaved = !sameQuestion(baseline, readEditor());
  const nextPrepared = questions?.[questionKey(next)] && !(selected === next && unsaved);

  byId("progress").textContent = question ? progressLabel(index) : "";
  byId("phase").textContent = phaseLabel(phase);
  byId("question").textContent = question?.text ?? (phase === "finished" ? "Gala rezultāti" : "Spēle gatava sākumam");
  byId("options").hidden = !question;
  byId("correct-a").textContent = question ? `A · ${question.A}` : "";
  byId("correct-b").textContent = question ? `B · ${question.B}` : "";
  if (question) {
    byId("option-a").textContent = question.A;
    byId("option-b").textContent = question.B;
    byId("option-a").parentElement.classList.toggle("correct", correctAnswer === "A");
    byId("option-b").parentElement.classList.toggle("correct", correctAnswer === "B");
  }

  byId("advance").hidden = !canAdvance || !nextPrepared;
  byId("advance").disabled = !ready;
  byId("advance").textContent = "Nākamais Jautājums";
  byId("prepare").hidden = !canAdvance || Boolean(nextPrepared);
  byId("prepare").disabled = pending;
  byId("lock").hidden = phase !== "open";
  byId("lock").textContent = "Lock in";
  byId("reveal").hidden = phase !== "locked";
  byId("undo").hidden = phase !== "revealed";
  byId("finish").hidden = phase !== "revealed" || index !== QUESTION_COUNT - 1;
  for (const id of ["lock", "correct-a", "correct-b", "undo", "finish", "reset"]) {
    byId(id).disabled = !ready;
  }
  byId("lock").disabled = !ready || activeEntries(game) !== PLAYERS.length;
  byId("lock").title = activeEntries(game) === PLAYERS.length
    ? "" : `Gaida visu spēlētāju likmes · ${activeEntries(game)}/${PLAYERS.length}`;

  byId("prepared").textContent = `${Object.keys(questions ?? {}).length}/${QUESTION_COUNT} sagatavoti`;
  const alreadyPlayed = selected <= index;
  byId("editor-note").hidden = !alreadyPlayed;
  slot.disabled = pending;
  byId("editor-fields").disabled = alreadyPlayed || pending;
  byId("save-question").disabled = !ready || !unsaved;
  byId("import-json").disabled = pending;
  byId("import-questions").disabled = !ready || unsaved || next >= QUESTION_COUNT;
  byId("import-questions").title = unsaved ? "Vispirms saglabā izmaiņas jautājumu redaktorā."
    : next >= QUESTION_COUNT ? "Nav brīvu jautājumu vietu. Vispirms atiestati spēli." : "";
  byId("names-fields").disabled = pending;
  byId("save-names").disabled = !ready || !editedNames().length;
  renderPlayers(game);
}

async function change(transform, success, { checkPhase = true } = {}) {
  if (!connected || pending || readFailed || game === undefined) return;
  const expected = game?.current;
  pending = true;
  message = "";
  render();
  try {
    const result = await runTransaction(gameRef, (latest) => {
      const current = latest?.current;
      if (expected?.runId !== current?.runId) return;
      if (checkPhase && (expected?.phase !== current?.phase || expected?.index !== current?.index)) return;
      return transform(latest);
    }, { applyLocally: false });
    if (result.committed) {
      game = result.snapshot.val();
      message = success;
    } else {
      message = "Dati ir mainījušies. Pārbaudi spēles stāvokli un mēģini vēlreiz.";
    }
    return result.committed;
  } catch {
    message = "Izmaiņas nevarēja saglabāt. Pārbaudi savienojumu un /saderam/game rakstīšanas noteikumus.";
  } finally {
    pending = false;
    render();
  }
}

async function reveal(answer) {
  if (game?.current.phase !== "locked") return;
  if (!window.confirm(`Apstiprināt pareizo atbildi ${answer} — ${game.current.question[answer]}?`)) return;
  if (await change((latest) => revealAnswer(latest, answer), `Pareizā atbilde · ${answer}. Punkti aprēķināti.`)) {
    if (game.current.index + 1 < QUESTION_COUNT && sameQuestion(baseline, readEditor())) {
      selected = game.current.index + 1;
      loadQuestion();
      render();
    }
  }
}

const controls = {
  initialize: () => {
    const runId = crypto.randomUUID();
    change(() => newGame(runId), "Spēle izveidota.");
  },
  advance: () => {
    const questionId = crypto.randomUUID();
    change((latest) => openNext(latest, questionId), "Jautājums atvērts.");
  },
  prepare: () => {
    const next = game.current.index + 1;
    if (selected !== next) controls.select(next);
    showTab(tabs[1]);
    fields[0].focus();
  },
  lock: () => {
    if (game?.current.phase !== "open") return;
    if (activeEntries(game) !== PLAYERS.length) return;
    change(lockBets, "Likmes slēgtas.");
  },
  "correct-a": () => reveal("A"),
  "correct-b": () => reveal("B"),
  undo: () => {
    if (game?.current.phase !== "revealed") return;
    const expected = game.current;
    change((latest) => {
      if (latest.current.questionId !== expected.questionId || latest.current.correctAnswer !== expected.correctAnswer) return;
      return undoReveal(latest);
    }, "Atbilde atcelta. Punkti atjaunoti. Izvēlies pareizo atbildi vēlreiz.");
  },
  finish: () => change(finishGame, "Spēle pabeigta."),
  reset: async () => {
    if (!window.confirm("Atiestatīt spēli? Spēlētājiem atkal būs 3 000 punktu. Jautājumi un vārdi paliks saglabāti.")) return;
    const runId = crypto.randomUUID();
    if (await change((latest) => newGame(runId, latest.questions, latest.playerNames), "Spēle atiestatīta.")) {
      selected = 0;
      loadQuestion();
      render();
    }
  },
  select: (index = Number(slot.value)) => {
    if (!sameQuestion(baseline, readEditor()) && !window.confirm("Pamest jautājumu bez saglabāšanas?")) {
      slot.value = selected;
      return;
    }
    selected = index;
    loadQuestion();
    render();
  },
  save: async () => {
    const question = readEditor();
    if (!question.text || !question.A || !question.B) {
      message = "Ievadi jautājumu un abas atbildes.";
      render();
      return;
    }

    const key = questionKey(selected);
    const previous = game?.questions?.[key];
    if (!sameQuestion(previous ?? { text: "", A: "", B: "" }, baseline)) {
      message = "Jautājums ir mainīts citā vadības logā. Atver jautājumu vēlreiz, lai redzētu jaunāko versiju.";
      render();
      return;
    }

    const saved = await change((latest) => {
      if (selected <= latest.current.index || !sameQuestion(previous, latest.questions?.[key])) return;
      return { ...latest, questions: { ...latest.questions, [key]: question } };
    }, "Jautājums saglabāts.", { checkPhase: false });
    if (saved) {
      loadQuestion();
      render();
    }
  },
  importQuestions: async () => {
    if (!game || !connected || pending || readFailed || !sameQuestion(baseline, readEditor())) return;
    const status = byId("import-status");
    status.hidden = false;
    let imported;
    try {
      imported = parseQuestionImport(byId("import-json").value, game.current.index + 1);
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    const previous = game.questions;
    status.textContent = "Importē…";
    const saved = await change((latest) => {
      if (Object.keys(imported).some((key) => !sameQuestion(previous?.[key], latest.questions?.[key]))) return;
      return { ...latest, questions: { ...latest.questions, ...imported } };
    }, `Importēti jautājumi: ${Object.keys(imported).length}.`);
    status.textContent = saved ? `Importēti jautājumi: ${Object.keys(imported).length}.` : message;
    if (saved) {
      loadQuestion();
      render();
    }
  },
  saveNames: async () => {
    const updates = editedNames().map((id) => [id, nameFields[id].value.trim()]);
    if (!updates.length) return;
    const saved = await change((latest) => {
      const playerNames = { ...latest.playerNames };
      for (const [id, name] of updates) {
        if (name) playerNames[id] = name;
        else delete playerNames[id];
      }
      return { ...latest, playerNames };
    }, "Spēlētāju vārdi saglabāti.", { checkPhase: false });
    if (saved) {
      loadNames(true);
      render();
    }
  },
  render
};

onValue(gameRef, (snapshot) => {
  const previousRun = game?.current.runId;
  game = snapshot.val();
  if (previousRun !== game?.current.runId || sameQuestion(baseline, readEditor())) {
    loadQuestion();
  }
  loadNames();
  render();
}, () => {
  readFailed = true;
  render();
});

onValue(connectionRef, (snapshot) => {
  connected = snapshot.val() === true;
  render();
});

render();
