import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import type { Lang } from "../lib/types";

/** One shared audio player for the "Listen" buttons. Audio is fetched once per answer and reused. */
export function useSpeech(onError: (message: string) => void) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const cache = useRef(new Map<string, string>());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const wanted = useRef<string | null>(null);

  useEffect(() => {
    const a = new Audio();
    a.addEventListener("ended", () => setPlayingId(null));
    audio.current = a;
    return () => {
      a.pause();
      cache.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const toggle = useCallback(
    async (id: string, text: string, lang: Lang) => {
      const a = audio.current;
      if (!a) return;
      if (wanted.current === id) {
        a.pause();
        wanted.current = null;
        setPlayingId(null);
        setLoadingId(null);
        return;
      }
      a.pause();
      wanted.current = id;
      setPlayingId(null);
      const key = `${lang}::${text}`;
      try {
        if (!cache.current.has(key)) {
          setLoadingId(id);
          cache.current.set(key, URL.createObjectURL(await api.speak(text, lang)));
        }
        if (wanted.current !== id) return; // another answer was chosen meanwhile
        setLoadingId(null);
        a.src = cache.current.get(key)!;
        await a.play();
        setPlayingId(id);
      } catch (err) {
        if (wanted.current === id) wanted.current = null;
        setLoadingId(null);
        setPlayingId(null);
        onError((err as Error).message);
      }
    },
    [onError],
  );

  return { playingId, loadingId, toggle };
}
