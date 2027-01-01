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
      poses: {
        idle: "./ayam-pemain.png",
        attack: "./ayam-pemain-attack.png",
        dodge: "./ayam-pemain-dodge.png",
        hurt: "./ayam-pemain-hurt.png"
      },
      maxHp: 100,
      width: 150,
      height: 150,
      particleColor: "#a13110",
      baseX: 150,
      baseY: 670
    },
    jago_hitam: {
      label: "🐓 Jago Hitam",
      src: "./ayam-lawan.png",
      poses: {
        idle: "./ayam-lawan.png",
        attack: "./ayam-lawan-attack.png",
        dodge: "./ayam-lawan-dodge.png",
        hurt: "./ayam-lawan-hurt.png"
      },
      maxHp: 100,
      width: 160,
      height: 160,
      particleColor: "#222222",
      baseX: 390,
      baseY: 660
    }
  }
};
