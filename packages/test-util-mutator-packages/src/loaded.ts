/**
 * Awaits `work` that a test file runs while it loads, and gives a function that returns its result, or throws its
 * error, in each test that calls it. An error then fails those tests, where a mutant that causes it counts as killed,
 * instead of the whole file, where Stryker reports a runtime error.
 */
export async function muirLoaded<T>(work: Promise<T>): Promise<() => T> {
  const [outcome] = await Promise.allSettled([work]);

  return () => {
    if (outcome.status === 'rejected') {
      throw outcome.reason;
    }

    return outcome.value;
  };
}
