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
    poses: cfg.poses || {},
    poseImages: {},
    dodgeChance: cfg.dodgeChance ?? 0.18,
    flashTimer: 0,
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

function preloadFighterPoses(fighter, fallbackImg) {
  const poseMap = fighter.poses || {};
  fighter.poseImages.idle = fallbackImg;

  Object.entries(poseMap).forEach(([mode, src]) => {
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      fighter.poseImages[mode] = img;
    };
    img.onerror = () => {
      const note = document.getElementById("status-note");
      if (note && !note.textContent) {
        note.textContent = `Pose cadangan dipakai untuk ${fighter.id} (${mode})`;
      }
    };
    img.src = src;
  });
}

function getPoseImage(fighter, fallbackImg) {
  const stateOrder =
    fighter.state === "jump"
      ? ["jump", "attack", "idle", "ready"]
      : fighter.state === "idle"
        ? ["idle", "ready"]
        : [fighter.state, "idle", "ready"];

  for (const key of stateOrder) {
    const img = fighter.poseImages?.[key];
    if (img && img.complete && img.naturalWidth > 0) return img;
  }
  return fallbackImg;
}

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

function resolveHit(attacker, defender, baseDamage, isCritical, hitLabel) {
  const dodged = Math.random() < defender.dodgeChance;

  if (dodged) {
    defender.state = "dodge";
    defender.timer = 0;
    spawnParticles(defender.x, defender.baseY - 10, 8, "#ffe082");
    spawnDamageText("MENGHINDAR!", defender.x, defender.y - 85, "#81d4fa");
    announce(`${defender.id} MENGHINDAR!`);
    return false;
  }

  defender.hp = Math.max(0, defender.hp - baseDamage);
  defender.state = "hurt";
  defender.timer = 0;
  defender.flashTimer = 10;
  updateHUD();

  spawnParticles(defender.x, defender.y - 40, 15, defender.particleColor);
  spawnDamageText(
    isCritical ? `KRITIKAL! -${baseDamage}` : `-${baseDamage}`,
    defender.x,
    defender.y - 80,
    isCritical ? "#ffd700" : "#ff3300"
  );
  if (hitLabel) announce(hitLabel);
  return true;
}

function playerAttack(type) {
  if (!isTurn || roundOver) return;
  isTurn = false;
  syncControls();

  const isJump = type === "lompat";
  player.state = isJump ? "jump" : "attack";
  player.timer = 0;

  let damage = isJump
    ? Math.floor(Math.random() * 18) + 12
    : Math.floor(Math.random() * 12) + 8;
  const isCritical = Math.random() < 0.25;
  if (isCritical) damage = Math.floor(damage * 1.5);

  announce(isJump ? "TAJI LOMPAT MENYERANG!" : "JAGO MERAH MEMATUK!");

  schedule(() => {
    resolveHit(player, enemy, damage, isCritical);

    if (enemy.hp <= 0) {
      finishRound("player");
    } else {
      schedule(enemyTurn, isJump ? 1550 : 1300);
    }
  }, isJump ? 440 : 340);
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

  const isSpecial = Math.random() < 0.4;
  enemy.state = isSpecial ? "jump" : "attack";
  enemy.timer = 0;

  const damage = isSpecial
    ? Math.floor(Math.random() * 16) + 12
    : Math.floor(Math.random() * 10) + 6;
  announce(isSpecial ? "JAGO HITAM MENERJANG!" : "JAGO HITAM MEMATUK!");

  schedule(() => {
    resolveHit(enemy, player, damage, false);

    if (player.hp <= 0) {
      finishRound("enemy");
    } else {
      isTurn = true;
      announce("GILIRANMU!");
      syncControls();
    }
  }, isSpecial ? 440 : 340);
}

function resetBattle() {
  clearScheduled();
  const savedPlayerPoses = player.poseImages;
  const savedEnemyPoses = enemy.poseImages;

  Object.assign(player, createFighterState(playerConfig));
  Object.assign(enemy, createFighterState(enemyConfig));
  player.poseImages = savedPlayerPoses;
  enemy.poseImages = savedEnemyPoses;

  particles.length = 0;
  damageTexts.length = 0;
  roundOver = false;
  isTurn = true;

  updateHUD();
  syncControls();
  announce("RONDE BARU! GILIRANMU!");
}

function updateFighterMotion(fighter, time, dir, phaseOffset) {
  if (fighter.flashTimer > 0) fighter.flashTimer--;

  if (fighter.state === "idle") {
    const breathe = Math.sin(time * 0.006 + phaseOffset);
    fighter.scaleY = 1 + breathe * 0.03;
    fighter.scaleX = 1 - breathe * 0.015;
    fighter.x += (fighter.baseX - fighter.x) * 0.22;
    fighter.y = fighter.baseY + breathe * 2;
    fighter.angle += (0 - fighter.angle) * 0.25;
  } else if (fighter.state === "attack") {
    fighter.timer++;
    if (fighter.timer < 10) {
      const t = fighter.timer / 10;
      const ease = 1 - Math.pow(1 - t, 3);
      fighter.x = fighter.baseX + dir * ease * 165;
      fighter.y = fighter.baseY - Math.sin(t * Math.PI) * 58;
      fighter.angle = dir * 0.22 * ease;
      fighter.scaleX = 1.12;
      fighter.scaleY = 0.92;
    } else if (fighter.timer < 18) {
      // Tahan sejenak di titik patuk agar pose attack jelas terbaca
      fighter.x = fighter.baseX + dir * 165;
      fighter.y = fighter.baseY - 12;
      fighter.angle = dir * 0.25;
      fighter.scaleX = 1.16;
      fighter.scaleY = 0.9;
    } else if (fighter.timer < 34) {
      const back = (fighter.timer - 18) / 16;
      const easeBack = 1 - Math.pow(1 - back, 2);
      fighter.x = fighter.baseX + dir * 165 * (1 - easeBack);
      fighter.y = fighter.baseY - 12 * (1 - easeBack);
      fighter.angle = dir * 0.25 * (1 - easeBack);
      fighter.scaleX = 1 + 0.16 * (1 - easeBack);
      fighter.scaleY = 1 - 0.1 * (1 - easeBack);
    } else {
      fighter.state = "idle";
    }
  } else if (fighter.state === "jump") {
    fighter.timer++;
    if (fighter.timer === 3) {
      spawnParticles(fighter.x, fighter.baseY - 6, 10, "#d7ccc8");
    }
    if (fighter.timer < 5) {
      // Ancang-ancang singkat sebelum melesat
      const p = fighter.timer / 5;
      fighter.x = fighter.baseX - dir * p * 14;
      fighter.y = fighter.baseY + p * 8;
      fighter.angle = -dir * 0.08 * p;
      fighter.scaleX = 1.06;
      fighter.scaleY = 0.9;
    } else if (fighter.timer < 18) {
      // Melompat tinggi & menyodorkan taji
      const t = (fighter.timer - 5) / 13;
      const ease = 1 - Math.pow(1 - t, 2.2);
      fighter.x = fighter.baseX - dir * 14 + dir * ease * 215;
      fighter.y = fighter.baseY + 8 - Math.sin(t * Math.PI * 0.88) * 185;
      fighter.angle = dir * (0.42 * ease);
      fighter.scaleX = 1.22;
      fighter.scaleY = 1.08;
    } else if (fighter.timer < 26) {
      // Tahan sejenak di puncak serangan
      fighter.x = fighter.baseX + dir * 201;
      fighter.y = fighter.baseY - 118;
      fighter.angle = dir * 0.44;
      fighter.scaleX = 1.26;
      fighter.scaleY = 1.1;
    } else if (fighter.timer < 42) {
      // Turun & mendarat dengan recoil ringan
      const back = (fighter.timer - 26) / 16;
      const easeBack = back * back;
      fighter.x = fighter.baseX + dir * 201 * (1 - easeBack);
      fighter.y = fighter.baseY - 118 * (1 - easeBack);
      fighter.angle = dir * 0.44 * (1 - easeBack);
      fighter.scaleX = 1 + 0.26 * (1 - easeBack);
      fighter.scaleY = 1 + 0.1 * (1 - easeBack);
    } else {
      fighter.state = "idle";
    }

  } else if (fighter.state === "dodge") {
    fighter.timer++;
    const t = Math.min(1, fighter.timer / 22);
    const arc = Math.sin(t * Math.PI);
    fighter.x = fighter.baseX - dir * arc * 75;
    fighter.y = fighter.baseY - arc * 36;
    fighter.angle = -dir * 0.26 * arc;
    fighter.scaleX = 1 + arc * 0.1;
    fighter.scaleY = 1 - arc * 0.14;
    if (fighter.timer >= 24) fighter.state = "idle";
  } else if (fighter.state === "hurt") {
    fighter.timer++;
    const shake = Math.sin(fighter.timer * 1.8) * 7;
    fighter.x = fighter.baseX - dir * 24 + shake;
    fighter.y = fighter.baseY;
    fighter.angle = -dir * 0.18;
    fighter.scaleX = 0.92;
    fighter.scaleY = 1.06;
    if (fighter.timer > 18) fighter.state = "idle";
  }
}

function updateEntities(time) {
  updateFighterMotion(player, time, 1, 0);
  updateFighterMotion(enemy, time, -1, 1);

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

function drawFighter(fighter, fallbackImg) {
  const sprite = getPoseImage(fighter, fallbackImg);
  if (!sprite || !sprite.complete || sprite.naturalWidth === 0) return;

  ctx.save();
  ctx.translate(fighter.x, fighter.y);
  ctx.rotate(fighter.angle);
  ctx.scale(fighter.scaleX, fighter.scaleY);
  ctx.drawImage(sprite, -fighter.width / 2, -fighter.height, fighter.width, fighter.height);

  if (fighter.flashTimer > 0) {
    ctx.globalAlpha = Math.min(0.45, fighter.flashTimer * 0.045);
    ctx.fillStyle = "#ff5252";
    ctx.fillRect(-fighter.width / 2, -fighter.height, fighter.width, fighter.height);
  }
  ctx.restore();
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

  drawFighter(player, imgPlayer);
  drawFighter(enemy, imgEnemy);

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

function loadAsset(img, src, label, onLoaded) {
  img.onload = () => {
    assetsReady++;
    if (onLoaded) onLoaded();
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
loadAsset(imgPlayer, playerConfig.src, playerConfig.src, () => {
  preloadFighterPoses(player, imgPlayer);
});
loadAsset(imgEnemy, enemyConfig.src, enemyConfig.src, () => {
  preloadFighterPoses(enemy, imgEnemy);
});

updateHUD();
syncControls();
requestAnimationFrame(function gameLoop(time) {
  updateEntities(time);
  draw();
  requestAnimationFrame(gameLoop);
});
