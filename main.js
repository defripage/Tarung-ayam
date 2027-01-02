const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const SCORE_KEY = "tarung_ayam_score_v1";
const catalog = window.GAME_ASSETS || {};
const fightersCatalog = catalog.fighters || {};
const fighterKeys = Object.keys(fightersCatalog);

const arenaConfig = catalog.arenas?.saung_utama || { src: "./ringtinju.png" };
const ARENA_SLOTS = {
  left: arenaConfig.slots?.left || { x: 150, y: 670, facing: 1 },
  right: arenaConfig.slots?.right || { x: 390, y: 660, facing: -1 }
};

let scores = loadScores();
let battleStarted = false;
let roundOver = false;
let autoBusy = false;
let assetErrors = [];
let arenaReady = false;

const chosen = window.PlayerData?.get().selected;
let playerKey = fighterKeys.includes(chosen) ? chosen : (fighterKeys[0] || "");
let enemyKey = playerKey !== "jago_hitam" && fighterKeys.includes("jago_hitam")
  ? "jago_hitam"
  : (fighterKeys.find((k) => k !== playerKey) || fighterKeys[0] || "");

const timeouts = [];
const particles = [];
const damageTexts = [];

const imgArena = new Image();

function getFighterConfig(key) {
  return fightersCatalog[key] || Object.values(fightersCatalog)[0] || {
    label: "🐓 Fighter",
    src: "",
    maxHp: 110,
    width: 150,
    height: 150,
    particleColor: "#a13110",
    stats: {}
  };
}

function createFighterState(cfg, slot) {
  const s = cfg.stats || {};
  const footOffsetY = Number(cfg.footOffsetY) || 0;
  const baseX = slot.x;
  const baseY = slot.y + footOffsetY;

  const baseImg = new Image();
  const state = {
    id: cfg.label || "🐓 Fighter",
    initialFacing: slot.facing,
    spriteFacing: cfg.spriteFacing ?? 1,
    facing: slot.facing,
    slotSide: slot.facing === 1 ? "left" : "right",
    baseX,
    baseY,
    x: baseX,
    y: baseY,
    clashMidX: null,
    clashImpactX: null,
    clashTargetX: null,
    clashLift: null,
    clashRebound: 0,
    width: cfg.width || 150,
    height: cfg.height || 150,
    hp: cfg.maxHp || 110,
    maxHp: cfg.maxHp || 110,
    particleColor: cfg.particleColor || "#a13110",
    poses: cfg.poses || {},
    baseImg,
    poseImages: { idle: baseImg },
    ready: false,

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

  loadFighterAssets(state, cfg.src);
  return state;
}

function loadFighterAssets(fighter, fallbackSrc) {
  const clearAssetError = (label) => {
    assetErrors = assetErrors.filter((e) => e !== label);
    refreshStatusNote();
  };

  const addAssetError = (label) => {
    if (!assetErrors.includes(label)) assetErrors.push(label);
    refreshStatusNote();
  };

  if (fallbackSrc) {
    fighter.baseImg.onload = () => {
      fighter.ready = true;
      fighter.poseImages.idle = fighter.baseImg;
      clearAssetError(fallbackSrc);
      if (arenaReady && player.ready && enemy.ready && !battleStarted && !roundOver) {
        announce("SIAP! TEKAN START!");
      }
    };
    fighter.baseImg.onerror = () => {
      addAssetError(fallbackSrc);
    };
    fighter.baseImg.src = fallbackSrc;
  } else {
    fighter.ready = true;
  }

  const poseMap = fighter.poses || {};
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

let player = createFighterState(getFighterConfig(playerKey), ARENA_SLOTS.left);
let enemy = createFighterState(getFighterConfig(enemyKey), ARENA_SLOTS.right);

function refreshStatusNote() {
  const note = document.getElementById("status-note");
  if (!note) return;
  if (assetErrors.length > 0) {
    note.textContent = "Gagal memuat: " + assetErrors.join(", ");
    if (!battleStarted) announce("CEK FILE ASET");
  } else if (note.textContent.startsWith("Gagal memuat:")) {
    note.textContent = "";
  }
}

function getPoseImage(fighter) {
  const stateOrder =
    fighter.state === "jump"
      ? ["jump", "attack", "idle", "ready"]
      : fighter.state === "block"
        ? ["block", "attack", "idle", "ready"]
        : fighter.state === "idle"
          ? (battleStarted ? ["ready", "idle"] : ["idle", "ready"])
          : [fighter.state, "idle", "ready"];

  for (const key of stateOrder) {
    const img = fighter.poseImages?.[key];
    if (img && img.complete && img.naturalWidth > 0) return img;
  }
  return fighter.baseImg;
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
  const pickersWrap = document.getElementById("fighter-pickers");
  const selPlayer = document.getElementById("select-player");
  const selEnemy = document.getElementById("select-enemy");

  if (battleWrap) battleWrap.style.display = "none";
  if (startWrap) startWrap.style.display = (!battleStarted && !roundOver) ? "flex" : "none";
  if (btnStart) btnStart.disabled = battleStarted || roundOver;
  if (resetWrap) resetWrap.style.display = roundOver ? "flex" : "none";
  if (pickersWrap) pickersWrap.style.display = battleStarted ? "none" : "flex";

  if (selPlayer) {
    selPlayer.value = playerKey;
    selPlayer.disabled = battleStarted;
  }
  if (selEnemy) {
    selEnemy.value = enemyKey;
    selEnemy.disabled = battleStarted;
  }
}

function populateFighterSelectors() {
  const selPlayer = document.getElementById("select-player");
  const selEnemy = document.getElementById("select-enemy");
  const selectors = [selPlayer, selEnemy].filter(Boolean);

  selectors.forEach((sel) => {
    sel.innerHTML = "";
    fighterKeys.forEach((key) => {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = fightersCatalog[key]?.label || key;
      sel.appendChild(opt);
    });
  });

  if (selPlayer) {
    selPlayer.value = playerKey;
    selPlayer.addEventListener("change", () => {
      if (battleStarted) return;
      playerKey = selPlayer.value;
      window.PlayerData?.set({ selected: playerKey });
      rebuildFighters(false);
    });
  }

  if (selEnemy) {
    selEnemy.value = enemyKey;
    selEnemy.addEventListener("change", () => {
      if (battleStarted) return;
      enemyKey = selEnemy.value;
      rebuildFighters(false);
    });
  }
}

function rebuildFighters(keepAnnounce = false) {
  clearScheduled();
  particles.length = 0;
  damageTexts.length = 0;
  roundOver = false;
  battleStarted = false;
  autoBusy = false;

  player = createFighterState(getFighterConfig(playerKey), ARENA_SLOTS.left);
  enemy = createFighterState(getFighterConfig(enemyKey), ARENA_SLOTS.right);

  updateHUD();
  syncControls();
  if (!keepAnnounce) {
    announce(`${player.id} vs ${enemy.id} — TEKAN START!`);
  }
}

function updateHUD() {
  const pHpPct = player.maxHp ? (player.hp / player.maxHp) * 100 : 0;
  const eHpPct = enemy.maxHp ? (enemy.hp / enemy.maxHp) * 100 : 0;

  document.getElementById("player-name").textContent = player.id;
  document.getElementById("enemy-name").textContent = enemy.id;

  document.getElementById("player-hp").style.width = `${pHpPct}%`;
  document.getElementById("player-hp-text").textContent = `${player.hp} / ${player.maxHp} HP`;

  document.getElementById("enemy-hp").style.width = `${eHpPct}%`;
  document.getElementById("enemy-hp-text").textContent = `${enemy.hp} / ${enemy.maxHp} HP`;

  document.getElementById("score-player").textContent = `Menang: ${scores.win}`;
  document.getElementById("score-enemy").textContent = `Kalah: ${scores.loss}`;

  const healInfo = document.getElementById("heal-info");
  if (healInfo) healInfo.textContent = `Rawat: ${player.healsLeft}x | ${enemy.healsLeft}x`;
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

  const won = winner === "player" ? player : enemy;
  const lost = winner === "player" ? enemy : player;
  won.state = "win";
  lost.state = "lose";

  if (winner === "player") {
    scores.win++;
    announce(`${player.id} MENANG!`);
  } else {
    scores.loss++;
    announce(`${enemy.id} MENANG!`);
  }
  saveScores();
  window.PlayerData?.record(playerKey, winner === "player");
  updateHUD();
  syncControls();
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
    defender.state = "dodge";
    defender.timer = 0;
    const midX = (attacker.x + defender.x) / 2;
    spawnParticles(midX, defender.baseY + 8, 12, "#d7ccc8");
    spawnDamageText("ELAK!", defender.x, defender.y - 85, "#81d4fa");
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
  const clashMidX = (player.baseX + enemy.baseX) / 2;
  const pIsLeft = player.baseX <= enemy.baseX;
  const gap = 38;

  player.state = pJump ? "jump" : "attack";
  enemy.state = eJump ? "jump" : "attack";
  player.timer = 0;
  enemy.timer = 0;

  // Titik tabrakan terkunci: tidak boleh saling melewati clashMidX
  player.clashMidX = clashMidX;
  enemy.clashMidX = clashMidX;
  player.clashImpactX = pIsLeft ? clashMidX - gap : clashMidX + gap;
  enemy.clashImpactX = pIsLeft ? clashMidX + gap : clashMidX - gap;
  player.clashTargetX = player.clashImpactX;
  enemy.clashTargetX = enemy.clashImpactX;
  player.clashLift = pJump ? 145 : 95;
  enemy.clashLift = eJump ? 145 : 95;
  player.clashRebound = 0;
  enemy.clashRebound = 0;

  announce("TABRAKAN DI UDARA!");

  schedule(() => {
    if (roundOver) return;

    const pRes = resolveClashSide(player, enemy, pJump);
    const eRes = resolveClashSide(enemy, player, eJump);

    const pBounceDir = player.baseX <= enemy.baseX ? -1 : 1;
    const eBounceDir = enemy.baseX <= player.baseX ? -1 : 1;

    // Sisa HP sebelum dibulatkan ke 0, untuk menentukan pemenang saat KO bersamaan
    const pLeft = player.hp - eRes.damage;
    const eLeft = enemy.hp - pRes.damage;

    if (!pRes.dodged) {
      enemy.hp = Math.max(0, enemy.hp - pRes.damage);
      enemy.flashTimer = pRes.blocked ? 4 : 10;
      enemy.state = pRes.blocked ? "block" : "hurt";
      enemy.timer = 0;
      enemy.clashRebound = eBounceDir * (pRes.blocked ? 28 : 54);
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
      player.state = eRes.blocked ? "block" : "hurt";
      player.timer = 0;
      player.clashRebound = pBounceDir * (eRes.blocked ? 28 : 54);
      spawnDamageText(
        eRes.blocked ? `TANGKIS! -${eRes.damage}` : eRes.isCritical ? `KRIT! -${eRes.damage}` : `-${eRes.damage}`,
        player.x,
        player.y - 80,
        eRes.blocked ? "#90caf9" : eRes.isCritical ? "#ffd700" : "#ff3300"
      );
    }

    spawnParticles(clashMidX, Math.min(player.y, enemy.y) - 65, 22, "#ffe082");
    updateHUD();

    if (player.hp <= 0 && enemy.hp <= 0) {
      const playerWins = pLeft === eLeft ? Math.random() < 0.5 : pLeft > eLeft;
      finishRound(playerWins ? "player" : "enemy");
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

    const healed = [];
    [player, enemy].forEach((f) => {
      if (f.hp > 0 && f.hp <= f.maxHp * 0.4 && f.healsLeft > 0 && Math.random() < f.healChance) {
        performHeal(f);
        healed.push(f.id);
      }
    });
    if (healed.length === 2) announce("KEDUANYA MERAWAT DIRI!");

    const avgSpeed = Math.max(0.6, (player.attackSpeed + enemy.attackSpeed) / 2);
    const nextDelay = Math.round(980 / avgSpeed);

    schedule(() => {
      autoBusy = false;
      if (battleStarted && !roundOver) startAerialClash();
    }, nextDelay);
  }, 420);
}

function startAutoBattle() {
  if (battleStarted || roundOver) return;
  if (!player.ready || !enemy.ready) {
    announce("MEMUAT ASET...");
    return;
  }
  battleStarted = true;
  autoBusy = false;
  syncControls();
  announce("PERTARUNGAN UDARA DIMULAI!");

  schedule(() => {
    if (battleStarted && !roundOver) startAerialClash();
  }, 350);
}

function resetBattle() {
  rebuildFighters(false);
  announce("TEKAN START UNTUK BERADU!");
}

function updateFighterMotion(fighter, opponent, phaseOffset, time) {
  if (fighter.flashTimer > 0) fighter.flashTimer--;

  fighter.facing = opponent.baseX > fighter.baseX ? 1 : -1;
  const dir = fighter.facing;
  const isLeft = fighter.baseX <= opponent.baseX;
  const clashMidX = fighter.clashMidX ?? ((fighter.baseX + opponent.baseX) / 2);
  const gap = 38;
  const impactX = fighter.clashImpactX ?? (isLeft ? clashMidX - gap : clashMidX + gap);
  const clampImpact = (val) => (isLeft ? Math.min(val, impactX) : Math.max(val, impactX));
  const lift = fighter.clashLift ?? 110;

  if (fighter.state === "win" || fighter.state === "lose") {
    // turun ke tanah dan diam di posisi awal
    fighter.x += (fighter.baseX - fighter.x) * 0.15;
    fighter.y += (fighter.baseY - fighter.y) * 0.2;
    fighter.angle += (0 - fighter.angle) * 0.25;
    fighter.scaleX = 1;
    fighter.scaleY = 1;
  } else if (fighter.state === "idle") {
    fighter.clashRebound *= 0.8;
    const breathe = Math.sin(time * 0.006 + phaseOffset);
    fighter.scaleY = 1 + breathe * 0.03;
    fighter.scaleX = 1 - breathe * 0.015;
    fighter.x += (fighter.baseX + fighter.clashRebound - fighter.x) * 0.22;
    fighter.y = fighter.baseY + breathe * 2;
    fighter.angle += (0 - fighter.angle) * 0.25;
  } else if (fighter.state === "attack") {
    fighter.timer++;
    if (fighter.timer < 10) {
      const t = fighter.timer / 10;
      const ease = 1 - Math.pow(1 - t, 3);
      fighter.x = clampImpact(fighter.baseX + (impactX - fighter.baseX) * ease);
      fighter.y = fighter.baseY - Math.sin(t * Math.PI) * (lift * 0.65);
      fighter.angle = dir * 0.24 * ease;
      fighter.scaleX = 1.12;
      fighter.scaleY = 0.94;
    } else if (fighter.timer < 20) {
      fighter.x = impactX;
      fighter.y = fighter.baseY - lift * 0.45;
      fighter.angle = dir * 0.26;
      fighter.scaleX = 1.16;
      fighter.scaleY = 0.94;
    } else if (fighter.timer < 36) {
      const back = (fighter.timer - 20) / 16;
      const easeBack = 1 - Math.pow(1 - back, 2);
      fighter.x = fighter.baseX + (impactX - fighter.baseX) * (1 - easeBack);
      fighter.y = fighter.baseY - lift * 0.45 * (1 - easeBack);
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
      const startX = fighter.baseX - dir * 14;
      fighter.x = clampImpact(startX + (impactX - startX) * ease);
      fighter.y = fighter.baseY + 8 - Math.sin(t * Math.PI * 0.88) * lift;
      fighter.angle = dir * 0.42 * ease;
      fighter.scaleX = 1.22;
      fighter.scaleY = 1.08;
    } else if (fighter.timer < 28) {
      fighter.x = impactX;
      fighter.y = fighter.baseY - lift * 0.72;
      fighter.angle = dir * 0.44;
      fighter.scaleX = 1.26;
      fighter.scaleY = 1.1;
    } else if (fighter.timer < 44) {
      const back = (fighter.timer - 28) / 16;
      const easeBack = back * back;
      fighter.x = fighter.baseX + (impactX - fighter.baseX) * (1 - easeBack);
      fighter.y = fighter.baseY - lift * 0.72 * (1 - easeBack);
      fighter.angle = dir * 0.44 * (1 - easeBack);
      fighter.scaleX = 1 + 0.26 * (1 - easeBack);
      fighter.scaleY = 1 + 0.1 * (1 - easeBack);
    } else {
      fighter.state = "idle";
    }
  } else if (fighter.state === "block") {
    fighter.timer++;
    fighter.clashRebound *= 0.86;
    const t = Math.min(1, fighter.timer / 12);
    const arc = Math.sin(t * Math.PI);
    const blockTarget = fighter.baseX + (impactX - fighter.baseX) * 0.45 + fighter.clashRebound;
    fighter.x = clampImpact(blockTarget);
    fighter.y = fighter.baseY - arc * 56;
    fighter.angle = dir * 0.2 * arc;
    fighter.scaleX = 1.1 + arc * 0.08;
    fighter.scaleY = 0.96;
    if (fighter.timer >= 24) fighter.state = "idle";
  } else if (fighter.state === "dodge") {
    fighter.timer++;
    fighter.clashRebound = 0;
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
    fighter.clashRebound *= 0.85;
    const shake = Math.sin(fighter.timer * 1.8) * 7;
    fighter.x = fighter.baseX + fighter.clashRebound + shake;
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

const tintCanvas = document.createElement("canvas");
const tintCtx = tintCanvas.getContext("2d");

function drawFighter(fighter) {
  const sprite = getPoseImage(fighter);
  if (!sprite || !sprite.complete || sprite.naturalWidth === 0) return;

  const spriteFacing = fighter.spriteFacing ?? 1;
  const flip = fighter.facing === spriteFacing ? 1 : -1;

  ctx.save();
  ctx.translate(fighter.x, fighter.y);
  ctx.rotate(fighter.angle);
  ctx.scale(fighter.scaleX * flip, fighter.scaleY);
  ctx.drawImage(sprite, -fighter.width / 2, -fighter.height, fighter.width, fighter.height);

  if (fighter.flashTimer > 0) {
    ctx.globalAlpha = Math.min(0.45, fighter.flashTimer * 0.045);
    tintCanvas.width = fighter.width;
    tintCanvas.height = fighter.height;
    tintCtx.drawImage(sprite, 0, 0, fighter.width, fighter.height);
    tintCtx.globalCompositeOperation = "source-in";
    tintCtx.fillStyle = "#ff5252";
    tintCtx.fillRect(0, 0, fighter.width, fighter.height);
    ctx.drawImage(tintCanvas, -fighter.width / 2, -fighter.height);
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

  const drawOrder = player.y > enemy.y ? [player, enemy] : [enemy, player];
  drawFighter(drawOrder[0]);
  drawFighter(drawOrder[1]);

  particles.forEach((p) => {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.life;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  damageTexts.forEach((d) => {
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

imgArena.onload = () => {
  arenaReady = true;
  assetErrors = assetErrors.filter((e) => e !== arenaConfig.src);
  refreshStatusNote();
  if (player.ready && enemy.ready && !battleStarted && !roundOver) {
    announce("SIAP! TEKAN START!");
  }
  syncControls();
};
imgArena.onerror = () => {
  if (!assetErrors.includes(arenaConfig.src)) assetErrors.push(arenaConfig.src);
  refreshStatusNote();
};
if (arenaConfig.src) imgArena.src = arenaConfig.src;

document.getElementById("btn-start")?.addEventListener("click", startAutoBattle);
document.getElementById("btn-reset")?.addEventListener("click", resetBattle);

populateFighterSelectors();
updateHUD();
syncControls();
const STEP = 1000 / 60;
let lastTime = null;
let accumulator = 0;

requestAnimationFrame(function gameLoop(time) {
  accumulator += lastTime === null ? STEP : Math.min(100, time - lastTime);
  lastTime = time;
  while (accumulator >= STEP) {
    updateEntities(time);
    accumulator -= STEP;
  }
  draw();
  requestAnimationFrame(gameLoop);
});
