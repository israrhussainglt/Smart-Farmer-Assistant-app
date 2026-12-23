import type { DocInfo, Forecast, Health, Lang, QueryResult, Weather } from "./types";

/** Messages shown when the network itself fails; set from the current language. */
let networkText = { noServer: "Couldn't reach the server.", offline: "No internet connection." };
export function setNetworkText(text: typeof networkText) {
  networkText = text;
}

interface Options {
  method?: "GET" | "POST";
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
  timeout?: number;
}

async function send(path: string, { method = "GET", json, body, headers = {}, timeout = 90_000 }: Options): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(path, {
      method,
      signal: ctrl.signal,
      headers: json !== undefined ? { "Content-Type": "application/json", ...headers } : headers,
      body: json !== undefined ? JSON.stringify(json) : body,
    });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const data = await res.json();
        if (data?.error) message = data.error;
      } catch {
        /* not JSON */
      }
      throw new Error(message);
    }
    return res;
  } catch (err) {
    if (err instanceof DOMException || err instanceof TypeError) {
      throw new Error(navigator.onLine ? networkText.noServer : networkText.offline);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function getJson<T>(path: string, options: Options = {}): Promise<T> {
  const data = await (await send(path, options)).json();
  if (data && typeof data === "object" && "error" in data) throw new Error(String(data.error));
  return data as T;
}

export const api = {
  health: () => getJson<Health>("/health", { timeout: 15_000 }),

  documents: async () => (await getJson<{ documents: DocInfo[] }>("/documents", { timeout: 20_000 })).documents ?? [],

  deleteDocument: (source: string, key?: string) =>
    getJson<{ message: string }>("/documents/delete", {
      method: "POST",
      json: { source },
      headers: key ? { "X-API-Key": key } : {},
    }),

  ingest: (content: string, meta: Record<string, string>, key?: string) =>
    getJson<{ message: string }>("/ingest", {
      method: "POST",
      json: { documents: [content], metadata: [meta] },
      headers: key ? { "X-API-Key": key } : {},
      timeout: 600_000,
    }),

  query: (query: string, lang: Lang, location: string, source: string | null) =>
    getJson<QueryResult>("/query", { method: "POST", json: { query, target_lang: lang, location, source } }),

  transcribe: async (audio: Blob, filename: string, lang: Lang) => {
    const form = new FormData();
    form.append("audio", audio, filename);
    form.append("language", lang);
    return (await getJson<{ text: string }>("/transcribe", { method: "POST", body: form, timeout: 60_000 })).text;
  },

  speak: async (text: string, lang: Lang) =>
    (await send("/speak", { method: "POST", json: { text, lang }, timeout: 60_000 })).blob(),

  weather: (city: string) => getJson<Weather>(`/weather?city=${encodeURIComponent(city)}`, { timeout: 20_000 }),

  forecast: (city: string) => getJson<Forecast>(`/forecast?city=${encodeURIComponent(city)}`, { timeout: 20_000 }),
};

export function readFileForUpload(file: File): Promise<{ content: string; meta: Record<string, string> }> {
  const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  if (!isPdf) return file.text().then((content) => ({ content, meta: { source: file.name } }));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ content: String(reader.result).split(",")[1] ?? "", meta: { source: file.name, type: "pdf" } });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
