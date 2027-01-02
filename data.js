// Satu-satunya pintu data pemain. Nanti isinya diganti database (multiplayer).
window.PlayerData = (() => {
  const KEY = "tarung_ayam_profile_v1";
  const load = () => {
    const base = { name: "Pemilik Ayam", selected: "jago_merah", records: {} };
    try { return { ...base, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return base; }
  };
  const save = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };
  return {
    get: load,
    set(patch) { save({ ...load(), ...patch }); },
    record(key, won) {
      const d = load();
      const r = d.records[key] || { win: 0, loss: 0 };
      r[won ? "win" : "loss"]++;
      d.records[key] = r;
      save(d);
    }
  };
})();
