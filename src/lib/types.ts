export type Tour = "atp" | "wta";
export type Tier = "GS" | "FINALS" | "1000" | "500" | "250";
export type Status = "live" | "upcoming" | "completed";

export interface PlayerRef {
  id: string;
  name: string;
  country: string;
  flag: string;
  rank: number | null;
}

export interface Tournament {
  espnId: number;
  eventId: string;
  name: string;
  tier: Tier;
  surface: "Hard" | "Clay" | "Grass";
  indoor: boolean;
  city: string;
  country: string;
  lat: number;
  lon: number;
  found: boolean;
  espnName?: string;
  start?: string;
  end?: string;
  mainDrawStart?: string;
  lastMatch?: string | null;
  drawSize?: number | null;
  state?: "pre" | "in" | "post";
  champion?: PlayerRef | null;
  runnerUp?: PlayerRef | null;
  finalScore?: string | null;
  finalNote?: string | null;
}

export interface Season {
  year: number;
  generatedAt: string;
  tours: Record<Tour, Tournament[]>;
}

export interface MatchSide {
  id: string;
  name: string;
  shortName: string;
  flag: string;
  country: string;
  /** tournament seed or entry status, e.g. "1", "WC", "Q" */
  seed: string | null;
  rank: number | null;
  winner: boolean;
  sets: { games: number; tiebreak?: number; won?: boolean }[];
  /** set when the slot is empty in the draw */
  placeholder?: "TBD" | "Bye";
}

export interface Match {
  id: string;
  round: string;
  date: string;
  state: "pre" | "in" | "post";
  detail: string;
  court?: string;
  note?: string;
  sides: [MatchSide, MatchSide];
}

export interface Draw {
  eventId: string;
  name: string;
  rounds: { name: string; matches: (Match | null)[] }[];
  groupStage: Match[];
  fetchedAt: number;
}

export interface Athlete {
  id: string;
  name: string;
  age?: number;
  dob?: string;
  birthPlace?: string;
  height?: string;
  weight?: string;
  hand?: string;
  turnedPro?: number;
  headshot: string;
  espnUrl?: string;
}

export interface RankingRow {
  rank: number;
  points: number;
  athleteId: string;
  name?: string;
}
