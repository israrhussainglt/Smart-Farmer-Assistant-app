/** Readable document names: decodes "xyz-meta<base64>-.pdf" style names and drops extensions. */
export function prettyDocName(name: string | undefined): string {
  if (!name) return "";
  let out = name;
  const m = name.match(/-meta([A-Za-z0-9+/=]+)-?\.(pdf|txt)$/i);
  if (m) {
    try {
      const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
      out = new TextDecoder().decode(bytes);
    } catch {
      /* keep original */
    }
  }
  return out
    .replace(/\.(pdf|txt)$/i, "")
    .replace(/[+_]+/g, " ")
    .replace(/-compressed$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export const formatNumber = (n: number | null | undefined) => (typeof n === "number" ? n.toLocaleString("en-US") : "–");

export const round = (n: number | null | undefined) => (typeof n === "number" ? Math.round(n) : "–");

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export function weekday(date: string, locale: string): string {
  // date is the city's local "YYYY-MM-DD"; noon avoids time-zone edge cases
  return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(`${date}T12:00:00`));
}

export const iconUrl = (icon: string) => (/^\d{2}[dn]$/.test(icon) ? `https://openweathermap.org/img/wn/${icon}@2x.png` : "");
