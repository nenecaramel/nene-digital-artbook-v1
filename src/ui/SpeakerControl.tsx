import { useCallback, useEffect, useRef, useState } from "react";
import {
  createAudioState,
  reduceAudioState,
  type AudioState,
} from "./audioModel";

type SpeakerControlProps = {
  src?: string | null;
  onEnabledChange?: (enabled: boolean) => void;
};

function SpeakerGlyph({ enabled }: { enabled: boolean }) {
  return (
    <svg
      className="speaker-control__icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path className="speaker-control__stroke" d="M4 9.25h3.6L12 5.8v12.4l-4.4-3.45H4z" />
      {enabled ? (
        <>
          <path className="speaker-control__stroke" d="M15.25 9.1c.9.8 1.35 1.77 1.35 2.9s-.45 2.1-1.35 2.9" />
          <path className="speaker-control__stroke" d="M17.85 6.85c1.55 1.4 2.32 3.12 2.32 5.15s-.77 3.75-2.32 5.15" />
        </>
      ) : (
        <>
          <path className="speaker-control__stroke" d="m15.2 9.2 4.1 5.6" />
          <path className="speaker-control__stroke" d="m19.3 9.2-4.1 5.6" />
        </>
      )}
    </svg>
  );
}

export function SpeakerControl({ src = null, onEnabledChange }: SpeakerControlProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const stateRef = useRef<AudioState>(createAudioState(Boolean(src)));
  const [state, setState] = useState<AudioState>(stateRef.current);

  const commit = useCallback((next: AudioState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const syncPlayback = useCallback((next: AudioState) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = next.volume;

    if (!src || !next.enabled || !next.initialized) {
      audio.pause();
      return;
    }

    void audio.play().catch(() => {
      // Browser/media failures are non-fatal. A later real user gesture can retry.
    });
  }, [src]);

  const registerUserGesture = useCallback(() => {
    const next = reduceAudioState(stateRef.current, { type: "USER_GESTURE" });
    if (next !== stateRef.current) commit(next);
    syncPlayback(next);
  }, [commit, syncPlayback]);

  useEffect(() => {
    const next = reduceAudioState(stateRef.current, {
      type: "SOURCE_CHANGED",
      available: Boolean(src),
    });
    commit(next);
    syncPlayback(next);
  }, [commit, src, syncPlayback]);

  useEffect(() => {
    const handlePointerGesture = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-speaker-control]")) return;
      registerUserGesture();
    };
    const handleKeyboardGesture = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-speaker-control]")) return;
      if (event.key === "Tab") return;
      registerUserGesture();
    };

    window.addEventListener("pointerdown", handlePointerGesture, { capture: true, once: true });
    window.addEventListener("keydown", handleKeyboardGesture, { capture: true, once: true });
    return () => {
      window.removeEventListener("pointerdown", handlePointerGesture, true);
      window.removeEventListener("keydown", handleKeyboardGesture, true);
    };
  }, [registerUserGesture]);

  useEffect(() => {
    onEnabledChange?.(state.enabled);
  }, [onEnabledChange, state.enabled]);

  const toggle = useCallback(() => {
    let next = reduceAudioState(stateRef.current, { type: "USER_GESTURE" });
    next = reduceAudioState(next, { type: "TOGGLE" });
    commit(next);
    syncPlayback(next);
  }, [commit, syncPlayback]);

  return (
    <>
      <button
        className="speaker-control"
        type="button"
        data-speaker-control="true"
        data-enabled={state.enabled ? "true" : "false"}
        aria-label={state.enabled ? "Mute sound" : "Turn on sound"}
        aria-pressed={state.enabled}
        onClick={toggle}
      >
        <SpeakerGlyph enabled={state.enabled} />
      </button>
      <audio ref={audioRef} src={src ?? undefined} loop preload="none" aria-hidden="true" />
    </>
  );
}
