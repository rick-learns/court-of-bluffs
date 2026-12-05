// Replay catalogue: bundled verified fallback + public/replays/manifest.json + engine-dealt matches.
import { useCallback, useEffect, useRef, useState } from "react";
import { FALLBACK_REPLAY } from "../data/fallbackReplay";
import { parseManifest, parseReplay } from "../lib/contract";
import type { MatchReplay } from "../types";

export interface LibraryEntry {
  id: string;
  title: string;
  file?: string;
  replay?: MatchReplay;
}

const BASE = `${import.meta.env.BASE_URL}replays/`;

const fallbackEntry: LibraryEntry = {
  id: FALLBACK_REPLAY.id,
  title: `${FALLBACK_REPLAY.title} · seed ${FALLBACK_REPLAY.seed}`,
  replay: FALLBACK_REPLAY,
};

export function useReplayLibrary() {
  const [entries, setEntries] = useState<LibraryEntry[]>([fallbackEntry]);
  const [error, setError] = useState<string | null>(null);
  const [firstShipped, setFirstShipped] = useState<string | null>(null);
  // `load` reads the latest entries through a ref so its identity stays stable.
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  useEffect(() => {
    let cancelled = false;
    fetch(`${BASE}manifest.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`manifest.json ${r.status}`))))
      .then((json: unknown) => {
        if (cancelled) return;
        const manifest = parseManifest(json);
        setFirstShipped(manifest.replays[0]?.id ?? null);
        setEntries((prev) => {
          const known = new Set(prev.map((e) => e.id));
          const extra = manifest.replays
            .filter((r) => !known.has(r.id))
            .map((r) => ({ id: r.id, title: r.seed !== undefined ? `${r.title} · seed ${r.seed}` : r.title, file: r.file }));
          return [...prev, ...extra];
        });
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const load = useCallback(async (id: string): Promise<MatchReplay> => {
    const entry = entriesRef.current.find((e) => e.id === id);
    if (!entry) throw new Error(`unknown replay ${id}`);
    if (entry.replay) return entry.replay;
    if (!entry.file) throw new Error(`replay ${id} has no file`);
    const res = await fetch(`${BASE}${entry.file}`);
    if (!res.ok) throw new Error(`could not load ${entry.file} (${res.status})`);
    const replay = parseReplay(await res.json(), entry.file);
    if (replay.id !== id) throw new Error(`${entry.file} holds replay "${replay.id}", manifest says "${id}"`);
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, replay } : e)));
    return replay;
  }, []);

  const add = useCallback((replay: MatchReplay, title?: string) => {
    setEntries((prev) => [
      ...prev.filter((e) => e.id !== replay.id),
      { id: replay.id, title: title ?? `${replay.title} · seed ${replay.seed}`, replay },
    ]);
  }, []);

  return { entries, load, add, error, firstShipped };
}
