window.GAME_ASSETS = {
  arenas: {
    saung_utama: {
      label: "Saung Utama",
      src: "./arena.jpg"
    }
  },
  fighters: {
    jago_merah: {
      label: "🐓 Jago Merah",
      src: "./ayam-pemain.png",
      maxHp: 100,
      width: 150,
      height: 150,
      particleColor: "#a13110",
      baseX: 150,
      baseY: 670,
      stats: {
        attackPower: 14,
        attackSpeed: 1.0,
        critRate: 0.25,
        blockRate: 0.15
      },
      dodgeChance: 0.18,
      jumpPower: 1.30,
      healChance: 0.28,
      healAmount: 25,
      healsLeft: 2,
      poses: {
        idle: "./ayam-pemain-ready.png",
        ready: "./ayam-pemain-ready.png",
        attack: "./ayam-pemain-attack.png",
        jump: "./ayam-pemain-attack.png",
        block: "./ayam-pemain-attack.png",
        dodge: "./ayam-pemain-dodge.png",
        hurt: "./ayam-pemain-hurt.png"
      }
    },
    jago_hitam: {
      label: "🐓 Jago Hitam",
      src: "./ayam-lawan.png",
      maxHp: 110,
      width: 160,
      height: 160,
      particleColor: "#222222",
      baseX: 390,
      baseY: 660,
      stats: {
        attackPower: 13,
        attackSpeed: 1.2,
        critRate: 0.2,
        blockRate: 0.22
      },
      dodgeChance: 0.20,
      jumpPower: 1.30,
      healChance: 0.28,
      healAmount: 25,
      healsLeft: 2,
      poses: {
        idle: "./ayam-lawan-ready.png",
        ready: "./ayam-lawan-ready.png",
        attack: "./ayam-lawan-attack.png",
        block: "./ayam-lawan-attack.png",
        jump: "./ayam-lawan-attack.png",
        dodge: "./ayam-lawan-dodge.png",
        hurt: "./ayam-lawan-hurt.png"
      }
    }
  }
};
