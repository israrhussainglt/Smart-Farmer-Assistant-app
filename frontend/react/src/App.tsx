import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, readFileForUpload, setNetworkText } from "./lib/api";
import { STRINGS } from "./lib/i18n";
import { newId, prettyDocName } from "./lib/format";
import { ALL_DOCS, type Chat, type DocInfo, type Forecast, type Health, type Lang, type Message, type Theme, type Weather } from "./lib/types";
import { useLocalStorage } from "./hooks/useLocalStorage";
import { useRecorder } from "./hooks/useRecorder";
import { useSpeech } from "./hooks/useSpeech";
import { Sidebar } from "./components/Sidebar";
import { Conversation } from "./components/Conversation";
import { Composer } from "./components/Composer";
import { ContextPanel } from "./components/ContextPanel";

const MAX_CHATS = 30;
const MAX_MESSAGES_PER_CHAT = 40;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const initialTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export default function App() {
  // ---------- Saved settings ----------
  const [lang, setLang] = useLocalStorage<Lang>("lang", "ur");
  const [theme, setTheme] = useLocalStorage<Theme>("theme", initialTheme());
  const [source, setSource] = useLocalStorage<string>("source", ALL_DOCS);
  const [city, setCity] = useLocalStorage<string>("city", "");
  const [chats, setChats] = useLocalStorage<Chat[]>("chats", []);
  const [activeChatId, setActiveChatId] = useLocalStorage<string | null>("activeChat", null);
  const t = STRINGS[lang];

  // ---------- Server data ----------
  const [docs, setDocs] = useState<DocInfo[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [weatherError, setWeatherError] = useState("");
  const [weatherLoading, setWeatherLoading] = useState(false);

  // ---------- UI state ----------
  const [pendingChatId, setPendingChatId] = useState<string | null>(null);
  const [uploadKey, setUploadKey] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ kind: "ok" | "err" | "info"; text: string } | null>(null);
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((text: string, error = false) => {
    setToast({ text, error });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  // ---------- Language and theme on <html> ----------
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
    setNetworkText({ noServer: t.noServer, offline: t.offline });
  }, [lang, t]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // ---------- Loading ----------
  const loadDocs = useCallback(async () => {
    try {
      setDocs(await api.documents());
    } catch {
      /* keep what we have */
    }
  }, []);
  const loadHealth = useCallback(async () => {
    try {
      setHealth(await api.health());
    } catch {
      /* stats stay empty */
    }
  }, []);

  useEffect(() => {
    loadDocs();
    loadHealth();
  }, [loadDocs, loadHealth]);

  // A chosen document that no longer exists falls back to "All documents"
  useEffect(() => {
    if (docs.length && source !== ALL_DOCS && !docs.some((d) => d.source === source)) setSource(ALL_DOCS);
  }, [docs, source, setSource]);

  useEffect(() => {
    if (!city) {
      setWeather(null);
      setForecast(null);
      setWeatherError("");
      return;
    }
    let stale = false;
    setWeatherLoading(true);
    Promise.allSettled([api.weather(city), api.forecast(city)]).then(([w, f]) => {
      if (stale) return;
      setWeather(w.status === "fulfilled" ? w.value : null);
      setForecast(f.status === "fulfilled" ? f.value : null);
      setWeatherError(w.status === "rejected" ? (w.reason as Error).message : "");
      setWeatherLoading(false);
    });
    return () => {
      stale = true;
    };
  }, [city]);

  // ---------- Conversations ----------
  const activeChat = chats.find((c) => c.id === activeChatId) ?? null;
  const messages = activeChat?.messages ?? [];
  const busy = pendingChatId !== null;

  const lastSources = useMemo(() => {
    const last = [...messages].reverse().find((m) => m.role === "bot" && !m.error);
    return last?.context ?? [];
  }, [messages]);

  const updateChat = useCallback(
    (id: string, change: (chat: Chat) => Chat) =>
      setChats((prev) => {
        const next = prev.map((c) => (c.id === id ? change(c) : c));
        return next.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CHATS);
      }),
    [setChats],
  );

  const ask = useCallback(
    async (raw: string, via: "text" | "voice" = "text", retryOf?: Message) => {
      const question = raw.trim();
      if (!question || pendingChatId) return;

      let chatId = activeChatId;
      if (!chatId || !chats.some((c) => c.id === chatId)) {
        chatId = newId();
        const chat: Chat = { id: chatId, title: question.slice(0, 60), updatedAt: Date.now(), messages: [] };
        setChats((prev) => [chat, ...prev].slice(0, MAX_CHATS));
        setActiveChatId(chatId);
      }
      const id = chatId;
      updateChat(id, (c) => ({
        ...c,
        updatedAt: Date.now(),
        messages: retryOf
          ? c.messages.filter((m) => m.id !== retryOf.id)
          : [...c.messages, { id: newId(), role: "user", text: question, lang, via }],
      }));
      setPendingChatId(id);

      let reply: Message;
      try {
        const data = await api.query(question, lang, city, source === ALL_DOCS ? null : source);
        reply = {
          id: newId(),
          role: "bot",
          lang,
          via,
          question,
          source,
          text: lang === "ur" ? data.translated_answer : data.answer,
          context: (data.context ?? []).map((c) => ({ text: (c.text ?? "").slice(0, 400), metadata: c.metadata ?? {} })),
        };
      } catch (err) {
        reply = { id: newId(), role: "bot", lang, via, question, error: true, text: (err as Error).message };
      }
      updateChat(id, (c) => ({ ...c, updatedAt: Date.now(), messages: [...c.messages, reply].slice(-MAX_MESSAGES_PER_CHAT) }));
      setPendingChatId(null);
    },
    [activeChatId, chats, city, lang, pendingChatId, setActiveChatId, setChats, source, updateChat],
  );

  const deleteChat = (id: string) => {
    setChats((prev) => prev.filter((c) => c.id !== id));
    if (id === activeChatId) setActiveChatId(null);
  };

  // ---------- Voice ----------
  const recorder = useRecorder({
    onAudio: async (audio, filename) => {
      try {
        const text = await api.transcribe(audio, filename, lang);
        void ask(text, "voice");
      } catch (err) {
        showToast((err as Error).message, true);
      }
    },
    onError: (reason) =>
      showToast(reason === "unsupported" ? t.micUnsupported : reason === "blocked" ? t.micBlocked : t.tooShort, true),
  });
  const speech = useSpeech(useCallback((msg: string) => showToast(msg, true), [showToast]));

  // ---------- Documents ----------
  const upload = async (file: File) => {
    if (file.size > MAX_UPLOAD_BYTES) return setUploadStatus({ kind: "err", text: t.tooBig });
    if (health?.upload_requires_key && !uploadKey) return setUploadStatus({ kind: "err", text: t.keyNeeded });
    setUploadBusy(true);
    setUploadStatus({ kind: "info", text: t.uploading });
    try {
      const { content, meta } = await readFileForUpload(file);
      const data = await api.ingest(content, meta, health?.upload_requires_key ? uploadKey : undefined);
      const parts = data.message?.match(/\d+/)?.[0] ?? "?";
      setUploadStatus({ kind: "ok", text: t.uploaded(prettyDocName(file.name), parts) });
      await Promise.all([loadDocs(), loadHealth()]);
      setSource(file.name);
    } catch (err) {
      setUploadStatus({ kind: "err", text: (err as Error).message });
    } finally {
      setUploadBusy(false);
    }
  };

  const deleteDoc = async (doc: string) => {
    try {
      await api.deleteDocument(doc, health?.upload_requires_key ? uploadKey : undefined);
      if (source === doc) setSource(ALL_DOCS);
      showToast(t.deleted(prettyDocName(doc)));
      await Promise.all([loadDocs(), loadHealth()]);
    } catch (err) {
      showToast((err as Error).message, true);
    }
  };

  // ---------- Render ----------
  return (
    <>
      <a className="skip" href="#question">
        {t.skip}
      </a>
      <div className="shell">
        <Sidebar
          t={t}
          lang={lang}
          theme={theme}
          chats={chats}
          activeChatId={activeChatId}
          docs={docs}
          source={source}
          uploadNeedsKey={!!health?.upload_requires_key}
          uploadKey={uploadKey}
          uploadBusy={uploadBusy}
          uploadStatus={uploadStatus}
          onLang={setLang}
          onTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
          onNewChat={() => setActiveChatId(null)}
          onSelectChat={setActiveChatId}
          onDeleteChat={deleteChat}
          onSelectSource={setSource}
          onDeleteDoc={deleteDoc}
          onUpload={upload}
          onUploadKey={setUploadKey}
        />

        <main className="workspace">
          <header className="work-head">
            <h1 className="work-title" dir="auto">
              {activeChat?.title ?? t.askTitle}
            </h1>
            <span className="source-chip">
              <span className="swatch" aria-hidden />
              <span>
                {t.answerFrom}: {source === ALL_DOCS ? t.allDocs : prettyDocName(source)}
              </span>
            </span>
          </header>
          <Conversation
            t={t}
            lang={lang}
            messages={messages}
            pending={pendingChatId !== null && pendingChatId === activeChatId}
            playingId={speech.playingId}
            loadingId={speech.loadingId}
            onAsk={(q) => ask(q)}
            onRetry={(m) => ask(m.question ?? "", m.via, m)}
            onListen={(m) => speech.toggle(m.id, m.text, m.lang)}
            onCopy={async (m) => {
              try {
                await navigator.clipboard.writeText(m.text);
                showToast(STRINGS[m.lang].copied);
              } catch {
                /* clipboard blocked */
              }
            }}
          />
          <Composer t={t} busy={busy} recorder={recorder} onAsk={(q) => ask(q)} />
        </main>

        <ContextPanel
          t={t}
          city={city}
          onCity={setCity}
          weather={weather}
          forecast={forecast}
          weatherError={weatherError}
          weatherLoading={weatherLoading}
          docCount={docs.length}
          health={health}
          sources={lastSources}
        />
      </div>
      {toast && (
        <div className={`toast${toast.error ? " err" : ""}`} role="alert">
          {toast.text}
        </div>
      )}
    </>
  );
}
