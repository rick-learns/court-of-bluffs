// Replay transport state: frame index (0 = overture, N = final turn), play/pause, speed.
//
// The frame is keyed by replay id and reset *during render* when the id changes
// (React's "adjust state on prop change" pattern), and always clamped to the
// current replay's length, so switching to a shorter replay can never render a
// stale out-of-bounds frame — not even for one commit.
import { useCallback, useEffect, useState } from "react";
import type { Speed } from "../components/ReplayDock";
import { clampFrame } from "../lib/scene";

const BASE_TURN_MS = 3000;

interface Transport {
  replayId: string;
  index: number;
  playing: boolean;
}

export function useReplayPlayer(totalTurns: number, replayId: string) {
  const [transport, setTransport] = useState<Transport>({ replayId, index: 0, playing: false });
  const [speed, setSpeed] = useState<Speed>(1);

  let state = transport;
  if (transport.replayId !== replayId) {
    state = { replayId, index: 0, playing: false };
    setTransport(state);
  }
  const index = clampFrame(state.index, totalTurns);
  const playing = state.playing;

  const update = useCallback(
    (fn: (t: Transport) => Partial<Transport>) =>
      setTransport((t) => (t.replayId === replayId ? { ...t, ...fn(t) } : t)),
    [replayId],
  );

  useEffect(() => {
    if (!playing) return;
    if (index >= totalTurns) {
      update(() => ({ playing: false }));
      return;
    }
    const id = window.setTimeout(
      () => update((t) => ({ index: clampFrame(t.index + 1, totalTurns) })),
      (index === 0 ? 900 : BASE_TURN_MS) / speed,
    );
    return () => window.clearTimeout(id);
  }, [playing, index, speed, totalTurns, update]);

  const seek = useCallback((i: number) => update(() => ({ index: clampFrame(i, totalTurns) })), [totalTurns, update]);
  const playPause = useCallback(
    () =>
      update((t) =>
        t.playing ? { playing: false } : { playing: true, index: clampFrame(t.index, totalTurns) >= totalTurns ? 0 : t.index },
      ),
    [totalTurns, update],
  );

  return { index, playing, speed, setSpeed, seek, playPause };
}
