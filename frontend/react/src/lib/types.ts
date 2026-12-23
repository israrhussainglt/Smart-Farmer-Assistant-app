export type Lang = "ur" | "en";
export type Theme = "light" | "dark";
export const ALL_DOCS = "__all__";

export interface ContextItem {
  text: string;
  metadata: { source?: string; page?: number };
}

export interface Message {
  id: string;
  role: "user" | "bot";
  text: string;
  lang: Lang;
  via?: "text" | "voice";
  error?: boolean;
  /** For bot messages: the question it answers (used by "Try again"). */
  question?: string;
  context?: ContextItem[];
  /** Document the answer was limited to, or ALL_DOCS. */
  source?: string;
}

export interface Chat {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
}

export interface DocInfo {
  source: string;
  chunks: number;
}

export interface Health {
  status: string;
  documents: number;
  model: string;
  upload_requires_key: boolean;
}

export interface Weather {
  city: string;
  description: string;
  icon: string;
  temp: number | null;
  feels_like: number | null;
  humidity: number | null;
  wind: number | null;
}

export type AlertCode = "rain" | "heat" | "frost" | "wind";

export interface ForecastDay {
  date: string;
  min: number;
  max: number;
  rain_mm: number;
  pop: number;
  wind_max: number;
  humidity: number | null;
  icon: string;
  description: string;
  alerts: AlertCode[];
}

export interface Forecast {
  city: string;
  days: ForecastDay[];
}

export interface QueryResult {
  answer: string;
  translated_answer: string;
  context: ContextItem[];
}
