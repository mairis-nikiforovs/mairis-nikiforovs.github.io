import { QUESTION_COUNT, questionKey } from "./game.mjs";

export function parseQuestionImport(text, startIndex) {
  if (!Number.isInteger(startIndex) || startIndex < 0 || startIndex >= QUESTION_COUNT) {
    throw new Error("Nav brīvu jautājumu vietu. Vispirms atiestati spēli.");
  }
  let items;
  try {
    items = JSON.parse(text);
  } catch {
    throw new Error("Nederīgs JSON. Pārbaudi pēdiņas, komatus un iekavas.");
  }
  const remaining = QUESTION_COUNT - startIndex;
  if (!Array.isArray(items) || !items.length) {
    throw new Error("Ievadi JSON masīvu ar vismaz vienu jautājumu.");
  }
  if (items.length > remaining) {
    throw new Error(`Var importēt ne vairāk kā ${remaining} jautājumus.`);
  }
  const fields = [["question", "text", 400], ["answer1", "A", 160], ["answer2", "B", 160]];
  return Object.fromEntries(items.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        Object.keys(item).length !== 3 || !fields.every(([key]) => Object.hasOwn(item, key))) {
      throw new Error(`${index + 1}. objektam jābūt tieši trim laukiem: question, answer1, answer2.`);
    }
    const question = {};
    for (const [key, target, max] of fields) {
      if (typeof item[key] !== "string" || !item[key].trim() || item[key].trim().length > max) {
        throw new Error(`${index + 1}. jautājuma laukam ${key} jābūt tekstam ar 1–${max} rakstzīmēm.`);
      }
      question[target] = item[key].trim();
    }
    return [questionKey(startIndex + index), question];
  }));
}
