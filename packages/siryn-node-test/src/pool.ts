/**
 * Runs `work` on each item, at most `limit` at once and in order, and returns the results in order. Once a result
 * `stops` the run, no later item starts, and the results end with that one.
 */
export async function muirSirynNodeTestRunInPool<T, TResult>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<TResult>,
  stops: (result: TResult) => boolean,
): Promise<TResult[]> {
  const results: TResult[] = [];
  // The lanes share one iterator, so each item goes to one lane; an array iterator has no `return` for a lane to close.
  const queue = items.entries();
  let end = items.length;
  let failed = false;
  const lane = async () => {
    for (const [index, item] of queue) {
      if (failed || index >= end) {
        return;
      }

      try {
        const result = await work(item);
        results[index] = result;

        if (stops(result)) {
          end = Math.min(end, index + 1);
        }
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };

  const lanes = await Promise.allSettled(Array.from({ length: limit }, lane));
  const rejected = lanes.find((settled) => settled.status === 'rejected');

  if (rejected) {
    throw rejected.reason;
  }

  return results.slice(0, end);
}
