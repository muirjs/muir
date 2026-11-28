import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { bannedWordFindings, bannedWordUses } from './banned-words.ts';

const tick = '`';

describe('bannedWordUses', () => {
  it('finds the word in prose', () => {
    assert.deepEqual(bannedWordUses(`a helper that reads files`), [`helper`]);
  });

  it('finds the plural and any case', () => {
    assert.deepEqual(bannedWordUses(`Helpers and HELPER`), [
      `Helpers`,
      `HELPER`,
    ]);
  });

  it('finds the word as one part of a hyphenated or dotted name', () => {
    assert.deepEqual(bannedWordUses(`see page-helpers.ts`), [`helpers`]);
  });

  it('finds none in a longer word', () => {
    assert.deepEqual(bannedWordUses(`pageHelpers is helpful`), []);
  });

  it('finds none inside a code span', () => {
    assert.deepEqual(
      bannedWordUses(`the ${tick}syntax-helpers.ts${tick} file`),
      [],
    );
  });

  it('finds the word after a closed code span', () => {
    assert.deepEqual(bannedWordUses(`${tick}a${tick} then a helper`), [
      `helper`,
    ]);
  });

  it('allows the Babel and SWC package names but not the word beside them', () => {
    assert.deepEqual(
      bannedWordUses(`@babel/helper-plugin-utils and @swc/helpers`),
      [],
    );
    assert.deepEqual(bannedWordUses(`@swc/helpers is a helper`), [`helper`]);
  });
});

describe('bannedWordFindings', () => {
  it('names the file, line and text of each line that holds the word', () => {
    assert.deepEqual(
      bannedWordFindings(`a.md`, `fine\nthe helper\nok\nhelpers\n`),
      [`a.md:2: the helper`, `a.md:4: helpers`],
    );
  });

  it('finds nothing in a file without the word', () => {
    assert.deepEqual(
      bannedWordFindings(`a.md`, `fine\n${tick}helper${tick}\n`),
      [],
    );
  });
});
