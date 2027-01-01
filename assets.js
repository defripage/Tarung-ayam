window.GAME_ASSETS = {
  arenas: {
    saung_utama: {
      label: "Saung Utama",
      src: "./ringtinju.png",
      slots: {
        left: { x: 150, y: 670, facing: 1 },
        right: { x: 390, y: 660, facing: -1 }
      }
    }
  },
  fighters: {
    jago_merah: {
      label: "🐓 Jago Merah",
      src: "./merahidle.png",
      maxHp: 105,
      width: 150,
      height: 150,
      footOffsetY: 0,
      particleColor: "#a13110",
      stats: {
        attackPower: 16.5,
        attackSpeed: 1.0,
        critRate: 0.25,
        blockRate: 0.1
      },
      dodgeChance: 0.14,
      jumpPower: 1.3,
      healChance: 0.28,
      healAmount: 20,
      healsLeft: 2,
      poses: {
        idle: "./merahidle.png",
        ready: "./merahready.png",
        attack: "./merahattack.png",
        jump: "./merahattack.png",
        block: "./merahattack.png",
        dodge: "./merahdodge.png",
        hurt: "./merahhurt.png"
      }
    },
    jago_putih: {
      label: "🐓 Jago Putih",
      src: "./putihmenang.png",
      maxHp: 96,
      width: 160,
      height: 160,
      footOffsetY: 0,
      particleColor: "#e0e0e0",
      stats: {
        attackPower: 12.5,
        attackSpeed: 1.5,
        critRate: 0.2,
        blockRate: 0.15
      },
      dodgeChance: 0.22,
      jumpPower: 1.3,
      healChance: 0.28,
      healAmount: 20,
      healsLeft: 2,
      poses: {
        idle: "./putihidle.png",
        ready: "./putihready.png",
        attack: "./putihattack.png",
        block: "./putihattack.png",
        jump: "./putihattack.png",
        dodge: "./putihdodge.png",
        hurt: "./putihhurt.png"
      }
    },
    jago_hitam: {
      label: "🐓 Jago Hitam Putih",
      src: "./hitamputihidle.png",
      maxHp: 110,
      width: 160,
      height: 160,
      footOffsetY: 0,
      spriteFacing: -1, 
      particleColor: "#222222",
      stats: {
        attackPower: 13,
        attackSpeed: 1.2,
        critRate: 0.2,
        blockRate: 0.18
      },
      dodgeChance: 0.18,
      jumpPower: 1.3,
      healChance: 0.28,
      healAmount: 25,
      healsLeft: 2,
      poses: {
        idle: "./hitamputihidle.png",
        ready: "./hitamputihready.png",
        attack: "./hitamputihattack.png",
        block: "./hitamputihattack.png",
        jump: "./hitamputihattack.png",
        dodge: "./hitamputihdodge.png",
        hurt: "./hitamputihhurt.png"
      }
    },
    jago_botak: {
      label: "🐓 Jago Botak",
      src: "./botakready.png",
      maxHp: 120,
      width: 160,
      height: 160,
      footOffsetY: 0,
      spriteFacing: -1, 
      particleColor: "#444444",
      stats: {
        attackPower: 12.5,
        attackSpeed: 0.9,
        critRate: 0.1,
        blockRate: 0.28
      },
      dodgeChance: 0.12,
      jumpPower: 1.3,
      healChance: 0.4,
      healAmount: 28,
      healsLeft: 3,
      poses: {
        idle: "./botakidle.png",
        ready: "./botakready.png",
        attack: "./botakattack.png",
        block: "./botakattack.png",
        jump: "./botakattack.png",
        dodge: "./botakdodge.png",
        hurt: "./botakhurt.png"
      }
    }
  }
};
