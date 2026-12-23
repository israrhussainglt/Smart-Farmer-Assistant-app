import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderState = "idle" | "recording" | "sending";

const MAX_RECORD_MS = 60_000;
const MIN_RECORD_MS = 700;
const MIN_BYTES = 1500;

function pickMime(): string {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

interface Handlers {
  /** Called with the finished recording; return a promise that resolves when it has been processed. */
  onAudio: (audio: Blob, filename: string) => Promise<void>;
  onError: (reason: "unsupported" | "blocked" | "tooShort") => void;
}

/** Press-to-start, press-again-to-send microphone recording. */
export function useRecorder({ onAudio, onError }: Handlers) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const cancelled = useRef(false);
  const handlers = useRef({ onAudio, onError });
  handlers.current = { onAudio, onError };

  useEffect(() => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()), []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") return handlers.current.onError("unsupported");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return handlers.current.onError("blocked");
    }
    const mimeType = pickMime();
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    cancelled.current = false;
    setSeconds(0);
    const tick = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 500);
    const autoStop = setTimeout(() => rec.state === "recording" && rec.stop(), MAX_RECORD_MS);

    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      clearInterval(tick);
      clearTimeout(autoStop);
      recorder.current = null;
      if (cancelled.current) return setState("idle");
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      if (Date.now() - startedAt < MIN_RECORD_MS || blob.size < MIN_BYTES) {
        setState("idle");
        return handlers.current.onError("tooShort");
      }
      const ext = (blob.type.match(/audio\/(\w+)/)?.[1] ?? "webm").replace("mp4", "m4a");
      setState("sending");
      try {
        await handlers.current.onAudio(blob, `question.${ext}`);
      } finally {
        setState("idle");
      }
    };
    recorder.current = rec;
    rec.start();
    setState("recording");
  }, []);

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelled.current = true;
    stop();
  }, [stop]);

  return { state, seconds, start, stop, cancel };
}
