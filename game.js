const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const SCORE_KEY = "tarung_ayam_score_v1";
const catalog = window.GAME_ASSETS;

let scores = loadScores();
let battleStarted = false;
let roundOver = false;
let autoBusy = false;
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

function createFighterState(cfg, initialFacing) {
  const s = cfg.stats || {};
  return {
    id: cfg.label,
    initialFacing,
    facing: initialFacing,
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

    // Atribut dasar
    attackPower: s.attackPower ?? cfg.attackPower ?? cfg.atk ?? 12,
    attackSpeed: s.attackSpeed ?? cfg.attackSpeed ?? 1.0,
    critRate: s.critRate ?? cfg.critRate ?? cfg.critChance ?? 0.2,
    blockRate: s.blockRate ?? cfg.blockRate ?? 0.15,

    // Atribut pendukung auto-battle
    jumpPower: cfg.jumpPower ?? 1.35,
    dodgeChance: cfg.dodgeChance ?? 0.18,
    healChance: cfg.healChance ?? 0.28,
    healAmount: cfg.healAmount ?? 25,
    healsLeft: cfg.healsLeft ?? 2,

    flashTimer: 0,
    scaleX: 1,
    scaleY: 1,
    angle: 0,
    state: "idle",
    timer: 0
  };
}

const player = createFighterState(playerConfig, 1);
const enemy = createFighterState(enemyConfig, -1);

function getTurnDelayMs(fighter, isJump) {
  const speed = Math.max(0.4, Number(fighter.attackSpeed) || 1);
  const baseMs = isJump ? 950 : 750;
  return Math.round(baseMs / speed);
}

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
      : fighter.state === "block"
        ? ["block", "attack", "idle", "ready"]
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
  const el = document.getElementById("announcer");
  if (el) el.textContent = msg;
}

function syncControls() {
  const btnStart = document.getElementById("btn-start");
  const startWrap = document.getElementById("start-controls");
  const battleWrap = document.getElementById("battle-controls");
  const resetWrap = document.getElementById("reset-controls");

  if (battleWrap) battleWrap.style.display = "none";
  if (startWrap) startWrap.style.display = (!battleStarted && !roundOver) ? "flex" : "none";
  if (btnStart) btnStart.disabled = battleStarted || roundOver;
  if (resetWrap) resetWrap.style.display = roundOver ? "flex" : "none";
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

  const healInfo = document.getElementById("heal-info");
  if (healInfo) healInfo.textContent = `Rawat: ${player.healsLeft}x`;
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
  battleStarted = false;
  autoBusy = false;
  clearScheduled();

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

function swapFighterPositions(a, b) {
  const tempBaseX = a.baseX;
  a.baseX = b.baseX;
  b.baseX = tempBaseX;
}

function resolveHit(attacker, defender, baseDamage, isCritical, hitLabel) {
  const roll = Math.random();
  if (roll < defender.dodgeChance) {
    // Bertukar posisi: penyerang terbang di atas, yang menghindar menyelinap lewat bawah
    swapFighterPositions(attacker, defender);
    defender.state = "dodge";
    defender.timer = 0;

    const midX = (attacker.x + defender.x) / 2;
    spawnParticles(midX, defender.baseY + 8, 12, "#d7ccc8");
    spawnDamageText("SLIP & TUKAR!", defender.x, defender.y - 85, "#81d4fa");
    announce(`${defender.id} MENYELINAP & TUKAR POSISI!`);
    return false;
  }

  let finalDamage = baseDamage;
  let blocked = false;
  if (Math.random() < defender.blockRate) {
    blocked = true;
    finalDamage = Math.max(1, Math.round(baseDamage * 0.35));
    // Kedua ayam saling menghantam di udara memakai pose block (attack)
    defender.state = "block";
    defender.timer = 0;
    defender.flashTimer = 4;
  } else {
    defender.state = "hurt";
    defender.timer = 0;
    defender.flashTimer = 10;
  }

  defender.hp = Math.max(0, defender.hp - finalDamage);
  updateHUD();

  const clashX = (attacker.x + defender.x) / 2;
  const clashY = Math.min(attacker.y, defender.y) - 55;
  spawnParticles(clashX, clashY, blocked ? 14 : 15, blocked ? "#ffe082" : defender.particleColor);
  spawnDamageText(
    blocked
      ? `ADU SAYAP! -${finalDamage}`
      : isCritical
        ? `KRITIKAL! -${finalDamage}`
        : `-${finalDamage}`,
    defender.x,
    defender.y - 80,
    blocked ? "#90caf9" : isCritical ? "#ffd700" : "#ff3300"
  );
  if (hitLabel) announce(hitLabel);
  return true;
}

function performHeal(fighter) {
  fighter.healsLeft--;
  fighter.hp = Math.min(fighter.maxHp, fighter.hp + fighter.healAmount);
  updateHUD();

  spawnParticles(fighter.x, fighter.y - 40, 12, "#4caf50");
  spawnDamageText(`+${fighter.healAmount} HP`, fighter.x, fighter.y - 80, "#4caf50");
  announce(`${fighter.id} MERAWAT DIRI!`);
}

function resolveClashSide(attacker, defender, isJump) {
  if (Math.random() < defender.dodgeChance) {
    swapFighterPositions(attacker, defender);
    defender.state = "dodge";
    defender.timer = 0;
    const midX = (attacker.x + defender.x) / 2;
    spawnParticles(midX, defender.baseY + 8, 12, "#d7ccc8");
    spawnDamageText("SLIP & TUKAR!", defender.x, defender.y - 85, "#81d4fa");
    return { dodged: true, blocked: false, damage: 0, isCritical: false };
  }

  const speedBonus = 1 + Math.max(-0.15, Math.min(0.25, (attacker.attackSpeed - defender.attackSpeed) * 0.25));
  const variance = 0.85 + Math.random() * 0.3;
  let damage = Math.round(attacker.attackPower * variance * (isJump ? attacker.jumpPower : 1) * speedBonus);

  const isCritical = Math.random() < attacker.critRate;
  if (isCritical) damage = Math.round(damage * 1.5);

  let blocked = false;
  if (Math.random() < defender.blockRate) {
    blocked = true;
    damage = Math.max(1, Math.round(damage * 0.35));
  }

  return { dodged: false, blocked, damage, isCritical };
}

function startAerialClash() {
  if (!battleStarted || roundOver || autoBusy) return;
  autoBusy = true;

  const pJump = Math.random() < 0.65;
  const eJump = Math.random() < 0.65;
  const midX = (player.baseX + enemy.baseX) / 2;

  player.state = pJump ? "jump" : "attack";
  enemy.state = eJump ? "jump" : "attack";
  player.timer = 0;
  enemy.timer = 0;

  // Targetkan kedua ayam ke titik bentrok udara di tengah arena
  player.clashTargetX = midX - 28;
  enemy.clashTargetX = midX + 28;
  player.clashLift = pJump ? 155 : 105;
  enemy.clashLift = eJump ? 135 : 95;

  announce("BENTROK UDARA!");

  schedule(() => {
    if (roundOver) return;

    const pRes = resolveClashSide(player, enemy, pJump);
    const eRes = resolveClashSide(enemy, player, eJump);

    if (!pRes.dodged) {
      enemy.hp = Math.max(0, enemy.hp - pRes.damage);
      enemy.flashTimer = pRes.blocked ? 4 : 10;
      if (pRes.blocked) enemy.state = "block";
      spawnDamageText(
        pRes.blocked ? `TANGKIS! -${pRes.damage}` : pRes.isCritical ? `KRIT! -${pRes.damage}` : `-${pRes.damage}`,
        enemy.x,
        enemy.y - 80,
        pRes.blocked ? "#90caf9" : pRes.isCritical ? "#ffd700" : "#ff3300"
      );
    }

    if (!eRes.dodged) {
      player.hp = Math.max(0, player.hp - eRes.damage);
      player.flashTimer = eRes.blocked ? 4 : 10;
      if (eRes.blocked) player.state = "block";
      spawnDamageText(
        eRes.blocked ? `TANGKIS! -${eRes.damage}` : eRes.isCritical ? `KRIT! -${eRes.damage}` : `-${eRes.damage}`,
        player.x,
        player.y - 80,
        eRes.blocked ? "#90caf9" : eRes.isCritical ? "#ffd700" : "#ff3300"
      );
    }

    spawnParticles(midX, Math.min(player.y, enemy.y) - 65, 18, "#ffe082");
    updateHUD();

    if (player.hp <= 0 && enemy.hp <= 0) {
      finishRound(player.hp >= enemy.hp ? "player" : "enemy");
      return;
    }
    if (enemy.hp <= 0) {
      finishRound("player");
      return;
    }
    if (player.hp <= 0) {
      finishRound("enemy");
      return;
    }

    // Cek heal otomatis setelah bentrok jika HP kritis
    [player, enemy].forEach((f) => {
      if (f.hp > 0 && f.hp <= f.maxHp * 0.4 && f.healsLeft > 0 && Math.random() < f.healChance) {
        performHeal(f);
      }
    });

    const avgSpeed = Math.max(0.6, (player.attackSpeed + enemy.attackSpeed) / 2);
    const nextDelay = Math.round(920 / avgSpeed);

    schedule(() => {
      autoBusy = false;
      if (battleStarted && !roundOver) startAerialClash();
    }, nextDelay);
  }, 420);
}

function startAutoBattle() {
  if (battleStarted || roundOver) return;
  battleStarted = true;
  autoBusy = false;
  syncControls();
  announce("PERTARUNGAN UDARA DIMULAI!");

  schedule(() => {
    if (battleStarted && !roundOver) startAerialClash();
  }, 350);
}

  schedule(() => {
    if (battleStarted && !roundOver) stepPlayerAuto();
  }, 450);
}

function resetBattle() {
  clearScheduled();
  const savedPlayerPoses = player.poseImages;
  const savedEnemyPoses = enemy.poseImages;

  Object.assign(player, createFighterState(playerConfig, 1));
  Object.assign(enemy, createFighterState(enemyConfig, -1));
  player.poseImages = savedPlayerPoses;
  enemy.poseImages = savedEnemyPoses;

  particles.length = 0;
  damageTexts.length = 0;
  roundOver = false;
  battleStarted = false;
  autoBusy = false;

  updateHUD();
  syncControls();
  announce("TEKAN START UNTUK BERADU!");
}

function updateFighterMotion(fighter, opponent, phaseOffset, time) {
  if (fighter.flashTimer > 0) fighter.flashTimer--;

  // Arah hadap selalu mengarah ke lawan (selaras dengan posisi setelah tukar tempat)
  fighter.facing = opponent.baseX >= fighter.baseX ? 1 : -1;
  const dir = fighter.facing;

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
      fighter.y = fighter.baseY - Math.sin(t * Math.PI) * 76;
      fighter.angle = dir * 0.24 * ease;
      fighter.scaleX = 1.12;
      fighter.scaleY = 0.94;
    } else if (fighter.timer < 20) {
      fighter.x = fighter.baseX + dir * 165;
      fighter.y = fighter.baseY - 48;
      fighter.angle = dir * 0.26;
      fighter.scaleX = 1.16;
      fighter.scaleY = 0.94;
    } else if (fighter.timer < 36) {
      const back = (fighter.timer - 20) / 16;
      const easeBack = 1 - Math.pow(1 - back, 2);
      fighter.x = fighter.baseX + dir * 165 * (1 - easeBack);
      fighter.y = fighter.baseY - 48 * (1 - easeBack);
      fighter.angle = dir * 0.26 * (1 - easeBack);
      fighter.scaleX = 1 + 0.16 * (1 - easeBack);
      fighter.scaleY = 1 - 0.06 * (1 - easeBack);
    } else {
      fighter.state = "idle";
    }
  } else if (fighter.state === "jump") {
    fighter.timer++;
    if (fighter.timer === 3) {
      spawnParticles(fighter.x, fighter.baseY - 6, 10, "#d7ccc8");
    }
    if (fighter.timer < 5) {
      const p = fighter.timer / 5;
      fighter.x = fighter.baseX - dir * p * 14;
      fighter.y = fighter.baseY + p * 8;
      fighter.angle = -dir * 0.08 * p;
      fighter.scaleX = 1.06;
      fighter.scaleY = 0.9;
    } else if (fighter.timer < 18) {
      const t = (fighter.timer - 5) / 13;
      const ease = 1 - Math.pow(1 - t, 2.2);
      fighter.x = fighter.baseX - dir * 14 + dir * ease * 215;
      fighter.y = fighter.baseY + 8 - Math.sin(t * Math.PI * 0.88) * 185;
      fighter.angle = dir * 0.42 * ease;
      fighter.scaleX = 1.22;
      fighter.scaleY = 1.08;
    } else if (fighter.timer < 28) {
      fighter.x = fighter.baseX + dir * 201;
      fighter.y = fighter.baseY - 118;
      fighter.angle = dir * 0.44;
      fighter.scaleX = 1.26;
      fighter.scaleY = 1.1;
    } else if (fighter.timer < 44) {
      const back = (fighter.timer - 28) / 16;
      const easeBack = back * back;
      fighter.x = fighter.baseX + dir * 201 * (1 - easeBack);
      fighter.y = fighter.baseY - 118 * (1 - easeBack);
      fighter.angle = dir * 0.44 * (1 - easeBack);
      fighter.scaleX = 1 + 0.26 * (1 - easeBack);
      fighter.scaleY = 1 + 0.1 * (1 - easeBack);
    } else {
      fighter.state = "idle";
    }
  } else if (fighter.state === "block") {
    // Terbang menyongsong ke titik benturan udara melawan penyerang
    fighter.timer++;
    const t = Math.min(1, fighter.timer / 12);
    const arc = Math.sin(t * Math.PI);
    fighter.x = fighter.baseX + dir * arc * 68;
    fighter.y = fighter.baseY - arc * 56;
    fighter.angle = dir * 0.2 * arc;
    fighter.scaleX = 1.1 + arc * 0.08;
    fighter.scaleY = 0.96;
    if (fighter.timer >= 24) fighter.state = "idle";
  } else if (fighter.state === "dodge") {
    // Menyelinap lewat bawah sambil meluncur ke posisi baru (hasil tukar baseX)
    fighter.timer++;
    const t = Math.min(1, fighter.timer / 26);
    const ease = 1 - Math.pow(1 - t, 2);
    const lowDip = Math.sin(t * Math.PI) * 14;
    fighter.x += (fighter.baseX - fighter.x) * (0.18 + ease * 0.28);
    fighter.y = fighter.baseY + lowDip;
    fighter.angle = -dir * 0.16 * Math.sin(t * Math.PI);
    fighter.scaleX = 1.08;
    fighter.scaleY = 0.88;
    if (fighter.timer >= 28) fighter.state = "idle";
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
  updateFighterMotion(player, enemy, 0, time);
  updateFighterMotion(enemy, player, 1, time);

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

  // Flip horizontal jika arah hadap berbalik dari orientasi asli sprite
  const flip = fighter.facing !== fighter.initialFacing ? -1 : 1;

  ctx.save();
  ctx.translate(fighter.x, fighter.y);
  ctx.rotate(fighter.angle);
  ctx.scale(fighter.scaleX * flip, fighter.scaleY);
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
      announce("SIAP! TEKAN START!");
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

document.getElementById("btn-start")?.addEventListener("click", startAutoBattle);
document.getElementById("btn-reset")?.addEventListener("click", resetBattle);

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
