import type { Career, PressQuestion, TalkLog } from "../types";
import { squadOf } from "./core";
import { SPECIAL_TALK_LINES, isSpecialPlayer, keepSpecialMorale } from "./specialPlayers";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

export type TalkKind = "praise" | "encourage" | "demand" | "warn";

export const TALK_OPTIONS: { kind: TalkKind; label: string; hint: string }[] = [
  { kind: "praise", label: "Öv", hint: "Formunu ve çabasını överek güvenini artır." },
  { kind: "encourage", label: "Cesaretlendir", hint: "Rahatlat ve moral ver, risk yok." },
  { kind: "demand", label: "Sorumluluk ver", hint: "Daha fazlasını iste. Moral iyiyse işe yarar." },
  { kind: "warn", label: "Sert uyar", hint: "Performansı eleştir. Formu artar, morali düşer." },
];

const PRAISE_LINES = [
  "Hocam sağ olun, bu sözler beni motive etti.",
  "Bunu duymak güzel. Daha fazlasını yapacağım.",
  "Takım için her şeyi yaparım, teşekkürler hocam.",
];
const ENCOURAGE_LINES = [
  "Bana güvendiğiniz için sağ olun hocam.",
  "Rahatladım. Saha içinde elimden geleni yapacağım.",
  "Bu konuşma bana iyi geldi hocam.",
];
const DEMAND_LINES = [
  "Anladım hocam, üzerine koyacağım.",
  "Haklısınız, benden daha fazlasını göreceksiniz.",
  "Bunu kanıtlamak için sabırsızlanıyorum.",
];
const DEMAND_BAD = [
  "Bana bu kadar yüklenmeniz adil değil hocam.",
  "Her maç eleştiriliyorum, moralim bozuluyor.",
  "Kendimi baskı altında hissediyorum.",
];
const WARN_LINES = [
  "Eleştirinizi anlıyorum, saha içinde cevap vereceğim.",
  "Haklısınız hocam, daha sert oynayacağım.",
  "Bunu hafta sonu göstereceğim.",
];
const WARN_BAD = [
  "Bana böyle konuşmanız güvenimi sarstı hocam.",
  "Takımdan ayrılmayı ciddi ciddi düşünüyorum.",
  "Bu konuşma beni gerçekten kırdı.",
];

export interface TalkResult {
  message: string;
  reaction: "good" | "neutral" | "bad";
  delta: number;
}

/** One-to-one talk with a player. Changes morale, sometimes form. */
export function talkToPlayer(career: Career, playerId: string, kind: TalkKind): TalkResult {
  const p = career.players[playerId];
  if (!p) return { message: "Oyuncu bulunamadı.", reaction: "neutral", delta: 0 };
  if (p.clubId !== career.clubId) return { message: "Bu oyuncu senin kadronda değil.", reaction: "neutral", delta: 0 };

  const before = p.morale;
  if (isSpecialPlayer(p.id)) {
    p.morale = 100;
    const curse = pick(SPECIAL_TALK_LINES);
    const log: TalkLog = { date: career.date, playerId: p.id, kind, message: curse, delta: 0 };
    career.talks = [log, ...(career.talks ?? [])].slice(0, 40);
    return { message: `${p.name}: "${curse}" (moral +0)`, reaction: "bad", delta: 0 };
  }
  let delta = 0;
  let form = 0;
  let reaction: TalkResult["reaction"] = "neutral";
  let quote = "";

  switch (kind) {
    case "praise": {
      delta = p.morale < 70 ? 7 : p.morale < 88 ? 4 : 1;
      quote = pick(PRAISE_LINES);
      reaction = "good";
      break;
    }
    case "encourage": {
      delta = p.morale < 50 ? 8 : 4;
      form = 2;
      quote = pick(ENCOURAGE_LINES);
      reaction = "good";
      break;
    }
    case "demand": {
      if (p.morale >= 55 || p.age >= 27) {
        delta = 3;
        form = 4;
        quote = pick(DEMAND_LINES);
        reaction = "good";
      } else {
        delta = -5;
        quote = pick(DEMAND_BAD);
        reaction = "bad";
      }
      break;
    }
    case "warn": {
      if (p.morale < 45 && Math.random() < 0.5) {
        delta = -9;
        quote = pick(WARN_BAD);
        reaction = "bad";
      } else {
        delta = -3;
        form = 5;
        quote = pick(WARN_LINES);
        reaction = "neutral";
      }
      break;
    }
  }

  p.morale = clamp(before + delta, 15, 100);
  p.form = clamp(p.form + form, 10, 100);

  const log: TalkLog = {
    date: career.date,
    playerId: p.id,
    kind,
    message: quote,
    delta: p.morale - before,
  };
  career.talks = [log, ...(career.talks ?? [])].slice(0, 40);

  return { message: `${p.name}: "${quote}" (moral ${delta >= 0 ? "+" : ""}${delta})`, reaction, delta };
}

function lastResult(career: Career) {
  const mine = career.fixtures
    .filter((f) => f.played && (f.home === career.clubId || f.away === career.clubId))
    .sort((a, b) => b.date.localeCompare(a.date));
  const f = mine[0];
  if (!f) return null;
  const home = f.home === career.clubId;
  const gf = home ? f.hg : f.ag;
  const ga = home ? f.ag : f.hg;
  return {
    opponent: f.home === career.clubId ? f.away : f.home,
    won: gf > ga,
    drew: gf === ga,
    gf,
    ga,
  };
}

/** Build the press conference for the current situation. */
export function buildPress(career: Career): PressQuestion[] {
  const r = lastResult(career);
  const squad = squadOf(career, career.clubId);
  const star = [...squad].sort((a, b) => b.ca - a.ca)[0];
  const unhappy = [...squad].sort((a, b) => a.morale - b.morale)[0];
  const clubName = career.clubs[career.clubId].name;
  const out: PressQuestion[] = [];

  if (r) {
    const oppName = career.clubs[r.opponent].name;
    out.push({
      id: `press-result-${career.date}`,
      topic: "Son maç",
      question: r.won
        ? `${clubName}, ${oppName} karşısında ${r.gf}-${r.ga} kazandı. Bu takım şampiyonluk yarışında mı?`
        : r.drew
          ? `${oppName} ile ${r.gf}-${r.ga} berabere kaldınız. İki puan kaybı mı?`
          : `${oppName} karşısında ${r.gf}-${r.ga} yenildiniz. Nerede hata vardı?`,
      answers: r.won
        ? [
            { label: "Sakin", text: "Bir maçla şampiyon olunmaz. Sakin kalıp işimize bakacağız.", morale: 2, board: 0, fans: 0 },
            { label: "İddialı", text: "Bu takım herkesle oynar. Hedefimiz yukarısı.", morale: 1, board: 3, fans: 4 },
            { label: "Eleştirel", text: "Rakip zayıftı. Daha iyisini yapmalıyız, kendimize bakıyoruz.", morale: -2, board: 1, fans: 1 },
          ]
        : r.drew
          ? [
              { label: "Sakin", text: "Beraberlik adil. Futbolcularımın çabasından memnunum.", morale: 3, board: 0, fans: 0 },
              { label: "Açık", text: "İki puan kaybı. Son paslarda daha iyi olmalıyız.", morale: -1, board: 2, fans: 1 },
              { label: "Suçlu", text: "Hakem kararları maçı değiştirdi.", morale: 0, board: 1, fans: 2 },
            ]
          : [
              { label: "Savunmacı", text: "Oyuncularım her şeyi verdi. Sonuç benim sorumluluğum.", morale: 4, board: 1, fans: 1 },
              { label: "Açık", text: "Bunu kabul edemem. Bu hafta sert çalışacağız.", morale: -2, board: 3, fans: 2 },
              { label: "Sakin", text: "Uzun bir sezon. Bu maçı unutup ileri bakacağız.", morale: 1, board: 0, fans: 0 },
            ],
    });
  }

  if (star) {
    const willLeave = star.contract <= career.season + 1;
    out.push({
      id: `press-star-${career.date}`,
      topic: "Kilit oyuncu",
      question: willLeave
        ? `${star.name}'in sözleşmesi sezon sonunda bitiyor. Kulüpte kalacak mı?`
        : `${star.name} formda. Büyük kulüpler onu istiyor. Satmayı düşünür müsünüz?`,
      answers: [
        { label: "Güven", text: `${star.name} bu kulübün oyuncusu. Kalacak.`, morale: 4, board: 1, fans: 3 },
        { label: "Pazarlık", text: "Teklif gelirse konuşuruz. Her oyuncunun bir fiyatı var.", morale: -2, board: 2, fans: -2 },
        { label: "Geçiştir", text: "Şu an sadece sahadaki işimize bakıyoruz.", morale: 1, board: 0, fans: 0 },
      ],
    });
  }

  if (unhappy && unhappy.morale < 55) {
    out.push({
      id: `press-unhappy-${career.date}`,
      topic: "Kadro içi",
      question: `${unhappy.name} son haftalarda mutlu görünmüyor. Bu bir sorun mu?`,
      answers: [
        { label: "Destek", text: "Her oyuncumuz bizim için değerli. Onunla konuşacağım.", morale: 3, board: 0, fans: 0 },
        { label: "Sert", text: "Kimse kulüpten büyük değil. Formayı hak eden giyer.", morale: -3, board: 2, fans: 2 },
        { label: "Kısa", text: "İç meselelerimizi soyunma odasında çözeriz.", morale: 1, board: 0, fans: 0 },
      ],
    });
  }

  out.push({
    id: `press-board-${career.date}`,
    topic: "Hedef",
    question: `Yönetim bu sezon senden "${career.boardTarget}" bekliyor. Bu hedef gerçekçi mi?`,
    answers: [
      { label: "Kendine güven", text: "Bu hedefin üstüne çıkmak için buradayım.", morale: 2, board: 3, fans: 2 },
      { label: "Temkinli", text: "Adım adım gidiyoruz. Hedef bizim için doğru.", morale: 1, board: 1, fans: 0 },
      { label: "Baskı", text: "Bana daha fazla transfer lazım, yoksa bu hedef zor.", morale: 0, board: -3, fans: 1 },
    ],
  });

  return out;
}

/** Apply one press answer. Returns the quote that goes to the inbox. */
export function answerPress(career: Career, questionIndex: number, answerIndex: number): string | null {
  const press = career.press;
  if (!press) return null;
  const q = press.pending[questionIndex];
  if (!q) return null;
  const a = q.answers[answerIndex];
  if (!a) return null;

  for (const p of squadOf(career, career.clubId)) {
    p.morale = clamp(p.morale + a.morale, 15, 100);
    keepSpecialMorale(p);
  }
  career.boardConfidence = clamp(career.boardConfidence + a.board, 0, 100);
  career.fans = clamp((career.fans ?? 55) + a.fans, 0, 100);

  press.history = [{ date: career.date, question: q.question, answer: a.text }, ...(press.history ?? [])].slice(0, 20);
  press.pending = press.pending.filter((_, i) => i !== questionIndex);

  if (press.pending.length === 0) {
    career.inbox.unshift({
      id: `press-${career.date}-${press.history.length}`,
      date: career.date,
      from: "Basın Toplantısı",
      subject: "Bugünkü basın toplantısı",
      body: press.history
        .slice(0, 3)
        .map((h) => `Soru: ${h.question}\nCevap: "${h.answer}"`)
        .join("\n\n"),
      read: false,
      tone: "info",
    });
  }

  return a.text;
}
