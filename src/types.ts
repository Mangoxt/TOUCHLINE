export interface WorldPlayer {
  id: string;
  name: string;
  clubId: string;
  pos: string;
  line: Line;
  alt: string[];
  nat: string;
  age: number;
  foot: "L" | "R";
  ovr: number;
  pa: number;
  value: number;
  wage: number;
  a: number[];
  traits: string[];
}

export interface WorldClub {
  id: string;
  name: string;
  leagueId: string;
  reputation: number;
  stadium: string;
  colors: [string, string];
}

export interface WorldLeague {
  id: string;
  name: string;
  country: string;
  tier: number;
  reputation: number;
  clubIds: string[];
}

export interface World {
  generatedAt: string;
  leagues: WorldLeague[];
  clubs: WorldClub[];
  players: WorldPlayer[];
}

export type Line = "GK" | "DEF" | "MID" | "ATT";

export type TrainingFocus = "balanced" | "attack" | "defence" | "fitness" | "technical";

export interface PlayerStats {
  apps: number;
  goals: number;
  assists: number;
  ratingSum: number;
}

export interface GPlayer {
  id: string;
  clubId: string | null;
  name: string;
  pos: string;
  line: Line;
  alt: string[];
  nat: string;
  age: number;
  foot: "L" | "R";
  ca: number;
  pa: number;
  a: number[];
  value: number;
  wage: number;
  contract: number;
  fitness: number;
  morale: number;
  form: number;
  injury: number;
  ban: number;
  stats: PlayerStats;
  traits: string[];
  listed: boolean;
}

export interface GClub {
  id: string;
  name: string;
  leagueId: string;
  reputation: number;
  stadium: string;
  colors: [string, string];
}

export interface TableRow {
  clubId: string;
  pl: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
  form: ("W" | "D" | "L")[];
}

export interface Fixture {
  id: string;
  leagueId: string;
  round: number;
  date: string;
  home: string;
  away: string;
  played: boolean;
  hg: number;
  ag: number;
}

export interface Tactics {
  formation: string;
  mentality: number;
  pressing: number;
  tempo: number;
  width: number;
  line: number;
  lineup: string[];
  bench: string[];
}

export interface Message {
  id: string;
  date: string;
  from: string;
  subject: string;
  body: string;
  read: boolean;
  tone: "info" | "good" | "bad" | "board";
}

export interface Offer {
  id: string;
  playerId: string;
  fromClubId: string;
  toClubId: string;
  fee: number;
  wage: number;
  years: number;
  date: string;
  status: "pending" | "accepted" | "rejected" | "counter";
  counterFee?: number;
  incoming: boolean;
}

export interface Finance {
  balance: number;
  transferBudget: number;
  wageBudget: number;
}

export interface TalkLog {
  date: string;
  playerId: string;
  kind: string;
  message: string;
  delta: number;
}

export interface PressAnswer {
  label: string;
  text: string;
  morale: number;
  board: number;
  fans: number;
}

export interface PressQuestion {
  id: string;
  topic: string;
  question: string;
  answers: PressAnswer[];
}

export interface PressState {
  pending: PressQuestion[];
  history: { date: string; question: string; answer: string }[];
}

export interface NewsItem {
  id: string;
  date: string;
  kind: "mac" | "transfer" | "lig" | "kulup";
  title: string;
  body: string;
}

export interface Career {
  version: number;
  manager: string;
  clubId: string;
  leagueId: string;
  season: number;
  date: string;
  players: Record<string, GPlayer>;
  squads: Record<string, string[]>;
  clubs: Record<string, GClub>;
  leagues: Record<string, WorldLeague>;
  fixtures: Fixture[];
  tables: Record<string, Record<string, TableRow>>;
  inbox: Message[];
  offers: Offer[];
  shortlist: string[];
  training: { focus: TrainingFocus; intensity: 0 | 1 | 2 };
  fans?: number;
  press?: PressState;
  talks?: TalkLog[];
  finances: Record<string, Finance>;
  tactics: Record<string, Tactics>;
  windowOpen: boolean;
  lastMatchId: string | null;
  boardTarget: string;
  boardConfidence: number;
  seasonOver: boolean;
  retired?: boolean;
  /** World news: other matches, transfers and league stories. */
  news?: NewsItem[];
  /** Incidents that wait for the manager's choice. */
  incidents?: PendingIncident[];
  /** The choices already made, newest last. */
  incidentLog?: { date: string; title: string; choice: string }[];
}

export interface PendingIncident {
  id: string;
  /** "match" plays inside the match screen, "club" in the club screens. */
  where: "match" | "club";
  defId: string;
  date: string;
  /** Player the story is about. */
  target?: string;
  /** The other club in the story. */
  rival?: string;
  /** Minute, for a match incident. */
  min?: number;
}

export type MatchShout = "push" | "calm" | "hold" | "press";

export interface MatchDecision {
  atSec: number;
  atHalfTime?: boolean;
  side?: 0 | 1;
  outId?: string | null;
  inId?: string | null;
  shout?: MatchShout | null;
  mentality?: number;
  pressing?: number;
  tempo?: number;
}

export interface MatchShot {
  min: number;
  sec: number;
  side: 0 | 1;
  x: number;
  y: number;
  xg: number;
  outcome: "goal" | "save" | "woodwork" | "miss" | "blocked";
  playerId?: string;
  playerName: string;
}

export interface MatchSub {
  min: number;
  sec: number;
  side: 0 | 1;
  slot: number;
  outId: string;
  inId: string;
}

export interface MatchEvent {
  min: number;
  sec?: number;
  added?: number;
  type:
    | "kickoff"
    | "half"
    | "full"
    | "goal"
    | "shot"
    | "miss"
    | "save"
    | "card"
    | "sub"
    | "injury"
    | "info"
    | "corner"
    | "offside"
    | "woodwork"
    | "penalty";
  side: 0 | 1;
  playerId?: string;
  assistId?: string;
  secondaryPlayerId?: string;
  red?: boolean;
  xg?: number;
  slot?: number;
  injuryWeeks?: number;
  outcome?: string;
  text: string;
  score: [number, number];
}

export interface TeamMatchStats {
  possession: number;
  shots: number;
  onTarget: number;
  chances: number;
  xg: number;
  corners: number;
  fouls: number;
  cards: number;
  offsides?: number;
}

/** Packed positions of a match, for the pitch view.
 * Each frame holds 22 players (home first), then ball x/y/speed (47 floats)
 * and optional ball owner slot -1..21 (48 floats when stride === 48). */
export interface PitchReplay {
  /** Match second of the first frame: 0 or 2700. */
  start: number;
  /** Seconds of match time between two frames. */
  step: number;
  frames: number;
  stride?: number;
  halfSec?: number;
  fullSec?: number;
  data: Float32Array;
}

export interface MatchResult {
  fixtureId: string;
  home: string;
  away: string;
  hg: number;
  ag: number;
  events: MatchEvent[];
  stats: [TeamMatchStats, TeamMatchStats];
  scorers: { playerId: string; assistId?: string; side: 0 | 1; min: number; sec?: number; penalty?: boolean }[];
  /** Live match ratings, 5.0 to 9.9, one for each participating player. */
  ratings: { home: Record<string, number>; away: Record<string, number> };
  /** Man of the match player id. */
  motm: string | null;
  /** Flavour: gate size and added time, both fixed for this fixture. */
  attendance: number;
  addedTime: number;
  halfAddedTime?: number;
  halfEndSec?: number;
  fullEndSec?: number;
  /** Problems on and around the pitch, one decision each. */
  incidents?: PendingIncident[];
  /** Build-up paths, in metres, used by the pitch view. */
  plays?: { min: number; side: 0 | 1; points: { x: number; y: number }[]; end: { x: number; y: number } }[];
  /** Real player and ball positions from the simulation engine. */
  replay?: PitchReplay;
  shots?: MatchShot[];
  possessionByMin?: number[];
  lineups?: { home: string[]; away: string[]; homeBench: string[]; awayBench: string[] };
  subs?: MatchSub[];
  decisions?: MatchDecision[];
  seed?: number;
  finalStamina?: Record<string, number>;
}
