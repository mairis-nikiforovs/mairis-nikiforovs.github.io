(() => {
  const status = document.getElementById("session-status");
  if (location.protocol === "file:") {
    status.textContent = "Atver spēli caur tīmekļa serveri. Lokālai pārbaudei palaid python3 -m http.server 8000 un atver http://localhost:8000/saderam/.";
    return;
  }

  const timer = setTimeout(() => {
    status.textContent = "Spēles ielāde ieilgst. Pārbaudi interneta savienojumu.";
  }, 10000);
  const role = document.body.dataset.role;
  const entry = ["admin", "overlay"].includes(role) ? `./${role}.mjs` : "./player.mjs";
  import(entry).then(() => {
    status.hidden = true;
    document.getElementById("game").hidden = false;
  }).catch((error) => {
    console.error("Saderam failed to load", error);
    status.textContent = "Spēli neizdevās ielādēt. Pārbaudi interneta savienojumu un pārlādē lapu.";
  }).finally(() => clearTimeout(timer));
})();
