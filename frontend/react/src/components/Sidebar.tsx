import { useState } from "react";
import type { Strings } from "../lib/i18n";
import type { Chat, DocInfo, Lang, Theme } from "../lib/types";
import { ALL_DOCS } from "../lib/types";
import { formatNumber, prettyDocName } from "../lib/format";
import { ChatIcon, DocIcon, MoonIcon, PlusIcon, StackIcon, SunIcon, TrashIcon, WheatIcon } from "./Icons";

interface Props {
  t: Strings;
  lang: Lang;
  theme: Theme;
  chats: Chat[];
  activeChatId: string | null;
  docs: DocInfo[];
  source: string;
  uploadNeedsKey: boolean;
  uploadKey: string;
  uploadBusy: boolean;
  uploadStatus: { kind: "ok" | "err" | "info"; text: string } | null;
  onLang: (lang: Lang) => void;
  onTheme: () => void;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onSelectSource: (source: string) => void;
  onDeleteDoc: (source: string) => void;
  onUpload: (file: File) => void;
  onUploadKey: (key: string) => void;
}

export function Sidebar(p: Props) {
  const { t } = p;
  const [tab, setTab] = useState<"chats" | "docs">("docs");
  const [confirming, setConfirming] = useState<string | null>(null);
  const total = p.docs.reduce((n, d) => n + d.chunks, 0);
  const options = [{ source: ALL_DOCS, chunks: total }, ...p.docs];

  return (
    <aside className="sidebar" aria-label={t.docsTab}>
      <div className="brand">
        <WheatIcon className="brand-mark" />
        <div>
          <div className="brand-name">AgroDoc</div>
          <div className="brand-tag">{t.tagline}</div>
        </div>
      </div>

      <button type="button" className="new-chat" onClick={p.onNewChat}>
        <PlusIcon />
        <span>{t.newChat}</span>
      </button>

      <div className="side-tabs" role="tablist">
        {(["docs", "chats"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            className="side-tab"
            onClick={() => setTab(id)}
          >
            {id === "docs" ? t.docsTab : t.chatsTab}
            {id === "chats" && p.chats.length > 0 && <span className="tab-count">{p.chats.length}</span>}
          </button>
        ))}
      </div>

      {tab === "docs" ? (
        <section className="side-section" role="tabpanel" id="panel-docs" aria-labelledby="tab-docs">
          <p className="side-note">{t.docsNote}</p>
          <ul className="doc-list" role="radiogroup" aria-label={t.answerFrom}>
            {options.map((d) => {
              const isAll = d.source === ALL_DOCS;
              const name = isAll ? t.allDocs : prettyDocName(d.source);
              if (confirming === d.source) {
                return (
                  <li key={d.source} className="doc-confirm">
                    <span className="doc-confirm-q">{t.confirmDelete}</span>
                    <span className="doc-name">{name}</span>
                    <span className="doc-confirm-actions">
                      <button type="button" className="danger-btn" onClick={() => { setConfirming(null); p.onDeleteDoc(d.source); }}>
                        {t.yes}
                      </button>
                      <button type="button" className="ghost-btn" onClick={() => setConfirming(null)} autoFocus>
                        {t.no}
                      </button>
                    </span>
                  </li>
                );
              }
              return (
                <li key={d.source} className="doc-row">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={p.source === d.source}
                    className="doc-option"
                    title={isAll ? undefined : d.source}
                    onClick={() => p.onSelectSource(d.source)}
                  >
                    {isAll ? <StackIcon /> : <DocIcon />}
                    <span className="doc-text">
                      <span className={`doc-name${isAll ? " is-all" : ""}`}>{name}</span>
                      <span className="doc-count">{d.chunks ? `${formatNumber(d.chunks)} ${t.parts}` : ""}</span>
                    </span>
                  </button>
                  {!isAll && (
                    <button type="button" className="row-action" aria-label={`${t.deleteDoc}: ${name}`} title={t.deleteDoc} onClick={() => setConfirming(d.source)}>
                      <TrashIcon />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          <input
            type="file"
            id="file-input"
            accept=".pdf,.txt,application/pdf,text/plain"
            className="visually-hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) p.onUpload(file);
            }}
          />
          <label htmlFor="file-input" className={`add-doc${p.uploadBusy ? " is-busy" : ""}`}>
            <PlusIcon />
            <span>{t.uploadBtn}</span>
          </label>
          <p className="side-help">{t.uploadHelp}</p>
          {p.uploadNeedsKey && (
            <div className="key-field">
              <label htmlFor="upload-key">{t.keyLabel}</label>
              <input id="upload-key" type="password" autoComplete="off" value={p.uploadKey} onChange={(e) => p.onUploadKey(e.target.value)} />
            </div>
          )}
          {p.uploadStatus && (
            <div className={`upload-status ${p.uploadStatus.kind}`} role="status">
              {p.uploadStatus.text}
            </div>
          )}
        </section>
      ) : (
        <section className="side-section" role="tabpanel" id="panel-chats" aria-labelledby="tab-chats">
          {p.chats.length === 0 ? (
            <p className="side-note">{t.noChats}</p>
          ) : (
            <ul className="chat-list">
              {p.chats.map((c) => (
                <li key={c.id} className="doc-row">
                  <button
                    type="button"
                    className="doc-option chat-option"
                    aria-current={c.id === p.activeChatId ? "true" : undefined}
                    onClick={() => p.onSelectChat(c.id)}
                  >
                    <ChatIcon />
                    <span className="doc-text">
                      <span className="chat-title">{c.title}</span>
                      <span className="doc-count">
                        {new Intl.DateTimeFormat(t.locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(c.updatedAt)}
                      </span>
                    </span>
                  </button>
                  <button type="button" className="row-action" aria-label={`${t.deleteChat}: ${c.title}`} title={t.deleteChat} onClick={() => p.onDeleteChat(c.id)}>
                    <TrashIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="side-foot">
        <div className="lang-switch" role="group" aria-label={t.language}>
          <button type="button" className="lang-opt" data-lang="ur" aria-pressed={p.lang === "ur"} onClick={() => p.onLang("ur")}>
            اردو
          </button>
          <button type="button" className="lang-opt" data-lang="en" aria-pressed={p.lang === "en"} onClick={() => p.onLang("en")}>
            English
          </button>
        </div>
        <button
          type="button"
          className="theme-btn"
          onClick={p.onTheme}
          aria-label={p.theme === "dark" ? t.lightMode : t.darkMode}
          title={p.theme === "dark" ? t.lightMode : t.darkMode}
        >
          {p.theme === "dark" ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
    </aside>
  );
}
