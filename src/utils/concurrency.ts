/**
 * Small concurrency / batching helpers used by large-crop code paths.
 *
 * Large crops (thousands of books) used to fire one network request and one
 * React state update per book, all at once. These helpers cap in-flight work
 * and coalesce UI updates so cost stays flat as crop size grows.
 */

/**
 * Run `worker` over `items` with at most `limit` promises in flight.
 * Resolves with PromiseSettledResult entries in the same order as `items`,
 * matching the shape of `Promise.allSettled(items.map(worker))`.
 */
export async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const lanes = Math.max(1, Math.min(limit, items.length));

  const runLane = async () => {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = {
          status: "fulfilled",
          value: await worker(items[index], index),
        };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  };

  await Promise.all(Array.from({ length: lanes }, runLane));
  return results;
}

/** Default number of concurrent per-book lookups for batch actions. */
export const BATCH_LOOKUP_CONCURRENCY = 10;

/**
 * Throttle a "latest value wins" side effect (e.g. a progress setState).
 * `run(fn)` executes immediately when the interval has elapsed, otherwise it
 * stores `fn` and executes the most recent one when the interval ends.
 * Call `flush()` before a final update so stale queued calls never land after it.
 */
export function createThrottle(intervalMs: number) {
  let last = 0;
  let pending: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const fire = () => {
    timer = null;
    last = Date.now();
    const fn = pending;
    pending = null;
    fn?.();
  };

  return {
    run(fn: () => void) {
      pending = fn;
      const wait = intervalMs - (Date.now() - last);
      if (wait <= 0) {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        fire();
      } else if (!timer) {
        timer = setTimeout(fire, wait);
      }
    },
    /** Execute any queued call now. */
    flush() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (pending) fire();
    },
    /** Drop any queued call. */
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
}

/**
 * Collects per-book patches and applies them in one batched call every
 * `intervalMs`, instead of one reducer dispatch (and full-list re-render) per
 * book. Patches for the same id are shallow-merged, later wins — the same
 * result as applying them one by one.
 */
export function createPatchBuffer<P extends object>(
  apply: (updates: { uniqueId: string; patch: P }[]) => void,
  intervalMs = 250,
) {
  let buffer = new Map<string, P>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (buffer.size === 0) return;
    const batch = buffer;
    buffer = new Map();
    apply(
      Array.from(batch, ([uniqueId, patch]) => ({ uniqueId, patch })),
    );
  };

  return {
    queue(uniqueId: string, patch: P) {
      const existing = buffer.get(uniqueId);
      buffer.set(uniqueId, existing ? { ...existing, ...patch } : patch);
      if (!timer) timer = setTimeout(flush, intervalMs);
    },
    flush,
  };
}
