// Build a club logo map from the public ESPN team API.
// Writes public/data/logos.json as { clubId: logoUrl }. Runs once; the game
// only reads the file.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const world = JSON.parse(readFileSync(resolve(root, "public/data/world.json"), "utf8"));

const SLUGS = [
  "eng.1", "eng.2", "eng.3", "eng.4",
  "esp.1", "esp.2", "ita.1", "ita.2",
  "ger.1", "ger.2", "ger.3", "fra.1", "fra.2",
  "ned.1", "por.1", "tur.1", "bel.1", "sco.1", "aut.1", "sui.1", "pol.1",
  "den.1", "swe.1", "nor.1", "irl.1", "arg.1", "usa.1", "mex.1",
  "ksa.1", "kor.1", "chn.1", "aus.1", "ind.1",
];

const fold = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`.]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const STOP = new Set([
  "fc", "cf", "sc", "ac", "afc", "as", "ss", "us", "sv", "cd", "ca", "rc", "bk", "if", "ff",
  "fk", "sk", "nk", "hc", "kfc", "club", "de", "futbol", "kulubu", "sportif", "faaliyetler",
  "the", "sporting", "sport", "calcio", "fussball", "football",
]);

const ALIAS = { utd: "united", ath: "athletic", st: "saint", d: "", r: "" };

const tokens = (name) =>
  fold(name)
    .split(" ")
    .map((t) => (t in ALIAS ? ALIAS[t] : t))
    .filter((t) => t && !STOP.has(t));

/** Manual pairs where the two names share too few letters to match. */
const MANUAL = {
  "c-spurs": "tottenham",
  "c-wolves": "wolverhampton",
  "c-nott-m-forest": "nottingham",
  "c-qpr": "queens park rangers",
  "c-west-brom": "west bromwich",
  "c-sheffield-utd": "sheffield united",
  "c-charlton-ath": "charlton",
  "c-celta": "celta vigo",
  "c-d-alaves": "alaves",
  "c-r-racing-club": "racing santander",
  "c-rc-deportivo": "deportivo la coruna",
  "c-basaksehir": "istanbul basaksehir",
  "c-corum-futbol-kulubu": "corum",
  "c-erzurumspor-futbol-kulubu": "erzurumspor",
  "c-amed-sportif-faaliyetler": "amed",
  "c-kas-mpasa": "kasimpasa",
  "c-sj-earthquakes": "san jose",
  "c-whitecaps-fc": "vancouver",
  "c-sounders-fc": "seattle",
  "c-new-england": "new england revolution",
  "c-philadelphia": "philadelphia union",
  "c-orlando-city": "orlando city",
  "c-inter-miami-cf": "inter miami",
  "c-fc-barcelona": "barcelona",
  "c-athletic-club": "athletic bilbao",
  "c-real-betis": "real betis",
  "c-real-sociedad": "real sociedad",
  "c-real-madrid": "real madrid",
  "c-atletico-de-madrid": "atletico madrid",
  "c-man-utd": "manchester united",
  "c-manchester-city": "manchester city",
  "c-newcastle-utd": "newcastle united",
  "c-norwich": "norwich city",
  "c-preston": "preston north end",
  "c-ipswich": "ipswich town",
  "c-bolton": "bolton wanderers",
  "c-brighton": "brighton",
  "c-brighton": "brighton hove albion",
  "c-mk-dons": "milton keynes dons",
  "c-rc-deportivo": "deportivo la coruna",
  "c-r-sporting": "sporting gijon",
  "c-lombardia-fc": "inter milan",
  "c-milano-fc": "ac milan",
  "c-bergamo-calcio": "atalanta",
  "c-latium": "lazio",
  "c-1-fsv-mainz-05": "mainz",
  "c-m-gladbach": "monchengladbach",
  "c-hamburger-sv": "hamburg",
  "c-heidenheim": "heidenheim",
  "c-braunschweig": "eintracht braunschweig",
  "c-furth": "greuther furth",
  "c-dusseldorf": "fortuna dusseldorf",
  "c-msv-duisburg": "duisburg",
  "c-fc-hansa-rostock": "hansa rostock",
  "c-wehen-wiesbaden": "wehen",
  "c-rot-weiss-essen": "essen",
  "c-preu-en-munster": "preussen munster",
  "c-aleman-aachen": "aachen",
  "c-saarbrucken": "saarbrucken",
  "c-sv-waldhof": "waldhof mannheim",
  "c-viktoria-koln": "viktoria koln",
  "c-jahn-regensburg": "regensburg",
  "c-sc-verl": "verl",
  "c-fc-wurzburger-kickers": "wurzburger",
  "c-sg-sonnenhof-gro-aspach": "sonnenhof",
  "c-sv-meppen": "meppen",
  "c-ol": "lyon",
  "c-om": "marseille",
  "c-stade-brestois-29": "brest",
  "c-grenoble-foot-38": "grenoble",
  "c-en-avant-guingamp": "guingamp",
  "c-dijon-football-cote-d-or": "dijon",
  "c-maritimo-da-madeira": "maritimo",
  "c-erzurumspor-futbol-kulubu": "erzurumspor",
  "c-stvv": "sint truiden",
  "c-hearts": "heart of midlothian",
  "c-fc-vaduz": "vaduz",
};

const teams = [];
for (const slug of SLUGS) {
  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/teams`);
    if (!res.ok) {
      console.log(`skip ${slug}: ${res.status}`);
      continue;
    }
    const data = await res.json();
    const list = data?.sports?.[0]?.leagues?.[0]?.teams ?? [];
    for (const t of list) {
      const team = t.team ?? t;
      const logo = team.logos?.[0]?.href;
      if (!team.displayName || !logo) continue;
      teams.push({ name: team.displayName, short: team.shortDisplayName ?? team.name, logo, slug });
    }
    console.log(`${slug}: ${list.length} teams`);
  } catch (err) {
    console.log(`fail ${slug}: ${err.message}`);
  }
}

console.log(`total teams: ${teams.length}`);

const score = (clubTokens, teamTokens) => {
  if (clubTokens.length === 0) return 0;
  if (teamTokens.join(" ") === clubTokens.join(" ")) return 1;
  const inter = clubTokens.filter((t) => teamTokens.includes(t)).length;
  if (inter === 0) return 0;
  return inter / Math.max(clubTokens.length, teamTokens.length);
};

const map = {};
const missed = [];
for (const club of world.clubs) {
  const manual = MANUAL[club.id];
  let best = null;
  let bestScore = 0;
  const clubTokens = tokens(manual ?? club.name);
  for (const team of teams) {
    const s = score(clubTokens, tokens(team.name));
    if (s > bestScore) {
      bestScore = s;
      best = team;
    }
  }
  if (best && bestScore >= 0.4) {
    map[club.id] = best.logo.replace(/\/soccer\/\d+\//, "/soccer/500/");
  } else {
    missed.push(`${club.id} (${club.name})${best ? ` ?= ${best.name}` : ""}`);
  }
}

writeFileSync(resolve(root, "public/data/logos.json"), JSON.stringify(map, null, 0));
console.log(`matched ${Object.keys(map).length}/${world.clubs.length}`);
console.log("missed sample:\n" + missed.slice(0, 40).join("\n"));
