"use client";

import { useCallback, useEffect, useState } from "react";

export type AsyncState<T> =
  | { status: "loading"; retry: () => void }
  | { status: "error"; error: Error; retry: () => void }
  | { status: "success"; data: T; retry: () => void };

/**
 * Runs `load` and reports loading / error / success.
 * `key` must change whenever the inputs of `load` change (it triggers a reload).
 */
export function useAsync<T>(load: () => Promise<T>, key: string): AsyncState<T> {
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${key}#${attempt}`;
  const [settled, setSettled] = useState<{
    key: string;
    data?: T;
    error?: Error;
  } | null>(null);

  useEffect(() => {
    let active = true;
    load().then(
      (data) => active && setSettled({ key: requestKey, data }),
      (error) =>
        active &&
        setSettled({
          key: requestKey,
          error: error instanceof Error ? error : new Error(String(error)),
        }),
    );
    return () => {
      active = false;
    };
    // `requestKey` already encodes every input of `load`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (!settled || settled.key !== requestKey) return { status: "loading", retry };
  if (settled.error) return { status: "error", error: settled.error, retry };
  return { status: "success", data: settled.data as T, retry };
}