import { useEffect, useRef, useState } from "react";
import type { Strings } from "../lib/i18n";
import type { RecorderState } from "../hooks/useRecorder";
import { MicIcon, StopIcon } from "./Icons";

interface Props {
  t: Strings;
  busy: boolean;
  recorder: { state: RecorderState; seconds: number; start: () => void; stop: () => void; cancel: () => void };
  onAsk: (question: string) => void;
}

export function Composer({ t, busy, recorder, onAsk }: Props) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const submit = () => {
    if (!text.trim() || busy) return;
    onAsk(text);
    setText("");
  };

  const recording = recorder.state === "recording";
  const sending = recorder.state === "sending";

  return (
    <form
      className="composer"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label className="visually-hidden" htmlFor="question">
        {t.inputLabel}
      </label>
      <textarea
        id="question"
        ref={box}
        rows={1}
        maxLength={1000}
        placeholder={t.inputPlaceholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div className="composer-actions">
        <span className={`rec-status${recording ? " live" : ""}`} role="status">
          {recording && `0:${String(recorder.seconds).padStart(2, "0")}  ${t.recording}`}
          {sending && t.understanding}
        </span>
        {recording && (
          <button type="button" className="text-btn" onClick={recorder.cancel}>
            {t.cancel}
          </button>
        )}
        <button
          type="button"
          className={`mic${recording ? " is-recording" : ""}${sending ? " is-busy" : ""}`}
          aria-label={recording ? t.micStop : t.micStart}
          title={recording ? t.micStop : t.micStart}
          disabled={sending || (busy && !recording)}
          onClick={() => (recording ? recorder.stop() : recorder.start())}
        >
          {recording ? <StopIcon /> : <MicIcon />}
        </button>
        <button type="submit" className="ask-btn" disabled={busy || !text.trim()}>
          {t.ask}
        </button>
      </div>
    </form>
  );
}
