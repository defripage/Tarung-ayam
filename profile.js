const fighters = window.GAME_ASSETS.fighters;
const nameInput = document.getElementById("owner");

const bar = (label, value, max, text) =>
  `<div class="stat"><span>${label}</span><i><b style="width:${Math.min(100, (value / max) * 100)}%"></b></i><em>${text}</em></div>`;

function render() {
  const data = PlayerData.get();
  let win = 0, loss = 0;

  document.getElementById("list").innerHTML = Object.entries(fighters).map(([key, f]) => {
    const r = data.records[key] || { win: 0, loss: 0 };
    const s = f.stats;
    win += r.win;
    loss += r.loss;
    return `<button class="card ${key === data.selected ? "on" : ""}" data-key="${key}">
      <img src="${f.src}" alt="">
      <div class="info">
        <h2>${f.label}</h2>
        <p>Menang ${r.win} · Kalah ${r.loss}</p>
        ${bar("HP", f.maxHp, 130, f.maxHp)}
        ${bar("Attack", s.attackPower, 20, s.attackPower)}
        ${bar("Block", s.blockRate, 0.4, Math.round(s.blockRate * 100) + "%")}
        ${bar("Dodge", f.dodgeChance, 0.4, Math.round(f.dodgeChance * 100) + "%")}
        ${bar("Heal", f.healsLeft, 4, f.healsLeft + "x")}
      </div>
    </button>`;
  }).join("");

  document.getElementById("total").textContent = `Total: ${win} menang · ${loss} kalah`;
}

nameInput.value = PlayerData.get().name;
nameInput.addEventListener("change", () => PlayerData.set({ name: nameInput.value.trim() || "Pemilik Ayam" }));
document.getElementById("list").addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (!card) return;
  PlayerData.set({ selected: card.dataset.key });
  render();
});
window.addEventListener("pageshow", render);
