import { useEffect, useState } from "react";
import type { Strings } from "../lib/i18n";
import type { ContextItem, Forecast, Health, Weather } from "../lib/types";
import { formatNumber, iconUrl, prettyDocName, round, weekday } from "../lib/format";
import { AlertIcon } from "./Icons";

interface Props {
  t: Strings;
  city: string;
  onCity: (city: string) => void;
  weather: Weather | null;
  forecast: Forecast | null;
  weatherError: string;
  weatherLoading: boolean;
  docCount: number;
  health: Health | null;
  sources: ContextItem[];
}

export function ContextPanel(p: Props) {
  return (
    <aside className="context" aria-label={p.t.weatherTitle}>
      <WeatherPanel {...p} />
      <section className="panel">
        <h2 className="panel-title">{p.t.kbTitle}</h2>
        <dl className="stats">
          <div>
            <dt>{p.t.statDocs}</dt>
            <dd>{p.docCount ? formatNumber(p.docCount) : "–"}</dd>
          </div>
          <div>
            <dt>{p.t.statParts}</dt>
            <dd>{formatNumber(p.health?.documents)}</dd>
          </div>
          <div>
            <dt>{p.t.statModel}</dt>
            <dd className="stat-model">{p.health?.model ?? "–"}</dd>
          </div>
        </dl>
      </section>
      <SourcesPanel t={p.t} sources={p.sources} />
    </aside>
  );
}

function WeatherPanel({ t, city, onCity, weather, forecast, weatherError, weatherLoading }: Props) {
  const [draft, setDraft] = useState(city);
  const [tab, setTab] = useState<"now" | "days">("now");
  useEffect(() => setDraft(city), [city]);
  const alertDays = forecast?.days.filter((d) => d.alerts.length) ?? [];

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{t.weatherTitle}</h2>
        {weather && (
          <div className="seg" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "now"} onClick={() => setTab("now")}>
              {t.nowTab}
            </button>
            <button type="button" role="tab" aria-selected={tab === "days"} onClick={() => setTab("days")}>
              {t.forecastTab}
              {alertDays.length > 0 && <span className="alert-dot" aria-hidden />}
            </button>
          </div>
        )}
      </div>
      <form
        className="city-form"
        onSubmit={(e) => {
          e.preventDefault();
          onCity(draft.trim());
        }}
      >
        <label className="visually-hidden" htmlFor="city">
          {t.cityLabel}
        </label>
        <input id="city" type="text" maxLength={60} placeholder={t.cityPlaceholder} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button type="submit" className="small-btn">
          {t.show}
        </button>
      </form>

      <div className="weather">
        {weatherLoading ? (
          <p className="wx-msg">{t.weatherLoading}</p>
        ) : weatherError ? (
          <p className="wx-msg err">{weatherError}</p>
        ) : !weather ? (
          <p className="wx-msg">{t.weatherEmpty}</p>
        ) : tab === "now" ? (
          <>
            <div className="wx-main">
              <div className="wx-temp">
                {round(weather.temp)}
                <sup>°C</sup>
              </div>
              {iconUrl(weather.icon) && <img className="wx-icon" alt="" src={iconUrl(weather.icon)} />}
              <div>
                <div className="wx-desc">{weather.description}</div>
                <div className="wx-city">{weather.city}</div>
              </div>
            </div>
            <dl className="wx-grid">
              <div>
                <dt>{t.feels}</dt>
                <dd>{round(weather.feels_like)}°</dd>
              </div>
              <div>
                <dt>{t.humidity}</dt>
                <dd>{round(weather.humidity)}%</dd>
              </div>
              <div>
                <dt>{t.wind}</dt>
                <dd>{typeof weather.wind === "number" ? weather.wind.toFixed(1) : "–"} m/s</dd>
              </div>
            </dl>
            {alertDays.length > 0 && (
              <button type="button" className="alert-banner" onClick={() => setTab("days")}>
                <AlertIcon />
                <span>{t.alerts[alertDays[0].alerts[0]]}</span>
                <span className="alert-when">{weekday(alertDays[0].date, t.locale)}</span>
              </button>
            )}
          </>
        ) : (
          <>
            <ul className="forecast">
              {forecast?.days.map((d) => (
                <li key={d.date} className={d.alerts.length ? "has-alert" : undefined}>
                  <div className="fc-row">
                    <span className="fc-day">{weekday(d.date, t.locale)}</span>
                    {iconUrl(d.icon) ? <img className="fc-icon" alt={d.description} title={d.description} src={iconUrl(d.icon)} /> : <span />}
                    <span className="fc-rain" title={t.rainChance}>
                      {Math.round(d.pop * 100)}%
                    </span>
                    <span className="fc-temp">
                      <b>{round(d.max)}°</b> {round(d.min)}°
                    </span>
                  </div>
                  {d.alerts.map((a) => (
                    <p key={a} className={`fc-alert fc-alert-${a}`}>
                      {t.alerts[a]}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
            {alertDays.length === 0 && <p className="panel-note">{t.noAlerts}</p>}
          </>
        )}
      </div>
      <p className="panel-note">{t.weatherNote}</p>
    </section>
  );
}

function SourcesPanel({ t, sources }: { t: Strings; sources: ContextItem[] }) {
  return (
    <section className="panel panel-grow">
      <h2 className="panel-title">{t.sourcesTitle}</h2>
      {sources.length === 0 ? (
        <p className="panel-note">{t.sourcesEmpty}</p>
      ) : (
        <ul className="source-list">
          {sources.map((c, i) => {
            const src = c.metadata.source ?? "";
            const name = src === "weather_api" ? t.weatherSource : src === "offline_cache" ? t.offlineSource : prettyDocName(src);
            return (
              <li key={i} className="source-item">
                <b>{name}</b>
                <span>{c.text.replace(/\s+/g, " ").slice(0, 220)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
