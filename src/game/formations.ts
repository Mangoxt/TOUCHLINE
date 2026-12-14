export interface Slot {
  role: string;
  line: "GK" | "DEF" | "MID" | "ATT";
  x: number; // 0 = own goal, 100 = opponent goal
  y: number; // 0 = left touchline, 100 = right
}

export interface Formation {
  id: string;
  name: string;
  slots: Slot[];
}

const S = (role: string, line: Slot["line"], x: number, y: number): Slot => ({ role, line, x, y });

export const FORMATIONS: Formation[] = [
  {
    id: "4-3-3",
    name: "4-3-3",
    slots: [
      S("GK", "GK", 5, 50),
      S("RB", "DEF", 24, 84), S("CB", "DEF", 18, 62), S("CB", "DEF", 18, 38), S("LB", "DEF", 24, 16),
      S("CM", "MID", 40, 66), S("DM", "MID", 34, 50), S("CM", "MID", 40, 34),
      S("RW", "ATT", 72, 82), S("ST", "ATT", 80, 50), S("LW", "ATT", 72, 18),
    ],
  },
  {
    id: "4-2-3-1",
    name: "4-2-3-1",
    slots: [
      S("GK", "GK", 5, 50),
      S("RB", "DEF", 24, 84), S("CB", "DEF", 18, 62), S("CB", "DEF", 18, 38), S("LB", "DEF", 24, 16),
      S("DM", "MID", 34, 64), S("DM", "MID", 34, 36),
      S("RW", "ATT", 64, 82), S("CAM", "MID", 58, 50), S("LW", "ATT", 64, 18),
      S("ST", "ATT", 80, 50),
    ],
  },
  {
    id: "4-4-2",
    name: "4-4-2",
    slots: [
      S("GK", "GK", 5, 50),
      S("RB", "DEF", 24, 84), S("CB", "DEF", 18, 62), S("CB", "DEF", 18, 38), S("LB", "DEF", 24, 16),
      S("RM", "MID", 48, 84), S("CM", "MID", 40, 64), S("CM", "MID", 40, 36), S("LM", "MID", 48, 16),
      S("ST", "ATT", 78, 58), S("ST", "ATT", 78, 42),
    ],
  },
  {
    id: "4-4-1-1",
    name: "4-4-1-1",
    slots: [
      S("GK", "GK", 5, 50),
      S("RB", "DEF", 24, 84), S("CB", "DEF", 18, 62), S("CB", "DEF", 18, 38), S("LB", "DEF", 24, 16),
      S("RM", "MID", 48, 84), S("CM", "MID", 40, 64), S("CM", "MID", 40, 36), S("LM", "MID", 48, 16),
      S("CAM", "MID", 62, 50), S("ST", "ATT", 80, 50),
    ],
  },
  {
    id: "3-5-2",
    name: "3-5-2",
    slots: [
      S("GK", "GK", 5, 50),
      S("CB", "DEF", 18, 70), S("CB", "DEF", 20, 50), S("CB", "DEF", 18, 30),
      S("RWB", "MID", 46, 86), S("CM", "MID", 46, 68), S("DM", "MID", 40, 50), S("CM", "MID", 46, 32), S("LWB", "MID", 46, 14),
      S("ST", "ATT", 78, 58), S("ST", "ATT", 78, 42),
    ],
  },
  {
    id: "4-1-4-1",
    name: "4-1-4-1",
    slots: [
      S("GK", "GK", 5, 50),
      S("RB", "DEF", 24, 84), S("CB", "DEF", 18, 62), S("CB", "DEF", 18, 38), S("LB", "DEF", 24, 16),
      S("DM", "MID", 32, 50),
      S("RM", "MID", 54, 84), S("CM", "MID", 48, 64), S("CM", "MID", 48, 36), S("LM", "MID", 54, 16),
      S("ST", "ATT", 80, 50),
    ],
  },
  {
    id: "3-4-3",
    name: "3-4-3",
    slots: [
      S("GK", "GK", 5, 50),
      S("CB", "DEF", 18, 70), S("CB", "DEF", 20, 50), S("CB", "DEF", 18, 30),
      S("RM", "MID", 46, 84), S("CM", "MID", 40, 64), S("CM", "MID", 40, 36), S("LM", "MID", 46, 16),
      S("RW", "ATT", 72, 82), S("ST", "ATT", 80, 50), S("LW", "ATT", 72, 18),
    ],
  },
  {
    id: "5-3-2",
    name: "5-3-2",
    slots: [
      S("GK", "GK", 5, 50),
      S("RWB", "DEF", 26, 88), S("CB", "DEF", 16, 68), S("CB", "DEF", 20, 50), S("CB", "DEF", 16, 32), S("LWB", "DEF", 26, 12),
      S("CM", "MID", 46, 68), S("DM", "MID", 42, 50), S("CM", "MID", 46, 32),
      S("ST", "ATT", 74, 58), S("ST", "ATT", 74, 42),
    ],
  },
];

export const formationById = (id: string) => FORMATIONS.find((f) => f.id === id) ?? FORMATIONS[0];

export const MENTALITIES = ["Çok defansif", "Defansif", "Dengeli", "Ofansif", "Çok ofansif"];

/** Attribute indices in the player attribute array (see scripts/build-data.ts). */
export const A: Record<string, number> = {
  pace: 0, shooting: 1, passing: 2, dribbling: 3, defending: 4, physical: 5,
  finishing: 6, shortPass: 7, vision: 8, tackling: 9, reactions: 10, composure: 11,
  stamina: 12, strength: 13, acceleration: 14,
  gkReflex: 15, gkHandle: 16, gkDive: 17, gkPos: 18, gkKick: 19,
  agility: 20, longShots: 21, crossing: 22, control: 23,
};

export const ATTR_LABELS: [number, string][] = [
  [A.finishing, "Bitiricilik"], [A.longShots, "Uzaktan şut"], [A.shooting, "Şut"],
  [A.shortPass, "Pas"], [A.vision, "Vizyon"], [A.crossing, "Orta"],
  [A.control, "Kontrol"], [A.dribbling, "Dribbling"], [A.agility, "Çeviklik"],
  [A.tackling, "Müdahale"], [A.defending, "Defans"],
  [A.pace, "Hız"], [A.acceleration, "İvme"], [A.stamina, "Kondisyon"],
  [A.strength, "Güç"], [A.composure, "Soğukkanlılık"], [A.reactions, "Tepki"],
  [A.gkReflex, "Kaleci refleksi"], [A.gkHandle, "Top tutma"], [A.gkDive, "Uzanma"],
  [A.gkPos, "Kaleci pozisyonu"], [A.gkKick, "Degaj"],
];
