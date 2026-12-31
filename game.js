const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const SCORE_KEY = "tarung_ayam_score_v1";
const catalog = window.GAME_ASSETS;

let scores = loadScores();
let isTurn = true;
let roundOver = false;
let assetErrors = [];
let assetsReady = 0;

const timeouts = [];
const particles = [];
const damageTexts = [];

const arenaConfig = catalog.arenas.saung_utama;
const playerConfig = catalog.fighters.jago_merah;
const enemyConfig = catalog.fighters.jago_hitam;

const imgArena = new Image();
const imgPlayer = new Image();
const imgEnemy = new Image();

function createFighterState(cfg) {
  return {
    id: cfg.label,
    baseX: cfg.baseX,
    baseY: cfg.baseY,
    x: cfg.baseX,
    y: cfg.baseY,
    width: cfg.width,
    height: cfg.height,
    hp: cfg.maxHp,
    maxHp: cfg.maxHp,
    particleColor: cfg.particleColor,
    scaleX: 1,
    scaleY: 1,
    angle: 0,
    state: "idle",
    timer: 0,
    healsLeft: 2
  };
}

const player = createFighterState(playerConfig);
const enemy = createFighterState(enemyConfig);

function loadScores() {
  try {
    const saved = JSON.parse(localStorage.getItem(SCORE_KEY));
    return {
      win: Number(saved?.win) || 0,
      loss: Number(saved?.loss) || 0
    };
  } catch {
    return { win: 0, loss: 0 };
  }
}

function saveScores() {
  try {
    localStorage.setItem(SCORE_KEY, JSON.stringify(scores));
  } catch {}
}

function schedule(fn, delay) {
  const id = setTimeout(fn, delay);
  timeouts.push(id);
  return id;
}

function clearScheduled() {
  while (timeouts.length) clearTimeout(timeouts.pop());
}

function announce(msg) {
  document.getElementById("announcer").textContent = msg;
}

function syncControls() {
  const disabled = !isTurn || roundOver || player.hp <= 0 || enemy.hp <= 0;
  document.getElementById("btn-patuk").disabled = disabled;
  document.getElementById("btn-lompat").disabled = disabled;
  document.getElementById("btn-heal").disabled = disabled || player.healsLeft <= 0;

  document.getElementById("battle-controls").style.display = roundOver ? "none" : "flex";
  document.getElementById("reset-controls").style.display = roundOver ? "flex" : "none";
}

function updateHUD() {
  document.getElementById("player-name").textContent = player.id;
  document.getElementById("enemy-name").textContent = enemy.id;

  document.getElementById("player-hp").style.width = `${(player.hp / player.maxHp) * 100}%`;
  document.getElementById("player-hp-text").textContent = `${player.hp} / ${player.maxHp} HP`;

  document.getElementById("enemy-hp").style.width = `${(enemy.hp / enemy.maxHp) * 100}%`;
  document.getElementById("enemy-hp-text").textContent = `${enemy.hp} / ${enemy.maxHp} HP`;

  document.getElementById("score-player").textContent = `Menang: ${scores.win}`;
  document.getElementById("score-enemy").textContent = `Kalah: ${scores.loss}`;
  document.getElementById("heal-info").textContent = `Rawat: ${player.healsLeft}x`;
}

function spawnParticles(x, y, count, color) {
  for (let i = 0; i < count; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 8,
      vy: (Math.random() - 0.5) * 8 - 3,
      size: Math.random() * 5 + 3,
      life: 1,
      color,
      gravity: 0.15
    });
  }
}

function spawnDamageText(text, x, y, color = "#ff3300") {
  damageTexts.push({ text, x, y, vy: -2, life: 1, color });
}

function finishRound(winner) {
  roundOver = true;
  isTurn = false;
  if (winner === "player") {
    scores.win++;
    announce("JAGO MERAH MENANG!");
  } else {
    scores.loss++;
    announce("JAGO HITAM MENANG!");
  }
  saveScores();
  updateHUD();
  syncControls();
}

function playerAttack(type) {
  if (!isTurn || roundOver) return;
  isTurn = false;
  syncControls();

  player.state = "attack";
  player.timer = 0;

  let damage = type === "patuk"
    ? Math.floor(Math.random() * 12) + 8
    : Math.floor(Math.random() * 18) + 12;
  const isCritical = Math.random() < 0.25;
  if (isCritical) damage = Math.floor(damage * 1.5);

  announce(type === "patuk" ? "JAGO MERAH MEMATUK!" : "TAJI LOMPAT MENYERANG!");

  schedule(() => {
    enemy.hp = Math.max(0, enemy.hp - damage);
    enemy.state = "hurt";
    enemy.timer = 0;
    updateHUD();

    spawnParticles(enemy.x, enemy.y - 40, 15, enemy.particleColor);
    spawnDamageText(
      isCritical ? `KRITIKAL! -${damage}` : `-${damage}`,
      enemy.x,
      enemy.y - 80,
      isCritical ? "#ffd700" : "#ff3300"
    );

    if (enemy.hp <= 0) {
      finishRound("player");
    } else {
      schedule(enemyTurn, 1400);
    }
  }, 500);
}

function playerHeal() {
  if (!isTurn || roundOver || player.healsLeft <= 0) return;
  if (player.hp >= player.maxHp) {
    announce("DARAH SUDAH PENUH!");
    return;
  }

  isTurn = false;
  syncControls();

  player.healsLeft--;
  const healAmount = 25;
  player.hp = Math.min(player.maxHp, player.hp + healAmount);
  updateHUD();

  spawnParticles(player.x, player.y - 40, 12, "#4caf50");
  spawnDamageText(`+${healAmount} HP`, player.x, player.y - 80, "#4caf50");
  announce("JAGO MERAH MERAWAT DIRI!");

  schedule(enemyTurn, 1300);
}

function enemyTurn() {
  if (roundOver || enemy.hp <= 0) return;

  enemy.state = "attack";
  enemy.timer = 0;

  const isSpecial = Math.random() < 0.4;
  const damage = isSpecial
    ? Math.floor(Math.random() * 16) + 12
    : Math.floor(Math.random() * 10) + 6;
  announce(isSpecial ? "JAGO HITAM MENERJANG!" : "JAGO HITAM MEMATUK!");

  schedule(() => {
    player.hp = Math.max(0, player.hp - damage);
    player.state = "hurt";
    player.timer = 0;
    updateHUD();

    spawnParticles(player.x, player.y - 40, 15, player.particleColor);
    spawnDamageText(`-${damage}`, player.x, player.y - 80, "#ff5500");

    if (player.hp <= 0) {
      finishRound("enemy");
    } else {
      isTurn = true;
      announce("GILIRANMU!");
      syncControls();
    }
  }, 500);
}

function resetBattle() {
  clearScheduled();
  Object.assign(player, createFighterState(playerConfig));
  Object.assign(enemy, createFighterState(enemyConfig));

  particles.length = 0;
  damageTexts.length = 0;
  roundOver = false;
  isTurn = true;

  updateHUD();
  syncControls();
  announce("RONDE BARU! GILIRANMU!");
}

function updateEntities(time) {
  if (player.state === "idle") {
    const breathe = Math.sin(time * 0.006);
    player.scaleY = 1 + breathe * 0.03;
    player.scaleX = 1 - breathe * 0.015;
    player.y = player.baseY + breathe * 2;
    player.x = player.baseX;
  } else if (player.state === "attack") {
    player.timer++;
    if (player.timer < 15) {
      player.x = player.baseX + (player.timer / 15) * 110;
      player.y = player.baseY - Math.sin((player.timer / 15) * Math.PI) * 40;
      player.angle = 0.12;
    } else if (player.timer < 30) {
      const back = (player.timer - 15) / 15;
      player.x = player.baseX + 110 * (1 - back);
      player.y = player.baseY;
      player.angle = 0;
    } else {
      player.state = "idle";
    }
  } else if (player.state === "hurt") {
    player.timer++;
    player.x = player.baseX - 15 + Math.sin(player.timer * 1.5) * 5;
    player.angle = -0.1;
    if (player.timer > 18) player.state = "idle";
  }

  if (enemy.state === "idle") {
    const breathe = Math.sin(time * 0.0055 + 1);
    enemy.scaleY = 1 + breathe * 0.03;
    enemy.scaleX = 1 - breathe * 0.015;
    enemy.y = enemy.baseY + breathe * 2;
    enemy.x = enemy.baseX;
  } else if (enemy.state === "attack") {
    enemy.timer++;
    if (enemy.timer < 15) {
      enemy.x = enemy.baseX - (enemy.timer / 15) * 110;
      enemy.y = enemy.baseY - Math.sin((enemy.timer / 15) * Math.PI) * 40;
      enemy.angle = -0.12;
    } else if (enemy.timer < 30) {
      const back = (enemy.timer - 15) / 15;
      enemy.x = enemy.baseX - 110 * (1 - back);
      enemy.y = enemy.baseY;
      enemy.angle = 0;
    } else {
      enemy.state = "idle";
    }
  } else if (enemy.state === "hurt") {
    enemy.timer++;
    enemy.x = enemy.baseX + 15 + Math.sin(enemy.timer * 1.5) * 5;
    enemy.angle = 0.1;
    if (enemy.timer > 18) enemy.state = "idle";
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.gravity;
    p.life -= 0.025;
    if (p.life <= 0) particles.splice(i, 1);
  }

  for (let i = damageTexts.length - 1; i >= 0; i--) {
    const d = damageTexts[i];
    d.y += d.vy;
    d.life -= 0.02;
    if (d.life <= 0) damageTexts.splice(i, 1);
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (imgArena.complete && imgArena.naturalWidth > 0) {
    ctx.drawImage(imgArena, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = "#3a2312";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(player.x, player.baseY - 5, 45, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(enemy.x, enemy.baseY - 5, 45, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  if (imgPlayer.complete && imgPlayer.naturalWidth > 0) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.scale(player.scaleX, player.scaleY);
    ctx.drawImage(imgPlayer, -player.width / 2, -player.height, player.width, player.height);
    ctx.restore();
  }

  if (imgEnemy.complete && imgEnemy.naturalWidth > 0) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.rotate(enemy.angle);
    ctx.scale(enemy.scaleX, enemy.scaleY);
    ctx.drawImage(imgEnemy, -enemy.width / 2, -enemy.height, enemy.width, enemy.height);
    ctx.restore();
  }

  particles.forEach(p => {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.life;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  damageTexts.forEach(d => {
    ctx.fillStyle = d.color;
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 4;
    ctx.globalAlpha = d.life;
    ctx.fillText(d.text, d.x, d.y);
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  });
}

function loadAsset(img, src, label) {
  img.onload = () => {
    assetsReady++;
    if (assetsReady === 3 && assetErrors.length === 0) {
      document.getElementById("status-note").textContent = "";
      announce("SIAP BERTARUNG!");
      syncControls();
    }
  };
  img.onerror = () => {
    assetErrors.push(label);
    document.getElementById("status-note").textContent = "Gagal memuat: " + assetErrors.join(", ");
    announce("CEK FILE ASET");
  };
  img.src = src;
}

document.getElementById("btn-patuk").addEventListener("click", () => playerAttack("patuk"));
document.getElementById("btn-lompat").addEventListener("click", () => playerAttack("lompat"));
document.getElementById("btn-heal").addEventListener("click", playerHeal);
document.getElementById("btn-reset").addEventListener("click", resetBattle);

loadAsset(imgArena, arenaConfig.src, arenaConfig.src);
loadAsset(imgPlayer, playerConfig.src, playerConfig.src);
loadAsset(imgEnemy, enemyConfig.src, enemyConfig.src);

updateHUD();
syncControls();
requestAnimationFrame(function gameLoop(time) {
  updateEntities(time);
  draw();
  requestAnimationFrame(gameLoop);
});
