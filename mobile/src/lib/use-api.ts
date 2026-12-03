import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { api } from "./api";

/**
 * GET a path, refetched every time the screen comes back into focus (other screens change the data:
 * saving an item, rating an outfit...). `data` stays on screen while it refreshes.
 */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      const next = await api<T>(path);
      if (alive.current) { setData(next); setError(null); }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [path]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  return { data, setData, error, loading, reload };
}
