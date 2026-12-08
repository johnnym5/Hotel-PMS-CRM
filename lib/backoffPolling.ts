export interface BackoffPollingOptions {
  initialDelayMs?: number;
  maxDelayMs?: number;
  multiplier?: number;
}

export function startBackoffPolling(
  task: () => Promise<unknown>,
  { initialDelayMs = 5_000, maxDelayMs = 30_000, multiplier = 2 }: BackoffPollingOptions = {},
): () => void {
  let stopped = false;
  const maximumDelay = Math.max(1, maxDelayMs);
  let delay = Math.min(maximumDelay, Math.max(1, initialDelayMs));
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = () => {
    if (stopped) return;
    timer = setTimeout(async () => {
      try {
        await task();
        delay = Math.max(1, initialDelayMs);
      } catch {
        delay = Math.min(maximumDelay, delay * multiplier);
      }
      schedule();
    }, delay);
  };

  schedule();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
