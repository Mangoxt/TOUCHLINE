import type { Career, GPlayer } from "../types";

/**
 * Player replies for one-to-one talks and team talks.
 * A reply depends on the player: age, quality, traits, morale, form,
 * nationality, injury, ban, transfer list and contract.
 */

export type TalkKindName = "praise" | "encourage" | "demand" | "warn";
export type TalkOutcome = "good" | "neutral" | "bad";

const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

const WARRIOR_TRAITS = ["Enforcer", "Bruiser", "Aerial Fortress", "Block", "Press Proven", "Slide Tackle", "Intercept", "Jockey"];
const CALM_TRAITS = ["Technical", "Inventive", "Dead Ball", "Finesse Shot", "Pinged Pass", "Incisive Pass", "Footwork"];
const FAST_TRAITS = ["Rapid", "Quick Step", "Whipped Pass"];

/** Tags that describe this player right now. */
export function playerTags(career: Career, p: GPlayer): string[] {
  const tags: string[] = [];
  if (p.age <= 21) tags.push("genc");
  if (p.age >= 31) tags.push("tec");
  if (p.ca >= 82) tags.push("yildiz");
  if (p.ca >= 76 && p.age >= 26) tags.push("lider");
  if (p.traits.some((t) => WARRIOR_TRAITS.includes(t))) tags.push("savas");
  if (p.traits.some((t) => CALM_TRAITS.includes(t))) tags.push("sakin");
  if (p.traits.some((t) => FAST_TRAITS.includes(t))) tags.push("hizli");
  if (p.nat && p.nat !== "Türkiye") tags.push("yabanci");
  if (p.morale < 50) tags.push("mutsuz");
  if (p.morale >= 82) tags.push("mutlu");
  if (p.form >= 65) tags.push("formda");
  if (p.form < 45) tags.push("formsuz");
  if (p.injury > 0) tags.push("sakat");
  if (p.ban > 0) tags.push("cezali");
  if (p.listed) tags.push("satista");
  if (p.contract <= career.season + 1) tags.push("sozlesme");
  const lineup = career.tactics[career.clubId]?.lineup ?? [];
  if (lineup.length > 0 && !lineup.includes(p.id)) tags.push("yedek");
  return tags;
}

interface Bucket {
  tags?: string[];
  lines: string[];
}

const BUCKETS: Record<string, Bucket[]> = {
  "praise|good": [
    {
      lines: [
        "Sağ olun hocam, bu sözler bana güç verdi. Sahada karşılığını vereceğim.",
        "Bunu duymak güzel hocam. Kendime daha çok güveniyorum artık.",
        "Teşekkürler hocam. Takım için elimden gelenin fazlasını yapacağım.",
        "Övgünüzü hak ettiğimi göstermek için sabırsızlanıyorum hocam.",
        "Bu takımda değer gördüğümü bilmek güzel hocam.",
        "Bugün moralim yerine geldi hocam, antrenmanda göreceksiniz.",
        "Sizin gibi bir hocayla çalışmak şans hocam. Sağ olun.",
        "Duyduklarım beni ateşledi hocam. Hafta sonu farklı olacağım.",
        "Bu sözler için teşekkürler hocam. Elimden geleni fazlasıyla yapacağım.",
        "Övgüyü seven biriyim hocam, bugün daha da çok çalışırım.",
      ],
    },
    {
      tags: ["genc"],
      lines: [
        "Hocam çok teşekkür ederim, daha çok çalışacağım. Bana güvendiğiniz için mutluyum.",
        "İlk kez bir hoca bana böyle konuştu hocam. Bunu unutmayacağım.",
        "A takımda kalmak istiyorum hocam. Bugün bunu daha çok istiyorum.",
        "Abilerimin yanında oynamak gurur hocam, siz de güveniyorsunuz.",
      ],
    },
    {
      tags: ["tec"],
      lines: [
        "Yıllardır bu işi yapıyorum hocam, ama bu sözler yine de işe yarıyor.",
        "Gençlere de söyleyin hocam, bu takımda övgü kazanılıyor.",
        "Bu yaşta bile bir hocanın güveni insanı gençleştiriyor hocam.",
      ],
    },
    {
      tags: ["yildiz"],
      lines: [
        "Bu seviyede kalmak için çalışmaya devam hocam. Sağ olun.",
        "Büyük kulüpler beni izliyor hocam ama ben burada mutluyum.",
        "Yıldızımı parlatan sizsiniz hocam, bunu biliyorum.",
      ],
    },
    {
      tags: ["savas"],
      lines: [
        "Ben sahada konuşurum hocam. Övgünüzü de hak edeceğim.",
        "Sert oyun benim işim hocam, bu hafta daha sert olacağım.",
        "Kanım kaynadı hocam, rakip kim olursa olsun bırakmam.",
      ],
    },
    {
      tags: ["sakin"],
      lines: [
        "Futbolu sakin kafayla oynuyorum hocam. Bu güven bana iyi geldi.",
        "Teknik oyuncuya güven lazım hocam. Bugün o güveni hissettim.",
        "Sözleriniz oyunuma yansıyacak hocam, top ayağımda daha rahat olacağım.",
      ],
    },
    {
      tags: ["hizli"],
      lines: ["Hızımı bu hafta göstereceğim hocam, kanattan kopup geleceğim."],
    },
    {
      tags: ["yabanci"],
      lines: [
        "Teşekkür hocam. Ben burada çok mutlu. Siz iyi insan.",
        "Hocam ben anladım, güzel sözler. Ben daha çok çalışmak.",
        "Ben bu şehir seviyorum hocam. Siz güven, ben oynamak.",
        "Thank you, hocam! Ben kalp burada. Ben takım için savaş.",
      ],
    },
    {
      tags: ["mutsuz"],
      lines: ["Uzun zamandır böyle bir şey duymamıştım hocam. İyi geldi, gerçekten."],
    },
    {
      tags: ["formsuz"],
      lines: ["Kötü gidişatı biliyorum hocam. Bu sözler beni tekrar ayağa kaldırır."],
    },
    {
      tags: ["yedek"],
      lines: ["Kulübede beklemek zor hocam. Bu sözlerden sonra fırsatı kaçırmam."],
    },
  ],

  "praise|neutral": [
    {
      lines: [
        "Sağ olun hocam. Moralim zaten yerinde, böyle devam.",
        "Bunu duymak güzel hocam, ama asıl iş saha içinde.",
        "Teşekkürler hocam. Hep böyle konuşun, ben de böyle oynayayım.",
      ],
    },
    {
      tags: ["yildiz", "mutlu"],
      lines: ["Sağ olun hocam, ama kendimi kanıtlamam gerektiğini biliyorum. O yüzden çalışmaya devam."],
    },
  ],

  "encourage|good": [
    {
      lines: [
        "Rahatladım hocam, omzumdaki yük kalktı.",
        "Bana güvendiğinizi bilmek yeter hocam.",
        "Sakin kafayla oynayacağım hocam, söz.",
        "Bu konuşma bana iyi geldi hocam. Yarın daha iyi olacağım.",
        "Endişelenmeyin hocam, kafam rahat artık.",
        "Takım arkadaşlarıma da moral vereceğim hocam.",
        "Hata yapmaktan korkmuyorum artık hocam.",
        "İçim rahatladı hocam, saha içinde daha cesur olacağım.",
      ],
    },
    {
      tags: ["genc"],
      lines: [
        "İlk maçlarımda heyecanlanıyorum hocam, bugün daha rahat olacağım.",
        "Siz bana güvendikçe ben daha çok oynamak istiyorum hocam.",
      ],
    },
    {
      tags: ["tec"],
      lines: [
        "Tecrübeliyim hocam ama bazen sakin bir söz her şeyi değiştiriyor.",
        "Gençler heyecanlı hocam, merak etmeyin onları ben toparlarım.",
      ],
    },
    {
      tags: ["yabanci"],
      lines: [
        "Hocam ben anladı. Rahat, oyun güzel olacak.",
        "Ben zor gün geçtim hocam, şimdi rahat. Teşekkür.",
        "Aile uzak hocam, siz konuşmak iyi geldi.",
      ],
    },
    {
      tags: ["sakat"],
      lines: ["Sakatlık canımı sıkıyordu hocam, moral oldu. Dönüşüm daha güçlü olacak."],
    },
    {
      tags: ["yedek"],
      lines: ["Oynamak istiyorum hocam. Hazırım, siz söyleyin yeter."],
    },
    {
      tags: ["mutsuz"],
      lines: ["Bir süredir kafam karışıktı hocam. Şimdi daha iyiyim, sağ olun."],
    },
    {
      tags: ["formda"],
      lines: ["Formum iyi hocam, bu güvenle daha da yukarı çıkarım."],
    },
  ],

  "demand|good": [
    {
      lines: [
        "Anladım hocam, üzerine koyacağım. Söz veriyorum.",
        "Haklısınız hocam, benden daha fazlası lazım. Göreceksiniz.",
        "Baskı beni büyütür hocam. Bu hafta farklı olacak.",
        "Sorumluluk almak istiyorum hocam, bana güvenin.",
        "Takımı sırtlamaya hazırım hocam.",
        "Eleştirinizi not aldım hocam, antrenmanda cevap vereceğim.",
        "Daha fazlasını istemeniz doğru hocam. Ben de istiyorum.",
        "Bekleyin hocam, bu hafta beni tanıyacaksınız.",
      ],
    },
    {
      tags: ["lider"],
      lines: [
        "Bu takımın lideri benim hocam, sorumluluk bende.",
        "Soyunma odasını ben toparlarım hocam, siz rahat olun.",
      ],
    },
    {
      tags: ["genc"],
      lines: [
        "Bana bu kadar güveniyorsanız hocam, karşılığını vereceğim.",
        "Baskıdan korkmuyorum hocam. Genç yaşta öğrenmek iyi.",
      ],
    },
    {
      tags: ["tec"],
      lines: ["Bu yaştan sonra da öğrenilir hocam, merak etmeyin."],
    },
    {
      tags: ["yildiz"],
      lines: [
        "Yıldız oyuncu baskıda parlar hocam. Ben hazırım.",
        "Büyük maçları severim hocam. Bana yüklenin.",
      ],
    },
    {
      tags: ["yabanci"],
      lines: [
        "Ben anladım hocam. Ben daha çok koşmak, daha çok gol.",
        "Hocam ben savaş hazır. Siz bak, ben göster.",
      ],
    },
    {
      tags: ["savas"],
      lines: ["Baskı mı hocam? Ben o sahada kimseyi bırakmam."],
    },
    {
      tags: ["formsuz"],
      lines: ["Biliyorum hocam, formum düşük. Bu maç toparlıyorum, söz."],
    },
  ],

  "demand|bad": [
    {
      lines: [
        "Bana bu kadar yüklenmeniz adil değil hocam.",
        "Her maç ben mi suçluyum hocam?",
        "Kendimi baskı altında hissediyorum. Bu bana iyi gelmiyor.",
        "Bunu konuşmak yerine bana çıkıştınız hocam.",
        "Moralim bozuldu hocam, açık konuşayım.",
        "Takımdan ayrılmayı düşünmeye başladım hocam.",
      ],
    },
    {
      tags: ["genc"],
      lines: ["Daha yeni geldim hocam, bu kadar baskı ağır geliyor."],
    },
    {
      tags: ["mutsuz"],
      lines: ["Zaten kötüyüm hocam, bir de siz yüklenmeyin."],
    },
    {
      tags: ["satista"],
      lines: ["Nasılsa satacaksınız hocam, neden bu kadar baskı?"],
    },
    {
      tags: ["yildiz"],
      lines: ["Ben bu takıma çok şey verdim hocam. Baskıyı hak etmiyorum."],
    },
  ],

  "warn|neutral": [
    {
      lines: [
        "Eleştirinizi anlıyorum hocam, saha içinde cevap vereceğim.",
        "Haklısınız hocam, daha sert oynayacağım.",
        "Bunu hafta sonu göstereceğim hocam.",
        "Kabul ediyorum hocam, formum yeterli değil.",
        "Sert konuştunuz ama haksız değilsiniz hocam.",
        "Bu uyarıyı ciddiye alıyorum hocam.",
        "Haklısınız hocam, aynaya bakma zamanı.",
      ],
    },
    {
      tags: ["genc"],
      lines: ["Hocam haklısınız, genç oyuncuya sertlik iyi gelir."],
    },
    {
      tags: ["tec"],
      lines: ["Bu yaştan sonra uyarı almak gururumu okşamıyor hocam, ama çalışacağım."],
    },
    {
      tags: ["savas"],
      lines: ["Sertlik benim işim hocam, bu maç göreceksiniz."],
    },
    {
      tags: ["formsuz"],
      lines: ["Formsuz olduğumu biliyorum hocam. Bu maç toparlayacağım."],
    },
    {
      tags: ["cezali"],
      lines: ["Cezalıyım hocam, şu an elimden bir şey gelmiyor."],
    },
    {
      tags: ["yabanci"],
      lines: ["Hocam ben anladı. Ben çok kötü oynadı. Bu hafta düzelt."],
    },
  ],

  "warn|bad": [
    {
      lines: [
        "Bana böyle konuşmanız güvenimi sarstı hocam.",
        "Bu konuşma beni gerçekten kırdı hocam.",
        "Takımdan ayrılmayı ciddi ciddi düşünüyorum.",
        "Herkesin önünde beni ezdiniz hocam.",
        "Bugünden sonra mesafeli olacağım hocam.",
        "Bu takımda değer görmediğimi düşünüyorum hocam.",
      ],
    },
    {
      tags: ["mutsuz"],
      lines: ["Zaten dibi gördüm hocam, daha kötüsü olamaz."],
    },
    {
      tags: ["yildiz"],
      lines: ["Ben bu kulübe çok şey verdim hocam. Bunu hak etmedim."],
    },
    {
      tags: ["satista"],
      lines: ["Zaten beni satacaksınız hocam, boşuna konuşmayın."],
    },
    {
      tags: ["genc"],
      lines: ["Daha genç bir oyuncuyum hocam, bu sözler ağır geldi."],
    },
    {
      tags: ["yabanci"],
      lines: ["Hocam ben anlamadı neden böyle konuş. Ben üzgün."],
    },
  ],
};

const TAILS: Record<TalkOutcome, string[]> = {
  good: [
    "Antrenmana çıkıyorum hocam.",
    "Bu hafta ekstra çalışacağım.",
    "Takım arkadaşlarıma da söyleyeceğim.",
    "Sözlerinizi unutmayacağım hocam.",
  ],
  neutral: ["Tamam hocam, anlaştık.", "Hafta sonu göreceksiniz.", "Önce bir duş alayım hocam."],
  bad: ["Şimdi beni yalnız bırakın hocam.", "Bunu bir düşüneceğim.", "Menajerimle konuşacağım."],
};

/** What the coach says. Short sentences, varied. */
const COACH_LINES: Record<TalkKindName, string[]> = {
  praise: [
    "Formunu görüyorum, bu takım için çok değerlisin.",
    "Son haftalarda takımı sırtladın. Aynen devam.",
    "Seninle gurur duyuyorum, böyle oyuncular kolay gelmiyor.",
    "Hazırlanışın, çalışman hepsi örnek. Teşekkürler.",
  ],
  encourage: [
    "Rahat ol. Hata yaparsan sorumluluk bende.",
    "Sana güveniyorum. Kafanı boşalt ve oyununu oyna.",
    "Kimse senden mucize beklemiyor. Sadece elinden geleni yap.",
    "Bu takımda yerin var. Bunu unutma.",
  ],
  demand: [
    "Senden daha fazlasını bekliyorum. Bu takım sana bağlı.",
    "Potansiyelinin altında oynuyorsun. Bana daha fazlasını göster.",
    "Bu hafta sorumluluk sende. Beni yanıltma.",
    "Kendini zorla. Tavana çıkma vakti geldi.",
  ],
  warn: [
    "Son maçlarda beklediğim seviyede değilsin. Toparlan.",
    "Forman garanti değil. Böyle giderse kulübede oturursun.",
    "Bunu son kez söylüyorum: daha fazlası lazım.",
    "Sana güvendim, çok pahalıya patladı. Kendine gel.",
  ],
};

function chooseReply(key: string, tags: string[]): string {
  const buckets = BUCKETS[key] ?? BUCKETS["encourage|good"];
  const matching = buckets.filter((b) => !b.tags || b.tags.some((t) => tags.includes(t)));
  const pool = (matching.length > 0 ? matching : buckets.filter((b) => !b.tags)).flatMap((b) => b.lines);
  return pick(pool.length > 0 ? pool : buckets[0].lines);
}

/** The player's own words after one talk. */
export function playerReply(career: Career, p: GPlayer, kind: TalkKindName, outcome: TalkOutcome): string {
  const tags = playerTags(career, p);
  const key = `${kind}|${outcome}`;
  const line = chooseReply(key, tags);
  const addTail = Math.random() < 0.4;
  return addTail ? `${line} ${pick(TAILS[outcome])}` : line;
}

/** The coach's own words for this talk. */
export function coachLine(kind: TalkKindName): string {
  return pick(COACH_LINES[kind] ?? COACH_LINES.encourage);
}

const TEAM_LINES: Record<"motivate" | "calm" | "demand", Bucket[]> = {
  motivate: [
    {
      lines: [
        "Hocam bugün sizin için koşacağız!",
        "Bu konuşma soyunma odasını ateşledi hocam.",
        "Hepimiz hazırız hocam, sahada görürsünüz.",
        "Bu formayı ıslatmadan çıkmayacağız hocam.",
      ],
    },
    { tags: ["genc"], lines: ["Gençler olarak bugün kanımızı dökeceğiz hocam."] },
    { tags: ["yabanci"], lines: ["Hocam ben bugün kalp koymak. Kazanmak!"] },
  ],
  calm: [
    {
      lines: [
        "Sakin kafayla çıkacağız hocam, merak etmeyin.",
        "Doğru hocam, acele etmeyelim. Oyun bize gelecek.",
        "Kafamız rahat hocam, plan belli.",
        "Yangın yok hocam, sakin oynayacağız.",
      ],
    },
    { tags: ["tec"], lines: ["Gençleri ben sakinleştiririm hocam, onlar da bizimle."] },
  ],
  demand: [
    {
      lines: [
        "Baskıyı kaldırabiliriz hocam, yeter ki inanın.",
        "Bugün herkes hesap verecek hocam.",
        "Bize güvenin hocam, bu maç bizim.",
        "Sert konuşmanız iyi oldu hocam, artık tavır koyacağız.",
      ],
    },
    { tags: ["savas"], lines: ["Rakip bugün bizden sertlik görecek hocam."] },
    { tags: ["mutsuz"], lines: ["Herkes konuşuyor hocam, biz de sahada cevap verelim."] },
  ],
};

/** One player speaks for the team after a team talk. */
export function teamTalkReply(career: Career, kind: "motivate" | "calm" | "demand") {
  const lineup = career.tactics[career.clubId]?.lineup ?? [];
  const squad = (career.squads[career.clubId] ?? []).map((id) => career.players[id]).filter(Boolean);
  const pool = squad.filter((p) => lineup.includes(p.id));
  const p = pick(pool.length > 0 ? pool : squad);
  if (!p) return null;
  const tags = playerTags(career, p);
  const buckets = TEAM_LINES[kind] ?? TEAM_LINES.calm;
  const matching = buckets.filter((b) => !b.tags || b.tags.some((t) => tags.includes(t)));
  const lines = (matching.length > 0 ? matching : buckets.filter((b) => !b.tags)).flatMap((b) => b.lines);
  return { playerId: p.id, name: p.name, quote: pick(lines.length > 0 ? lines : buckets[0].lines) };
}
