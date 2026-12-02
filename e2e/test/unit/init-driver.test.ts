import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { muirInitKeys } from '../../src/init-driver.ts';

const down = '\u001b[B';
const runnerPrompt = 'Which test runner do you want to use?';

describe('initKeys', () => {
  it('sends nothing until the prompt shows', () => {
    assert.equal(
      muirInitKeys('? Are you using one of these frameworks?', {
        prompt: runnerPrompt,
        select: 'vitest',
      }),
      undefined,
    );
  });

  it('moves down while the cursor is on another choice', () => {
    assert.equal(
      muirInitKeys(
        `? ${runnerPrompt}\n\u001b[36m❯ vitest\u001b[39m\n  @muirsiryn/nodetest`,
        {
          prompt: runnerPrompt,
          select: '@muirsiryn/nodetest',
        },
      ),
      down,
    );
  });

  it('enters once the last drawn cursor is on the choice', () => {
    assert.equal(
      muirInitKeys(
        `? ${runnerPrompt}\n❯ vitest\n  @muirsiryn/nodetest\n? ${runnerPrompt}\n  vitest\n❯ @muirsiryn/nodetest`,
        {
          prompt: runnerPrompt,
          select: '@muirsiryn/nodetest',
        },
      ),
      '\r',
    );
  });

  it('reads a choice that escape sequences split', () => {
    assert.equal(
      muirInitKeys(`? ${runnerPrompt}\n❯ @muirsiryn/\u001b[1;36mnodetest`, {
        prompt: runnerPrompt,
        select: '@muirsiryn/nodetest',
      }),
      '\r',
    );
  });

  it('enters once the cursor redrawn below the prompt is on the choice', () => {
    assert.equal(
      muirInitKeys(
        `? ${runnerPrompt}\n❯ vitest\n  @muirsiryn/nodetest\n  vitest\n❯ @muirsiryn/nodetest`,
        {
          prompt: runnerPrompt,
          select: '@muirsiryn/nodetest',
        },
      ),
      '\r',
    );
  });

  it('reads no cursor drawn before the prompt', () => {
    assert.equal(
      muirInitKeys(`? Pick one\n❯ @muirsiryn/nodetest\n? ${runnerPrompt}`, {
        prompt: runnerPrompt,
        select: '@muirsiryn/nodetest',
      }),
      down,
    );
  });

  it('enters at a prompt that takes the default', () => {
    assert.equal(
      muirInitKeys('? Which reporter(s) do you want to use?\n❯◉ html', {
        prompt: 'Which reporter(s)',
        enter: true,
      }),
      '\r',
    );
  });
});
