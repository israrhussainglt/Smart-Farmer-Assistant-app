import { useEffect, useRef } from "react";
import { PROMPTS, STRINGS, type Strings } from "../lib/i18n";
import type { Lang, Message } from "../lib/types";
import { ALL_DOCS } from "../lib/types";
import { prettyDocName } from "../lib/format";
import { Markdown } from "./Markdown";
import { SpeakerIcon, WheatIcon } from "./Icons";

interface Props {
  t: Strings;
  lang: Lang;
  messages: Message[];
  pending: boolean;
  playingId: string | null;
  loadingId: string | null;
  onAsk: (question: string) => void;
  onRetry: (message: Message) => void;
  onListen: (message: Message) => void;
  onCopy: (message: Message) => void;
}

export function Conversation(p: Props) {
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = p.messages.length ? el.scrollHeight : 0;
  }, [p.messages, p.pending]);

  return (
    <div className="conversation" ref={scroller} aria-live="polite">
      {p.messages.length === 0 && !p.pending ? (
        <section className="empty">
          <p className="empty-lead">{p.t.emptyLead}</p>
          <h2 className="empty-sub">{p.t.tryTitle}</h2>
          <ul className="prompts">
            {PROMPTS.map((x) => (
              <li key={x.q.en}>
                <button type="button" className="prompt" onClick={() => p.onAsk(x.q[p.lang])}>
                  <span className="topic">{x.topic[p.lang]}</span>
                  <span className="q">{x.q[p.lang]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <ol className="thread">
          {p.messages.map((m) => (m.role === "user" ? <Question key={m.id} m={m} /> : <Answer key={m.id} m={m} {...p} />))}
          {p.pending && (
            <li className="turn-a">
              <span className="avatar" aria-hidden>
                <WheatIcon />
              </span>
              <div className="answer-card">
                <span className="typing" role="status" aria-label="…">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            </li>
          )}
        </ol>
      )}
    </div>
  );
}

function Question({ m }: { m: Message }) {
  return (
    <li className="turn-q">
      <div className="bubble" lang={m.lang} dir={m.lang === "ur" ? "rtl" : "ltr"}>
        {m.text}
      </div>
      {m.via === "voice" && <span className="via">{STRINGS[m.lang].byVoice}</span>}
    </li>
  );
}

function Answer({ m, playingId, loadingId, onRetry, onListen, onCopy }: Props & { m: Message }) {
  const L = STRINGS[m.lang];
  const playing = playingId === m.id;
  const loading = loadingId === m.id;
  return (
    <li className={`turn-a${m.error ? " error" : ""}`}>
      <span className="avatar" aria-hidden>
        <WheatIcon />
      </span>
      <div className="answer-card">
        {m.error ? (
          <>
            <p className="error-text">{m.text}</p>
            <button type="button" className="retry-btn" onClick={() => onRetry(m)}>
              {L.retry}
            </button>
          </>
        ) : (
          <>
            <div className="answer" lang={m.lang} dir={m.lang === "ur" ? "rtl" : "ltr"}>
              <Markdown text={m.text} />
            </div>
            <div className="answer-foot">
              <button
                type="button"
                className={`listen-btn${loading ? " is-loading" : ""}`}
                aria-pressed={playing}
                onClick={() => onListen(m)}
              >
                {playing ? (
                  <span className="bars" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <SpeakerIcon />
                )}
                <span>{loading ? L.preparingAudio : playing ? L.stop : L.listen}</span>
              </button>
              <button type="button" className="copy-btn" onClick={() => onCopy(m)}>
                {L.copy}
              </button>
              {m.source && m.source !== ALL_DOCS && <span className="cite">{L.fromDoc(prettyDocName(m.source))}</span>}
            </div>
          </>
        )}
      </div>
    </li>
  );
}
