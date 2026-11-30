import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';

import {
  muirSirynPlaywrightArmDeadline,
  muirSirynPlaywrightAssertionTimeoutWarning,
  muirSirynPlaywrightConfigRetries,
  muirSirynPlaywrightConfigTimeouts,
  muirSirynPlaywrightDefaultExpectTimeoutMs,
  muirSirynPlaywrightMinTestTimeoutMs,
  muirSirynPlaywrightMutantRunBudget,
  muirSirynPlaywrightRunStartMs,
  muirSirynPlaywrightStopHeadroomMs,
  muirSirynPlaywrightStopRetryMs,
  muirSirynPlaywrightTimeoutReason,
} from '../src/timeouts.ts';

const uncapped = { testTimeoutCap: Infinity, expectTimeout: 1000 };

it('the config cap is the largest project timeout, and Infinity when a project has none', () => {
  assert.equal(
    muirSirynPlaywrightConfigTimeouts([
      { project: { timeout: 30_000 } },
      { project: { timeout: 10_000 } },
    ]).testTimeoutCap,
    30_000,
  );
  assert.equal(
    muirSirynPlaywrightConfigTimeouts([
      { project: { timeout: 30_000 } },
      { project: { timeout: 0 } },
    ]).testTimeoutCap,
    Infinity,
  );
  assert.deepEqual(muirSirynPlaywrightConfigTimeouts([]), {
    testTimeoutCap: Infinity,
    expectTimeout: muirSirynPlaywrightDefaultExpectTimeoutMs,
  });
});

it('the expect timeout is the largest over the projects, with Playwright default where unset', () => {
  assert.equal(
    muirSirynPlaywrightConfigTimeouts([
      { expect: { timeout: 1000 }, project: { timeout: 1 } },
      { expect: { timeout: 3000 }, project: { timeout: 1 } },
    ]).expectTimeout,
    3000,
  );
  assert.equal(
    muirSirynPlaywrightConfigTimeouts([
      { expect: { timeout: 1000 }, project: { timeout: 1 } },
      { project: { timeout: 1 } },
    ]).expectTimeout,
    muirSirynPlaywrightDefaultExpectTimeoutMs,
  );
});

it("each project gets its own retries, or the retries option's", () => {
  const projects = [
    { project: { name: 'chromium', retries: 2 } },
    { project: { name: 'firefox', retries: 0 } },
  ];

  assert.deepEqual(
    muirSirynPlaywrightConfigRetries(projects, undefined),
    new Map([
      ['chromium', 2],
      ['firefox', 0],
    ]),
  );
  assert.deepEqual(
    muirSirynPlaywrightConfigRetries(projects, 1),
    new Map([
      ['chromium', 1],
      ['firefox', 1],
    ]),
  );
});

it('projects that share a name must share their retries, unless the retries option sets them all', () => {
  const unnamed = [
    { project: { name: '', retries: 2 } },
    { project: { name: '', retries: 0 } },
  ];

  assert.throws(() => muirSirynPlaywrightConfigRetries(unnamed, undefined), {
    message:
      'The Playwright projects named "" set different retries (2 and 0), and the runner tells projects apart by name. ' +
      'Give them distinct names, or set muirSirynPlaywright.retries.',
  });
  assert.deepEqual(
    muirSirynPlaywrightConfigRetries(unnamed, 1),
    new Map([['', 1]]),
  );
  assert.deepEqual(
    muirSirynPlaywrightConfigRetries(
      [
        { project: { name: '', retries: 1 } },
        { project: { name: '', retries: 1 } },
      ],
      undefined,
    ),
    new Map([['', 1]]),
  );
});

it('the assertion warning fires below the expect timeout plus the run start and stop headroom', () => {
  const config = { testTimeoutCap: Infinity, expectTimeout: 5000 };

  assert.equal(
    muirSirynPlaywrightAssertionTimeoutWarning(config, 10_599, 0),
    'timeoutMS (10599) is below 1 attempt(s) at the Playwright expect timeout (5000) plus 3000 ms to start a worker for each, and 2600 ms to stop the run; killed mutants may be reported as timeouts. Set timeoutMS to at least 10600.',
  );
  assert.equal(
    muirSirynPlaywrightAssertionTimeoutWarning(config, 10_600, 0),
    undefined,
  );
});

it('with retries, the warning asks for every attempt at the expect timeout and a worker start for each', () => {
  const config = { testTimeoutCap: Infinity, expectTimeout: 5000 };

  assert.equal(
    muirSirynPlaywrightAssertionTimeoutWarning(config, 26_599, 2),
    "timeoutMS (26599) is below 3 attempt(s) at the Playwright expect timeout (5000) plus 3000 ms to start a worker for each, and 2600 ms to stop the run; a failed test's retries may not finish, so a flaky test can kill a mutant. Set timeoutMS to at least 26600.",
  );
  assert.equal(
    muirSirynPlaywrightAssertionTimeoutWarning(config, 10_600, 2),
    "timeoutMS (10600) is below 3 attempt(s) at the Playwright expect timeout (5000) plus 3000 ms to start a worker for each, and 2600 ms to stop the run; a failed test's retries may not finish, so a flaky test can kill a mutant. Set timeoutMS to at least 26600.",
  );
  assert.equal(
    muirSirynPlaywrightAssertionTimeoutWarning(config, 10_599, 2),
    "timeoutMS (10599) is below 3 attempt(s) at the Playwright expect timeout (5000) plus 3000 ms to start a worker for each, and 2600 ms to stop the run; killed mutants may be reported as timeouts, and a failed test's retries may not finish, so a flaky test can kill a mutant. Set timeoutMS to at least 26600.",
  );
  assert.equal(
    muirSirynPlaywrightAssertionTimeoutWarning(config, 26_600, 2),
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightAssertionTimeoutWarning(config, 10_600, 0),
    undefined,
  );
});

it('the warning fires exactly when a test would get less than the expect timeout with no Stryker overhead', () => {
  const config = { testTimeoutCap: Infinity, expectTimeout: 7000 };
  const lowest =
    config.expectTimeout +
    muirSirynPlaywrightRunStartMs +
    muirSirynPlaywrightStopHeadroomMs;

  assert.equal(
    muirSirynPlaywrightAssertionTimeoutWarning(config, lowest, 0),
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightMutantRunBudget(lowest, config).testTimeout,
    config.expectTimeout,
  );
  assert.notEqual(
    muirSirynPlaywrightAssertionTimeoutWarning(config, lowest - 1, 0),
    undefined,
  );
  assert.ok(
    (muirSirynPlaywrightMutantRunBudget(lowest - 1, config).testTimeout ??
      Infinity) < config.expectTimeout,
  );
});

it('a mutant run gets the timeout less the headroom as its test timeout, and a deadline', () => {
  assert.deepEqual(muirSirynPlaywrightMutantRunBudget(8000, uncapped), {
    testTimeout: 2400,
    deadlineMs: 5400,
  });
});

it('the test timeout keeps its floor and the config cap', () => {
  assert.equal(
    muirSirynPlaywrightMutantRunBudget(6000, uncapped).testTimeout,
    muirSirynPlaywrightMinTestTimeoutMs,
  );
  assert.equal(
    muirSirynPlaywrightMutantRunBudget(60_000, {
      ...uncapped,
      testTimeoutCap: 10_000,
    }).testTimeout,
    10_000,
  );
});

it('no deadline when it would leave too little time for a test to finish', () => {
  const shortest =
    muirSirynPlaywrightRunStartMs + muirSirynPlaywrightMinTestTimeoutMs;

  assert.equal(
    muirSirynPlaywrightMutantRunBudget(4500, uncapped).deadlineMs,
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightMutantRunBudget(
      shortest + muirSirynPlaywrightStopHeadroomMs - 1,
      uncapped,
    ).deadlineMs,
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightMutantRunBudget(
      shortest + muirSirynPlaywrightStopHeadroomMs,
      uncapped,
    ).deadlineMs,
    shortest,
  );
});

it('the deadline never comes before a test that starts on time hits its own timeout', () => {
  const timeouts = Array.from(
    { length: (60_000 - 4500) / 250 + 1 },
    (_, index) => 4500 + index * 250,
  );

  const early = timeouts.filter((timeout) => {
    const { testTimeout, deadlineMs } = muirSirynPlaywrightMutantRunBudget(
      timeout,
      uncapped,
    );

    return (
      deadlineMs !== undefined &&
      deadlineMs < muirSirynPlaywrightRunStartMs + (testTimeout ?? 0)
    );
  });

  assert.equal(timeouts.at(-1), 60_000);
  assert.deepEqual(early, []);
});

const noTimeout = {
  mutantRun: true,
  killed: false,
  testTimedOut: false,
  stoppedAtDeadline: false,
  coveringTestsPassed: false,
};

it('a kill outranks a per-test timeout, which counts only in a mutant run', () => {
  assert.equal(
    muirSirynPlaywrightTimeoutReason({
      ...noTimeout,
      killed: true,
      testTimedOut: true,
    }),
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightTimeoutReason({ ...noTimeout, testTimedOut: true }),
    'A test hit its timeout',
  );
  assert.equal(
    muirSirynPlaywrightTimeoutReason({
      ...noTimeout,
      mutantRun: false,
      testTimedOut: true,
    }),
    undefined,
  );
  assert.equal(muirSirynPlaywrightTimeoutReason(noTimeout), undefined);
});

it('a deadline stop is a Timeout in either run kind, unless a test killed the mutant', () => {
  const reason =
    "The run reached the runner's deadline before Stryker's timeout";

  assert.equal(
    muirSirynPlaywrightTimeoutReason({ ...noTimeout, stoppedAtDeadline: true }),
    reason,
  );
  assert.equal(
    muirSirynPlaywrightTimeoutReason({
      ...noTimeout,
      mutantRun: false,
      stoppedAtDeadline: true,
    }),
    reason,
  );
  assert.equal(
    muirSirynPlaywrightTimeoutReason({
      ...noTimeout,
      stoppedAtDeadline: true,
      testTimedOut: true,
    }),
    reason,
  );
  assert.equal(
    muirSirynPlaywrightTimeoutReason({
      ...noTimeout,
      stoppedAtDeadline: true,
      killed: true,
    }),
    undefined,
  );
});

it('a mutant run whose covering tests all passed is no Timeout, however the extra tests ended', () => {
  const passed = { ...noTimeout, coveringTestsPassed: true };

  assert.equal(
    muirSirynPlaywrightTimeoutReason({
      ...passed,
      stoppedAtDeadline: true,
      testTimedOut: true,
    }),
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightTimeoutReason({ ...passed, testTimedOut: true }),
    undefined,
  );
});

// A deadline over a fake clock that the mocked timers move.
function armed(t: TestContext, at: number | undefined) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let clock = 0;
  const calls: number[] = [];
  const deadline = muirSirynPlaywrightArmDeadline(
    at,
    () => {
      calls.push(clock);

      return Promise.resolve();
    },
    () => clock,
  );
  const tick = (ms: number) => {
    clock += ms;
    t.mock.timers.tick(ms);
  };

  return { deadline, calls, tick };
}

it('a deadline calls stop when it passes, and not before', (t) => {
  const { deadline, calls, tick } = armed(t, 6000);

  tick(5999);

  assert.deepEqual(calls, []);
  assert.equal(deadline.firedAt, undefined);

  tick(1);

  assert.deepEqual(calls, [6000]);
  assert.equal(deadline.firedAt, 6000);
  deadline.disarm();
});

it('a deadline repeats stop until it is disarmed, since Playwright ignores it during config load', (t) => {
  const { deadline, calls, tick } = armed(t, 1000);

  tick(1000);
  tick(muirSirynPlaywrightStopRetryMs - 1);

  assert.deepEqual(calls, [1000]);

  tick(1);
  tick(muirSirynPlaywrightStopRetryMs);
  deadline.disarm();
  tick(muirSirynPlaywrightStopRetryMs * 10);

  assert.deepEqual(calls, [1000, 1100, 1200]);
});

it('a deadline disarmed before it passes never calls stop', (t) => {
  const { deadline, calls, tick } = armed(t, 1000);

  deadline.disarm();
  tick(5000);

  assert.deepEqual(calls, []);
  assert.equal(deadline.firedAt, undefined);
});

it('no deadline never calls stop', (t) => {
  const { deadline, calls, tick } = armed(t, undefined);

  tick(2 ** 31);

  assert.deepEqual(calls, []);
  assert.equal(deadline.firedAt, undefined);
  deadline.disarm();
});

it('a deadline further off than setTimeout can wait is clamped, not fired at once', (t) => {
  const { deadline, calls, tick } = armed(t, 2 ** 33);

  tick(1);

  assert.deepEqual(calls, []);

  tick(2 ** 31 - 2);

  assert.equal(calls.length, 1);
  deadline.disarm();
});
