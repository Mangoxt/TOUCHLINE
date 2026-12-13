/** Stories for the incident system. Text uses {player}, {rival} and {club}. */
export type IncidentWhere = "match" | "club";

export interface IncidentOption {
  id: string;
  label: string;
  hint: string;
  outcome: string;
  morale?: number;
  teamMorale?: number;
  fitness?: number;
  injury?: number;
  board?: number;
  fans?: number;
  /** Extra line for the news feed. */
  news?: string;
}

export interface IncidentDef {
  id: string;
  where: IncidentWhere;
  kind: "crowd" | "fight" | "referee" | "rival" | "pitch" | "locker";
  title: string;
  text: string;
  options: IncidentOption[];
}

const o = (
  id: string,
  label: string,
  hint: string,
  outcome: string,
  extra: Partial<IncidentOption> = {},
): IncidentOption => ({ id, label, hint, outcome, ...extra });

export const INCIDENTS: IncidentDef[] = [
  {
    id: "crowd-bottle",
    where: "match",
    kind: "crowd",
    title: "Tribünden şişe uçtu",
    text: "Kötü futbol sabrı taşırdı. Bir taraftar sahaya plastik şişe attı, {player} az kalsın isabet alıyordu. Tribün kaynıyor.",
    options: [
      o("calm", "Tribünü sakinleştir", "Kaptanı tribüne gönder", "Kaptan tribüne gitti, alkış aldı.", { fans: 8, teamMorale: 3 }),
      o("ignore", "Görmezden gel", "Maça odaklan", "Tribün tepkisi büyüdü.", { fans: -6, morale: -6 }),
      o("blame", "Taraftarı haklı bul", "Oyuncuları suçla", "Soyunma odası buz kesti.", { morale: -10, fans: 10, board: -2 }),
    ],
  },
  {
    id: "pitch-scuffle",
    where: "match",
    kind: "fight",
    title: "Sahada kavga çıktı",
    text: "{player} ile rakip stoper omuz omuza girdi, ikisi de yere düştü. Yedek kulübeleri ayağa kalktı.",
    options: [
      o("calm", "Oyuncunu geri çek", "Kavga büyümesin", "{player} geri çekildi, hakem sarı kartla kapattı.", { morale: -2, teamMorale: 2 }),
      o("back", "Oyuncunun arkasında dur", "Takım kenetlenir", "Takım kenetlendi, iki tarafa da kart çıktı.", { morale: 6, teamMorale: 5, board: -1 }),
      o("shout", "Rakip kulübeye bağır", "Tribün sever, ceza riski var", "Kulübeler birbirine girdi, tribün ayakta.", { morale: 3, fans: 6, board: -4 }),
    ],
  },
  {
    id: "referee-call",
    where: "match",
    kind: "referee",
    title: "Hakem kararı tartışmalı",
    text: "Pozisyonda faul yoktu ama hakem penaltı noktasını gösterdi. {player} hakemin etrafını sardı.",
    options: [
      o("calm", "Oyuncuları uzaklaştır", "Kart görmesinler", "Oyuncular dağıldı, penaltı sessizce kullanıldı.", { teamMorale: 2 }),
      o("protest", "Kenardan itiraz et", "Baskı kurar, kart riski", "Dördüncü hakem seni uyardı, tribün arkanda.", { fans: 5, board: -1, morale: 2 }),
      o("accept", "Kararı kabul et", "Profesyonel duruş", "Rakip de saygı duydu, yönetim memnun.", { board: 3, morale: -3 }),
    ],
  },
  {
    id: "rival-taunt",
    where: "match",
    kind: "rival",
    title: "Rakip taraftar tribünü kışkırttı",
    text: "{rival} taraftarı senin kulübene küfür etti. Senin yedek oyuncular ayağa kalktı.",
    options: [
      o("ignore", "Kulübeyi oturt", "Oyun bozulmasın", "Kulübe oturdu, maç devam etti.", { teamMorale: 2 }),
      o("answer", "Tribüne el selamı ver", "Tribün coşar", "Tribün coştu, hakem seni kenara çağırdı.", { fans: 9, board: -2 }),
      o("report", "Gözlemciye şikâyet et", "Resmi yol", "Rapor tutuldu, rakip kulüp ceza alabilir.", { board: 2, fans: -2 }),
    ],
  },
  {
    id: "pitch-poor",
    where: "match",
    kind: "pitch",
    title: "Zemin oyunu bozdu",
    text: "Saha çamura döndü. {player} kayıp düştü, top kalecinin önünde sekince tribün nefesini tuttu.",
    options: [
      o("long", "Uzun topa geç", "Zemine uygun", "Takım uzun topla oynadı, maç kontrol altında.", { teamMorale: 1 }),
      o("short", "Yerde kalmaya devam et", "Riskli ama şık", "Paslar tutmadı, tribün homurdandı.", { morale: -4, fans: -3 }),
      o("complain", "Sahayı suçla", "Mazeret hazır", "Basın zemin tartışmasını manşete taşıdı.", { board: -1, fans: 2 }),
    ],
  },
  {
    id: "locker-fight",
    where: "club",
    kind: "locker",
    title: "Soyunma odasında kavga",
    text: "{player} ile bir takım arkadaşı antrenmandan sonra birbirine girdi. İkisi de morarmış, kimse konuşmuyor.",
    options: [
      o("fine", "İkisine de para cezası", "Kural nettir", "Ceza kesildi, ikisi de özür diledi.", { morale: -4, teamMorale: 5, board: 2 }),
      o("private", "İkisini odana çağır", "Konuşarak çöz", "Uzun bir konuşma oldu, el sıkıştılar.", { morale: 4, teamMorale: 4 }),
      o("side", "{player} tarafını tut", "Riskli", "Diğer oyuncu kendini dışlanmış hissetti.", { morale: -8, teamMorale: -6 }),
    ],
  },
  {
    id: "locker-late",
    where: "club",
    kind: "locker",
    title: "Antrenmana geç kaldı",
    text: "{player} antrenmana kırk dakika geç geldi. Bahane yok, sadece omuz silkti.",
    options: [
      o("drop", "Bir maç kadro dışı bırak", "Sert ama net", "{player} yedek kulübesinde oturdu, takım ders aldı.", { morale: -6, teamMorale: 6, board: 3 }),
      o("warn", "Sadece uyar", "Yumuşak yol", "Uyarı kâğıda geçti.", { teamMorale: -1 }),
      o("fine", "Para cezası kes", "Orta yol", "Cezayı ödedi, iş bitti.", { morale: -2, teamMorale: 3 }),
    ],
  },
  {
    id: "locker-clique",
    where: "club",
    kind: "locker",
    title: "Kulüp içi grup kuruldu",
    text: "Yabancı oyuncular ayrı bir yemek masası kurdu. Diğerleri bunu soğukluk olarak gördü.",
    options: [
      o("dinner", "Takım yemeği ver", "Kasa öder", "Hep birlikte yemek yendi, buzlar eridi.", { teamMorale: 8, morale: 5, board: -1 }),
      o("ignore", "Karışma", "Zamanla düzelir", "Gruplar belirginleşti.", { teamMorale: -6 }),
      o("split", "Grupları kadroda ayır", "Sert yöntem", "Kadro karıştı, kimse mutlu değil.", { morale: -5, teamMorale: -3 }),
    ],
  },
  {
    id: "rival-press",
    where: "club",
    kind: "rival",
    title: "Rakip hocadan gönderme",
    text: "{rival} hocası basına \"bu takım büyük konuşmayı sever\" dedi. Muhabirler senden cevap bekliyor.",
    options: [
      o("answer", "Aynı sertlikte cevap ver", "Tribün sever", "Cevabın manşet oldu, iki kulüp arası gerildi.", { fans: 10, board: -2, teamMorale: 4 }),
      o("respect", "Saygılı cevap ver", "Profesyonel", "Basın sıkıcı buldu, yönetim memnun.", { board: 3, fans: -3 }),
      o("silent", "Cevap verme", "Konuşmayla uğraşma", "Haber iki gün sonra unutuldu.", { teamMorale: 1 }),
    ],
  },
  {
    id: "rival-bid",
    where: "club",
    kind: "rival",
    title: "Rakip kulüp oyuncuna göz koydu",
    text: "{rival} menajeri {player} için telefon etti. Oyuncu duydu, kafası karışık.",
    options: [
      o("block", "Görüşmeyi yasakla", "Oyuncu küsebilir", "Kulüp kapıyı kapattı, oyuncu sessizleşti.", { morale: -5, board: 3 }),
      o("talk", "Oyuncuyla konuş", "Güven ver", "Oyuncu kalmak istediğini söyledi.", { morale: 7 }),
      o("price", "Fiyat sor", "Piyasa yokla", "Rakip teklifin altında kaldı, konu kapandı.", { board: 1, morale: -2 }),
    ],
  },
  {
    id: "fan-protest",
    where: "club",
    kind: "crowd",
    title: "Taraftar antrenmanı bastı",
    text: "Yüz kişilik grup tesise girdi. \"Oynayın ya da gidin\" pankartı açıldı.",
    options: [
      o("meet", "Taraftarla konuş", "Diyaloğu seç", "Taraftar sakinleşti, kaptan söz verdi.", { fans: 8, teamMorale: 2, morale: -2 }),
      o("police", "Güvenliği çağır", "Sert yol", "Grup dağıtıldı, tribünde tepki büyüdü.", { fans: -10, board: 2 }),
      o("promise", "Söz ver", "Riskli söz", "Söz tutulmazsa bedeli olur.", { fans: 4, board: -3 }),
    ],
  },
  {
    id: "board-meeting",
    where: "club",
    kind: "locker",
    title: "Yönetim hesap sordu",
    text: "Başkan seni ofise çağırdı. Sonuçlar beklenenin altında, sabrı azalıyor.",
    options: [
      o("promise", "Hedefi yükselt", "İddialı", "Başkan memnun, baskı arttı.", { board: 3, teamMorale: -2 }),
      o("honest", "Gerçeği söyle", "Dürüst", "Başkan dinledi, süre verdi.", { board: 1, morale: 2 }),
      o("blame", "Kadroyu suçla", "Riskli", "Yönetim transfer sözü verdi, oyuncular duydu.", { board: 4, morale: -8, teamMorale: -5 }),
    ],
  },
  {
    id: "star-attitude",
    where: "club",
    kind: "locker",
    title: "Yıldız oyuncu artistlik yaptı",
    text: "{player} basın toplantısında \"ben olmasam bu takım küme düşer\" dedi.",
    options: [
      o("silence", "Basın önünde sustur", "Sert", "Oyuncu özür diledi, takım rahatladı.", { morale: -6, teamMorale: 7 }),
      o("joke", "Şakaya bağla", "Yumuşak", "Soyunma odası güldü, konu kapandı.", { morale: 5, teamMorale: 2 }),
      o("support", "Arkasında dur", "Onu pohpohla", "{player} havalandı, diğerleri kızdı.", { morale: 8, teamMorale: -7 }),
    ],
  },
  {
    id: "injury-fake",
    where: "club",
    kind: "locker",
    title: "Sakatlık şüphesi",
    text: "{player} idmanda sakatlandığını söyledi ama doktor bir şey bulamadı.",
    options: [
      o("push", "Oynat", "Riskli", "Oynadı, ilk yarıda çekildi.", { injury: 8, fitness: -10, morale: -4 }),
      o("rest", "Dinlendir", "Güvenli", "Dinlendi, bir hafta kaçırdı ama form tuttu.", { fitness: 6, morale: 4 }),
      o("doctor", "Doktor raporunu sun", "Kural", "Rapor masaya kondu, oyuncu kabul etti.", { morale: -3, board: 2 }),
    ],
  },
  {
    id: "pitch-pitch",
    where: "club",
    kind: "pitch",
    title: "Antrenman sahası bozuk",
    text: "Yağmur sahayı göle çevirdi. Fizik hocası idmanı iptal etmek istiyor.",
    options: [
      o("gym", "Salonda çalış", "Güvenli", "Takım salonda güç çalıştı.", { fitness: 4, teamMorale: -1 }),
      o("outdoor", "Yağmurda çalış", "Sert", "Takım ıslandı ama sertleşti.", { fitness: 8, morale: -4 }),
      o("rest", "Günü izin ver", "Rahat", "Takım dinlendi, moral yükseldi.", { fitness: -3, teamMorale: 6 }),
    ],
  },
  {
    id: "crowd-banner",
    where: "club",
    kind: "crowd",
    title: "Tribünde istifa pankartı",
    text: "Kuzey tribünü \"yönetim istifa\" pankartı açtı. Fotoğraflar basına düştü.",
    options: [
      o("ignore", "Karışma", "Sessiz kal", "Pankart bir hafta sonra kaldı.", { fans: -4 }),
      o("talk", "Taraftar temsilcisiyle buluş", "Diyalog", "Görüşme olumlu geçti.", { fans: 6, board: 2 }),
      o("call", "Pankartı yasakla", "Sert", "Tribün boş kaldı, tepki büyüdü.", { fans: -12, board: 1 }),
    ],
  },
];

/** Incidents for the club screens. One story fits every manager. */
export const CLUB_INCIDENTS = INCIDENTS.filter((i) => i.where === "club");
export const MATCH_INCIDENTS = INCIDENTS.filter((i) => i.where === "match");

export function defById(id: string) {
  return INCIDENTS.find((i) => i.id === id);
}