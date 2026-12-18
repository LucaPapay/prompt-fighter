import timers from "node:timers/promises";
import { APICallError } from "ai";

// Retry the whole operation, including streamed output validation. SDK retries
// are disabled so a broken stream cannot multiply the number of paid calls.
export async function requestModel<T>(
  roomSignal: AbortSignal,
  timeoutMs: number,
  run: (signal: AbortSignal, retry: boolean) => Promise<T>,
  onPause?: (seconds: number) => void,
): Promise<T> {
  async function attempt(retry: boolean) {
    roomSignal.throwIfAborted();
    const signal = AbortSignal.any([roomSignal, AbortSignal.timeout(timeoutMs)]);
    const stopped = Promise.withResolvers<never>();
    const onAbort = () => stopped.reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    try {
      // A stalled provider may never resolve the stream, even after abort.
      return await Promise.race([run(signal, retry), stopped.promise]);
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
  }

  let pauseSeconds = 15;
  for (let attemptNumber = 0; ; attemptNumber++) {
    try {
      return await attempt(attemptNumber > 0);
    } catch (error) {
      roomSignal.throwIfAborted();
      const permanent = APICallError.isInstance(error) && !error.isRetryable;
      if (attemptNumber === 0 && !permanent) {
        await timers.setTimeout(500, undefined, { signal: roomSignal });
        continue;
      }
      if (!onPause) throw error;
      // Only the jury waits for recovery. Keep the same anonymous pair.
      onPause(pauseSeconds);
      await timers.setTimeout(pauseSeconds * 1000, undefined, { signal: roomSignal });
      pauseSeconds = Math.min(300, pauseSeconds * 2);
    }
  }
}
