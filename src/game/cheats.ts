import { useGame } from "./store";
import { autoLineup, marketValue, money } from "./core";
import { movePlayer } from "./season";
import type { Career } from "../types";

/**
 * Console cheats. Open the browser console and type __hile.yardim().
 */

const LOCKED = "Multiplayer açıkken hile kapalıdır.";

/** Cheats are off for the whole multiplayer session. */
function locked(): boolean {
  const s = useGame.getState();
  return s.multiplayer || s.screen === "multi";
}

function mutate(fn: (c: Career) => void): string {
  if (locked()) return LOCKED;
  const s = useGame.getState();
  if (!s.career) return "Önce bir kariyer başlat.";
  const next: Career = structuredClone(s.career);
  fn(next);
  s.setCareer(next);
  return "Tamam.";
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");

function squadIds(c: Career) {
  return c.squads[c.clubId] ?? [];
}

const HELP = [
  "TOUCHLINE hile komutları (tarayıcı konsoluna yaz):",
  "__hile.para(100000000)    → kasaya ve transfer bütçesine para ekle",
  "__hile.moral(100)         → tüm kadronun moralini ayarla",
  "__hile.guc(90)            → tüm kadronun gücünü ayarla",
  "__hile.sifa()             → sakatlık ve cezaları sil, kondisyonu doldur",
  "__hile.kadro()            → otomatik en iyi 11'i diz",
  "__hile.al('mbappe')       → isim veya id ile oyuncuyu bedava al",
  "__hile.emekli()           → kariyeri bitir (emekli ol)",
  "__hile.sifirla()          → kaydı sil, yeni kariyere dön",
  "Multiplayer açıkken hile komutları çalışmaz.",
].join("\n");

export const cheats = {
  yardim() {
    console.log(HELP);
    return HELP;
  },

  para(amount = 100_000_000) {
    if (locked()) return LOCKED;
    let out = "";
    mutate((c) => {
      const fin = c.finances[c.clubId];
      fin.balance += amount;
      fin.transferBudget += amount;
      out = `Kasa: ${money(fin.balance)} · Transfer: ${money(fin.transferBudget)}`;
    });
    console.log(out);
    return out;
  },

  moral(value = 100) {
    if (locked()) return LOCKED;
    const v = Math.max(0, Math.min(100, Math.round(value)));
    let n = 0;
    mutate((c) => {
      for (const id of squadIds(c)) {
        const p = c.players[id];
        if (p) {
          p.morale = v;
          n++;
        }
      }
    });
    return `${n} oyuncunun morali ${v} oldu.`;
  },

  guc(value = 90) {
    if (locked()) return LOCKED;
    const v = Math.max(30, Math.min(99, Math.round(value)));
    let n = 0;
    mutate((c) => {
      for (const id of squadIds(c)) {
        const p = c.players[id];
        if (!p) continue;
        p.ca = v;
        p.pa = Math.max(p.pa, v);
        p.a = p.a.map(() => v);
        p.value = marketValue(p.ca, p.age);
        p.form = 85;
        n++;
      }
    });
    return `${n} oyuncunun gücü ${v} oldu.`;
  },

  sifa() {
    if (locked()) return LOCKED;
    let n = 0;
    mutate((c) => {
      for (const p of Object.values(c.players)) {
        if (p.clubId !== c.clubId) continue;
        p.injury = 0;
        p.ban = 0;
        p.fitness = 100;
        n++;
      }
    });
    return `${n} oyuncu iyileşti.`;
  },

  kadro() {
    if (locked()) return LOCKED;
    let out = "";
    mutate((c) => {
      const t = c.tactics[c.clubId];
      if (!t) return;
      const { lineup, bench } = autoLineup(c, c.clubId, t.formation);
      t.lineup = lineup;
      t.bench = bench;
      out = `${t.formation} dizilişi kuruldu.`;
    });
    console.log(out);
    return out;
  },

  al(query: string) {
    if (locked()) return LOCKED;
    if (!query) return "Bir isim veya oyuncu id'si yaz. Örnek: __hile.al('mbappe')";
    const needle = norm(String(query));
    let out = "";
    mutate((c) => {
      const found = Object.values(c.players)
        .filter((p) => p.clubId && p.clubId !== c.clubId)
        .filter((p) => p.id.toLowerCase() === needle || norm(p.name).includes(needle))
        .sort((a, b) => b.ca - a.ca)[0];
      if (!found) {
        out = "Oyuncu bulunamadı.";
        return;
      }
      movePlayer(c, found.id, c.clubId, 0);
      out = `${found.name} bedava kadrona katıldı.`;
    });
    console.log(out);
    return out;
  },

  emekli() {
    if (locked()) return LOCKED;
    useGame.getState().retire();
    return "Emekli oldun. Kariyer bitti.";
  },

  sifirla() {
    if (locked()) return LOCKED;
    void useGame.getState().reset();
    return "Kayıt silindi.";
  },
};

export function installCheats() {
  const w = window as unknown as { __hile?: typeof cheats };
  w.__hile = cheats;
  console.log("Hile komutları hazır. Liste için: __hile.yardim()");
}
