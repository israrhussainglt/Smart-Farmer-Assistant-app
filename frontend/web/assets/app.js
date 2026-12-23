/* AgroDoc web dashboard: farming Q&A with voice, documents, weather and sources. Served by the Flask backend. */
(() => {
  "use strict";

  // ---------- Text in both languages ----------
  const T = {
    ur: {
      skip: "سوال لکھنے پر جائیں",
      tagline: "معتبر زرعی دستاویزات سے جوابات",
      docsTitle: "دستاویزات",
      docsNote: "جواب کس دستاویز سے دیا جائے؟",
      answerFrom: "جواب کس دستاویز سے",
      allDocs: "تمام دستاویزات",
      uploadBtn: "نئی دستاویز شامل کریں",
      uploadHelp: "PDF یا ٹیکسٹ فائل، زیادہ سے زیادہ 20 MB۔",
      uploading: "دستاویز پڑھی جا رہی ہے… بڑی فائل میں چند منٹ لگ سکتے ہیں۔",
      uploaded: (name, n) => `${name} شامل ہو گئی (${n} حصے)۔ اب جواب اسی سے دیے جائیں گے۔`,
      tooBig: "فائل 20 MB سے بڑی ہے۔ چھوٹی فائل منتخب کریں۔",
      keyLabel: "اپ لوڈ کی",
      keyNeeded: "پہلے اپ لوڈ کی درج کریں۔",
      language: "زبان",
      clearChat: "گفتگو مٹائیں",
      cleared: "گفتگو مٹا دی گئی",
      askTitle: "AgroDoc سے پوچھیں",
      changeSource: "دستاویز تبدیل کریں",
      emptyLead: "فصل، مٹی، پانی یا موسم کے بارے میں سوال پوچھیں۔ بول کر یا لکھ کر۔",
      tryTitle: "یہ سوال آزمائیں",
      inputLabel: "آپ کا سوال",
      inputPlaceholder: "اپنا سوال یہاں لکھیں…",
      ask: "پوچھیں",
      micStart: "بول کر پوچھیں",
      micStop: "ریکارڈنگ روکیں اور بھیجیں",
      recording: "ریکارڈنگ جاری ہے… بھیجنے کے لیے دوبارہ مائیک دبائیں",
      understanding: "آپ کی آواز سمجھی جا رہی ہے…",
      cancel: "منسوخ کریں",
      listen: "سنیں",
      stop: "روکیں",
      preparingAudio: "آواز تیار ہو رہی ہے…",
      copy: "کاپی کریں",
      copied: "جواب کاپی ہو گیا",
      byVoice: "آواز سے پوچھا گیا",
      fromDoc: (d) => `ماخذ: ${d}`,
      retry: "دوبارہ کوشش کریں",
      offline: "انٹرنیٹ نہیں ہے۔ کنکشن چیک کر کے دوبارہ کوشش کریں۔",
      noServer: "سرور سے رابطہ نہیں ہو سکا۔ چیک کریں کہ AgroDoc سرور چل رہا ہے۔",
      micBlocked: "مائیک کی اجازت نہیں ملی۔ براؤزر کی ترتیبات میں مائیک کی اجازت دیں۔",
      micUnsupported: "یہ براؤزر آواز ریکارڈ نہیں کر سکتا۔ سوال لکھ کر پوچھیں۔",
      tooShort: "ریکارڈنگ بہت چھوٹی تھی۔ مائیک دبا کر اپنا سوال بولیں۔",
      parts: "حصے",
      weatherTitle: "موسم",
      cityLabel: "شہر",
      cityPlaceholder: "شہر کا نام، مثلاً Lahore",
      show: "دکھائیں",
      weatherNote: "جوابات میں اس شہر کا موسم شامل کیا جائے گا۔",
      weatherEmpty: "اپنے شہر کا موسم دیکھنے کے لیے نام لکھیں۔",
      weatherLoading: "موسم لوڈ ہو رہا ہے…",
      feels: "محسوس",
      humidity: "نمی",
      wind: "ہوا",
      kbTitle: "معلوماتی ذخیرہ",
      statDocs: "دستاویزات",
      statParts: "تلاش کے قابل حصے",
      statModel: "AI ماڈل",
      sourcesTitle: "آخری جواب کے ذرائع",
      sourcesEmpty: "سوال پوچھیں تو یہاں نظر آئے گا کہ جواب کن دستاویزات سے لیا گیا۔",
      page: (p) => `صفحہ ${p}`,
      weatherSource: "OpenWeatherMap (موجودہ موسم)",
      offlineSource: "پہلے سے محفوظ جواب (آف لائن)",
    },
    en: {
      skip: "Skip to the question box",
      tagline: "Farming answers from trusted documents",
      docsTitle: "Documents",
      docsNote: "Choose where answers come from.",
      answerFrom: "Answer from",
      allDocs: "All documents",
      uploadBtn: "Add a document",
      uploadHelp: "PDF or text file, up to 20 MB.",
      uploading: "Reading the document… large files can take a few minutes.",
      uploaded: (name, n) => `${name} added (${n} parts). Answers now come from it.`,
      tooBig: "The file is larger than 20 MB. Choose a smaller file.",
      keyLabel: "Upload key",
      keyNeeded: "Enter the upload key first.",
      language: "Language",
      clearChat: "Clear conversation",
      cleared: "Conversation cleared",
      askTitle: "Ask AgroDoc",
      changeSource: "Change document",
      emptyLead: "Ask about crops, soil, water or weather. Speak your question or type it.",
      tryTitle: "Try one of these",
      inputLabel: "Your question",
      inputPlaceholder: "Type your question…",
      ask: "Ask",
      micStart: "Ask by voice",
      micStop: "Stop recording and send",
      recording: "Recording… press the mic again to send",
      understanding: "Understanding your voice…",
      cancel: "Cancel",
      listen: "Listen",
      stop: "Stop",
      preparingAudio: "Preparing audio…",
      copy: "Copy",
      copied: "Answer copied",
      byVoice: "asked by voice",
      fromDoc: (d) => `From: ${d}`,
      retry: "Try again",
      offline: "No internet connection. Check it and try again.",
      noServer: "Couldn't reach the server. Check that the AgroDoc server is running.",
      micBlocked: "Microphone access was blocked. Allow the microphone in your browser settings.",
      micUnsupported: "This browser can't record audio. Type your question instead.",
      tooShort: "The recording was too short. Press the mic and say your question.",
      parts: "parts",
      weatherTitle: "Weather",
      cityLabel: "City",
      cityPlaceholder: "City, e.g. Lahore",
      show: "Show",
      weatherNote: "Answers include this city's weather.",
      weatherEmpty: "Enter your city to see its weather.",
      weatherLoading: "Loading weather…",
      feels: "Feels like",
      humidity: "Humidity",
      wind: "Wind",
      kbTitle: "Knowledge base",
      statDocs: "Documents",
      statParts: "Searchable parts",
      statModel: "AI model",
      sourcesTitle: "Sources of the latest answer",
      sourcesEmpty: "Ask a question to see which documents the answer used.",
      page: (p) => `Page ${p}`,
      weatherSource: "OpenWeatherMap (current weather)",
      offlineSource: "Saved earlier answer (offline)",
    },
  };

  const PROMPTS = [
    { topic: { ur: "بوائی", en: "Sowing" }, ur: "گندم کی بوائی کب کرنی چاہیے؟", en: "When should I sow wheat?" },
    { topic: { ur: "آبپاشی", en: "Irrigation" }, ur: "گندم کو پانی کب دینا چاہیے؟", en: "When should I water wheat?" },
    { topic: { ur: "علاقہ", en: "Regions" }, ur: "گلگت بلتستان میں کون سی فصلیں اگائی جاتی ہیں؟", en: "Which crops are grown in Gilgit-Baltistan?" },
    { topic: { ur: "پیداوار", en: "Productivity" }, ur: "زرعی پیداوار بڑھانے کے کون سے طریقے ہیں؟", en: "How can farm productivity be increased?" },
  ];

  const ALL = "__all__";
  const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
  const MAX_RECORD_MS = 60000;
  const MAX_SAVED = 40;
  const LEAF_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 30V9"/><path d="M16 13c-4-1-6-4-6-8 4 1 6 4 6 8Z"/><path d="M16 13c4-1 6-4 6-8-4 1-6 4-6 8Z"/><path d="M16 21c-4-1-6-4-6-8 4 1 6 4 6 8Z"/><path d="M16 21c4-1 6-4 6-8-4 1-6 4-6 8Z"/></svg>';
  const DOC_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/></svg>';
  const STACK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>';

  const store = {
    get: (k, d) => { try { const v = localStorage.getItem("agrodoc." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem("agrodoc." + k, JSON.stringify(v)); } catch { /* storage full */ } },
  };
  const state = {
    lang: store.get("lang", "ur"),
    source: store.get("source", ALL),
    city: store.get("city", ""),
    messages: store.get("messages", []),
    docs: [],
    health: null,
    weather: null,
    weatherError: "",
    uploadNeedsKey: false,
    busy: false,
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    html: document.documentElement, conversation: $("conversation"), thread: $("thread"), empty: $("empty"), prompts: $("prompts"),
    composer: $("composer"), input: $("question"), ask: $("ask-btn"), mic: $("mic"), recStatus: $("rec-status"), recCancel: $("rec-cancel"),
    docList: $("doc-list"), fileInput: $("file-input"), uploadLabel: $("upload-label"), uploadStatus: $("upload-status"),
    keyField: $("key-field"), uploadKey: $("upload-key"), sourceChip: $("source-chip"), sourceLabel: $("source-label"),
    cityForm: $("city-form"), city: $("city"), weather: $("weather"), statDocs: $("stat-docs"), statParts: $("stat-parts"), statModel: $("stat-model"),
    sourceList: $("source-list"), sourcesEmpty: $("sources-empty"), clearChat: $("clear-chat"), toast: $("toast"),
  };
  const t = (key, ...a) => { const v = T[state.lang][key]; return typeof v === "function" ? v(...a) : v; };

  // ---------- Network ----------
  async function api(path, { method = "GET", json, body, headers = {}, timeout = 90000, raw = false } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(path, {
        method, signal: ctrl.signal,
        headers: json ? { "Content-Type": "application/json", ...headers } : headers,
        body: json ? JSON.stringify(json) : body,
      });
      if (raw && res.ok) return res;
      let data = {};
      try { data = await res.json(); } catch { /* not JSON */ }
      if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`);
      return data;
    } catch (err) {
      if (err.name === "AbortError" || err instanceof TypeError) throw new Error(navigator.onLine ? t("noServer") : t("offline"));
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------- Helpers ----------
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** Small, safe markdown: paragraphs, **bold**, bullet and numbered lists. */
  function renderMarkdown(text) {
    const lines = escapeHtml(text || "").split(/\r?\n/);
    let html = "", list = null;
    const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/__(.+?)__/g, "<strong>$1</strong>");
    const close = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const line of lines) {
      const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
      const number = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (bullet || number) {
        const type = bullet ? "ul" : "ol";
        if (list !== type) { close(); html += `<${type}>`; list = type; }
        html += `<li>${inline((bullet || number)[1])}</li>`;
      } else if (!line.trim()) {
        close();
      } else {
        close();
        html += `<p>${inline(line.replace(/^#+\s*/, ""))}</p>`;
      }
    }
    close();
    return html;
  }

  /** Readable document names: decodes "xyz-meta<base64>-.pdf" style names and drops extensions. */
  function prettyDocName(name) {
    if (!name) return "";
    let out = name;
    const m = name.match(/-meta([A-Za-z0-9+/=]+)-?\.(pdf|txt)$/i);
    if (m) { try { out = decodeURIComponent(escape(atob(m[1]))); } catch { /* keep original */ } }
    return out.replace(/\.(pdf|txt)$/i, "").replace(/[+_]+/g, " ").replace(/-compressed$/i, "").replace(/\s{2,}/g, " ").trim();
  }

  const fmt = (n) => (typeof n === "number" ? n.toLocaleString("en-US") : "–");

  let toastTimer;
  function toast(msg, isError = false) {
    el.toast.textContent = msg;
    el.toast.classList.toggle("err", isError);
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.hidden = true; }, 4500);
  }

  // ---------- Language ----------
  function applyLanguage() {
    el.html.lang = state.lang;
    el.html.dir = state.lang === "ur" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach((n) => { n.textContent = t(n.dataset.i18n); });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((n) => { n.placeholder = t(n.dataset.i18nPlaceholder); });
    document.querySelectorAll("[data-i18n-label]").forEach((n) => { n.setAttribute("aria-label", t(n.dataset.i18nLabel)); });
    document.querySelectorAll(".lang-opt").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === state.lang)));
    renderPrompts();
    renderDocs();
    renderSourceChip();
    renderWeather();
    renderStats();
    renderSources();
    renderThread();
    setMicIdle();
  }

  function renderPrompts() {
    el.prompts.innerHTML = "";
    for (const p of PROMPTS) {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "prompt";
      b.innerHTML = `<span class="topic"></span><span class="q"></span>`;
      b.querySelector(".topic").textContent = p.topic[state.lang];
      b.querySelector(".q").textContent = p[state.lang];
      b.addEventListener("click", () => ask(p[state.lang], "text"));
      li.appendChild(b);
      el.prompts.appendChild(li);
    }
  }

  // ---------- Documents ----------
  async function loadDocs() {
    try {
      const data = await api("/documents", { timeout: 20000 });
      state.docs = data.documents || [];
    } catch { /* keep what we have */ }
    if (state.source !== ALL && !state.docs.some((d) => d.source === state.source)) setSource(ALL);
    renderDocs();
    renderSourceChip();
    renderStats();
  }

  function setSource(source) {
    state.source = source;
    store.set("source", source);
    renderDocs();
    renderSourceChip();
  }

  function renderDocs() {
    el.docList.innerHTML = "";
    const total = state.docs.reduce((n, d) => n + d.chunks, 0);
    const options = [{ source: ALL, chunks: total }, ...state.docs];
    for (const d of options) {
      const isAll = d.source === ALL;
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "doc-option";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(d.source === state.source));
      b.innerHTML = `${isAll ? STACK_SVG : DOC_SVG}<span class="doc-text"><span class="doc-name${isAll ? " is-all" : ""}"></span><span class="doc-count"></span></span>`;
      b.querySelector(".doc-name").textContent = isAll ? t("allDocs") : prettyDocName(d.source);
      if (!isAll) b.title = d.source;
      b.querySelector(".doc-count").textContent = d.chunks ? `${fmt(d.chunks)} ${t("parts")}` : "";
      b.addEventListener("click", () => setSource(d.source));
      li.appendChild(b);
      el.docList.appendChild(li);
    }
  }

  function renderSourceChip() {
    el.sourceLabel.textContent = state.source === ALL ? t("allDocs") : prettyDocName(state.source);
  }
  el.sourceChip.addEventListener("click", () => {
    const current = el.docList.querySelector('[aria-checked="true"]') || el.docList.querySelector("button");
    if (current) current.focus();
  });

  // ---------- Knowledge base stats ----------
  function renderStats() {
    el.statDocs.textContent = state.docs.length ? fmt(state.docs.length) : "–";
    el.statParts.textContent = state.health ? fmt(state.health.documents) : "–";
    el.statModel.textContent = state.health ? state.health.model : "–";
  }

  // ---------- Weather ----------
  async function loadWeather() {
    if (!state.city) { state.weather = null; state.weatherError = ""; renderWeather(); return; }
    el.weather.innerHTML = `<p class="wx-msg">${escapeHtml(t("weatherLoading"))}</p>`;
    try {
      state.weather = await api(`/weather?city=${encodeURIComponent(state.city)}`, { timeout: 20000 });
      state.weatherError = "";
    } catch (err) {
      state.weather = null;
      state.weatherError = err.message;
    }
    renderWeather();
  }

  function renderWeather() {
    el.city.value = state.city;
    const w = state.weather;
    if (state.weatherError) { el.weather.innerHTML = `<p class="wx-msg err"></p>`; el.weather.firstChild.textContent = state.weatherError; return; }
    if (!w) { el.weather.innerHTML = `<p class="wx-msg"></p>`; el.weather.firstChild.textContent = t("weatherEmpty"); return; }
    const icon = /^[0-9]{2}[dn]$/.test(w.icon || "") ? `<img class="wx-icon" alt="" src="https://openweathermap.org/img/wn/${w.icon}@2x.png">` : "";
    const r = (n) => (typeof n === "number" ? Math.round(n) : "–");
    el.weather.innerHTML = `
      <div class="wx-main">
        <div class="wx-temp">${r(w.temp)}<sup>°C</sup></div>${icon}
        <div><div class="wx-desc"></div><div class="wx-city"></div></div>
      </div>
      <dl class="wx-grid">
        <div><dt>${escapeHtml(t("feels"))}</dt><dd>${r(w.feels_like)}°</dd></div>
        <div><dt>${escapeHtml(t("humidity"))}</dt><dd>${r(w.humidity)}%</dd></div>
        <div><dt>${escapeHtml(t("wind"))}</dt><dd>${typeof w.wind === "number" ? w.wind.toFixed(1) : "–"} m/s</dd></div>
      </dl>`;
    el.weather.querySelector(".wx-desc").textContent = w.description || "";
    el.weather.querySelector(".wx-city").textContent = w.city || state.city;
  }

  el.cityForm.addEventListener("submit", (e) => {
    e.preventDefault();
    state.city = el.city.value.trim();
    store.set("city", state.city);
    loadWeather();
  });

  // ---------- Sources panel ----------
  function renderSources() {
    const last = [...state.messages].reverse().find((m) => m.role === "bot" && !m.error && !m.pending);
    const ctx = (last && last.context) || [];
    el.sourceList.innerHTML = "";
    el.sourcesEmpty.hidden = ctx.length > 0;
    for (const c of ctx) {
      const src = (c.metadata || {}).source || "";
      const li = document.createElement("li");
      li.className = "source-item";
      const name = src === "weather_api" ? t("weatherSource") : src === "offline_cache" ? t("offlineSource") : prettyDocName(src);
      const page = (c.metadata || {}).page;
      li.innerHTML = `<b></b><span></span>`;
      li.querySelector("b").textContent = page !== undefined && page !== null ? `${name} · ${t("page", Number(page) + 1)}` : name;
      li.querySelector("span").textContent = (c.text || "").replace(/\s+/g, " ").slice(0, 220);
      el.sourceList.appendChild(li);
    }
  }

  // ---------- Conversation ----------
  function save() {
    const keep = state.messages.filter((m) => !m.pending).slice(-MAX_SAVED);
    store.set("messages", keep);
  }

  function renderThread() {
    el.thread.innerHTML = "";
    el.empty.hidden = state.messages.length > 0;
    state.messages.forEach((m) => el.thread.appendChild(renderMessage(m)));
    if (state.messages.length) requestAnimationFrame(() => { el.conversation.scrollTop = el.conversation.scrollHeight; });
  }

  function renderMessage(m) {
    const li = document.createElement("li");
    if (m.role === "user") {
      li.className = "turn-q";
      const bubble = document.createElement("div");
      bubble.className = "bubble";
      bubble.lang = m.lang;
      bubble.dir = m.lang === "ur" ? "rtl" : "ltr";
      bubble.textContent = m.text;
      li.appendChild(bubble);
      if (m.via === "voice") {
        const via = document.createElement("span");
        via.className = "via";
        via.textContent = T[m.lang].byVoice;
        li.appendChild(via);
      }
      return li;
    }

    li.className = `turn-a${m.error ? " error" : ""}`;
    li.innerHTML = `<span class="avatar" aria-hidden="true">${LEAF_SVG}</span><div class="answer-card"></div>`;
    const card = li.querySelector(".answer-card");
    if (m.pending) {
      card.innerHTML = `<span class="typing" role="status" aria-label="…"><i></i><i></i><i></i></span>`;
      return li;
    }
    const L = T[m.lang];
    if (m.error) {
      const p = document.createElement("p");
      p.style.margin = "0";
      p.textContent = m.text;
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "retry-btn";
      retry.textContent = L.retry;
      retry.addEventListener("click", () => {
        state.messages = state.messages.filter((x) => x !== m);
        ask(m.question, m.via, true);
      });
      card.append(p, retry);
      return li;
    }

    const answer = document.createElement("div");
    answer.className = "answer";
    answer.lang = m.lang;
    answer.dir = m.lang === "ur" ? "rtl" : "ltr";
    answer.innerHTML = renderMarkdown(m.text);
    card.appendChild(answer);

    const foot = document.createElement("div");
    foot.className = "answer-foot";
    const listen = document.createElement("button");
    listen.type = "button";
    listen.className = "listen-btn";
    listen.setAttribute("aria-pressed", "false");
    listen.innerHTML = `<svg class="spk" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg><span class="bars" aria-hidden="true"><i></i><i></i><i></i></span><span class="lbl"></span>`;
    listen.querySelector(".lbl").textContent = L.listen;
    listen.addEventListener("click", () => toggleListen(m, listen));

    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "copy-btn";
    copy.textContent = L.copy;
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(m.text); toast(L.copied); } catch { /* clipboard blocked */ }
    });
    foot.append(listen, copy);

    if (m.source && m.source !== ALL) {
      const cite = document.createElement("span");
      cite.className = "cite";
      cite.textContent = L.fromDoc(prettyDocName(m.source));
      foot.appendChild(cite);
    }
    card.appendChild(foot);
    return li;
  }

  async function ask(question, via = "text", isRetry = false) {
    question = (question || "").trim();
    if (!question || state.busy) return;
    state.busy = true;
    el.ask.disabled = true;
    const lang = state.lang;
    if (!isRetry) state.messages.push({ role: "user", text: question, lang, via });
    const pending = { role: "bot", pending: true, lang };
    state.messages.push(pending);
    renderThread();

    let reply;
    try {
      const data = await api("/query", {
        method: "POST",
        json: { query: question, target_lang: lang, location: state.city, source: state.source === ALL ? null : state.source },
      });
      reply = {
        role: "bot", lang, question, via, source: state.source,
        text: lang === "ur" ? data.translated_answer : data.answer,
        context: (data.context || []).map((c) => ({ text: (c.text || "").slice(0, 400), metadata: c.metadata || {} })),
      };
    } catch (err) {
      reply = { role: "bot", lang, question, via, error: true, text: err.message };
    }
    state.messages = state.messages.filter((x) => x !== pending);
    state.messages.push(reply);
    save();
    renderThread();
    renderSources();
    state.busy = false;
    updateAskButton();
  }

  // ---------- Listen ----------
  const audio = new Audio();
  const audioCache = new Map();
  let playingBtn = null;

  function resetListen(btn) {
    if (!btn) return;
    btn.setAttribute("aria-pressed", "false");
    btn.classList.remove("is-loading");
    const lang = btn.closest(".answer-card").querySelector(".answer").lang;
    btn.querySelector(".lbl").textContent = T[lang].listen;
  }
  audio.addEventListener("ended", () => { resetListen(playingBtn); playingBtn = null; });

  async function toggleListen(m, btn) {
    const L = T[m.lang];
    if (playingBtn === btn) { audio.pause(); resetListen(btn); playingBtn = null; return; }
    if (playingBtn) { audio.pause(); resetListen(playingBtn); }
    playingBtn = btn;
    const key = m.lang + "::" + m.text;
    try {
      if (!audioCache.has(key)) {
        btn.classList.add("is-loading");
        btn.querySelector(".lbl").textContent = L.preparingAudio;
        const res = await api("/speak", { method: "POST", json: { text: m.text, lang: m.lang }, raw: true, timeout: 60000 });
        audioCache.set(key, URL.createObjectURL(await res.blob()));
      }
      if (playingBtn !== btn) return;
      btn.classList.remove("is-loading");
      btn.setAttribute("aria-pressed", "true");
      btn.querySelector(".lbl").textContent = L.stop;
      audio.src = audioCache.get(key);
      await audio.play();
    } catch (err) {
      resetListen(btn);
      playingBtn = null;
      toast(err.message, true);
    }
  }

  // ---------- Voice recording ----------
  let recorder = null, chunks = [], recordStart = 0, tickTimer = null, autoStop = null, cancelled = false;

  function setMicIdle() {
    el.mic.classList.remove("is-recording", "is-busy");
    el.mic.setAttribute("aria-label", t("micStart"));
    el.mic.title = t("micStart");
    el.recStatus.textContent = "";
    el.recStatus.classList.remove("live");
    el.recCancel.hidden = true;
  }

  function pickMime() {
    const types = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
    return types.find((x) => window.MediaRecorder && MediaRecorder.isTypeSupported(x)) || "";
  }

  async function startRecording() {
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast(t("micUnsupported"), true); return; }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      toast(t("micBlocked"), true);
      return;
    }
    const mimeType = pickMime();
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunks = [];
    cancelled = false;
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      clearInterval(tickTimer);
      clearTimeout(autoStop);
      if (cancelled) { setMicIdle(); return; }
      sendRecording(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }), Date.now() - recordStart);
    };
    recorder.start();
    recordStart = Date.now();
    el.mic.classList.add("is-recording");
    el.mic.setAttribute("aria-label", t("micStop"));
    el.mic.title = t("micStop");
    el.recStatus.classList.add("live");
    el.recCancel.hidden = false;
    const tick = () => {
      const s = Math.floor((Date.now() - recordStart) / 1000);
      el.recStatus.textContent = `0:${String(s).padStart(2, "0")}  ${t("recording")}`;
    };
    tick();
    tickTimer = setInterval(tick, 500);
    autoStop = setTimeout(() => recorder && recorder.state === "recording" && recorder.stop(), MAX_RECORD_MS);
  }

  async function sendRecording(blob, durationMs) {
    if (durationMs < 700 || blob.size < 1500) { setMicIdle(); toast(t("tooShort"), true); return; }
    el.mic.classList.remove("is-recording");
    el.mic.classList.add("is-busy");
    el.recCancel.hidden = true;
    el.recStatus.classList.remove("live");
    el.recStatus.textContent = t("understanding");
    const ext = (blob.type.match(/audio\/(\w+)/) || [, "webm"])[1].replace("mp4", "m4a");
    const form = new FormData();
    form.append("audio", blob, `question.${ext}`);
    form.append("language", state.lang);
    try {
      const data = await api("/transcribe", { method: "POST", body: form, timeout: 60000 });
      setMicIdle();
      ask(data.text, "voice");
    } catch (err) {
      setMicIdle();
      toast(err.message, true);
    }
  }

  el.mic.addEventListener("click", () => {
    if (recorder && recorder.state === "recording") recorder.stop();
    else if (!state.busy) startRecording();
  });
  el.recCancel.addEventListener("click", () => {
    cancelled = true;
    if (recorder && recorder.state === "recording") recorder.stop();
  });

  // ---------- Typing ----------
  function updateAskButton() { el.ask.disabled = state.busy || !el.input.value.trim(); }
  function autosize() {
    el.input.style.height = "auto";
    el.input.style.height = Math.min(el.input.scrollHeight, 160) + "px";
    updateAskButton();
  }
  el.input.addEventListener("input", autosize);
  el.input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); el.composer.requestSubmit(); }
  });
  el.composer.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = el.input.value;
    if (!q.trim() || state.busy) return;
    el.input.value = "";
    autosize();
    ask(q, "text");
  });

  // ---------- Upload ----------
  el.fileInput.addEventListener("change", async () => {
    const file = el.fileInput.files[0];
    el.fileInput.value = "";
    if (!file) return;
    const status = el.uploadStatus;
    status.className = "upload-status";
    if (file.size > MAX_UPLOAD_BYTES) { status.classList.add("err"); status.textContent = t("tooBig"); return; }
    if (state.uploadNeedsKey && !el.uploadKey.value) { status.classList.add("err"); status.textContent = t("keyNeeded"); return; }
    el.uploadLabel.classList.add("is-busy");
    status.textContent = t("uploading");
    try {
      const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
      const content = isPdf
        ? await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result).split(",")[1]);
            r.onerror = reject;
            r.readAsDataURL(file);
          })
        : await file.text();
      const meta = isPdf ? { source: file.name, type: "pdf" } : { source: file.name };
      const headers = state.uploadNeedsKey ? { "X-API-Key": el.uploadKey.value } : {};
      const data = await api("/ingest", { method: "POST", json: { documents: [content], metadata: [meta] }, headers, timeout: 600000 });
      const n = ((data.message || "").match(/\d+/) || ["?"])[0];
      status.classList.add("ok");
      status.textContent = t("uploaded", prettyDocName(file.name), n);
      await Promise.all([loadDocs(), loadHealth()]);
      setSource(file.name);
    } catch (err) {
      status.classList.add("err");
      status.textContent = err.message;
    } finally {
      el.uploadLabel.classList.remove("is-busy");
    }
  });

  // ---------- Misc ----------
  document.querySelectorAll(".lang-opt").forEach((b) => b.addEventListener("click", () => {
    if (state.lang === b.dataset.lang) return;
    state.lang = b.dataset.lang;
    store.set("lang", state.lang);
    applyLanguage();
  }));

  el.clearChat.addEventListener("click", () => {
    state.messages = [];
    save();
    renderThread();
    renderSources();
    toast(t("cleared"));
  });

  async function loadHealth() {
    try {
      state.health = await api("/health", { timeout: 15000 });
      state.uploadNeedsKey = !!state.health.upload_requires_key;
      el.keyField.hidden = !state.uploadNeedsKey;
    } catch { /* stats stay empty */ }
    renderStats();
  }

  // ---------- Start ----------
  applyLanguage();
  updateAskButton();
  loadHealth();
  loadDocs();
  loadWeather();
})();
