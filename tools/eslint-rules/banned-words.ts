const bannedWord = /\bhelpers?\b/gi;
const allowedPackageNames = new RegExp(
  `@babel/helper-[\\w-]*|@swc/helpers\\b`,
  'gi',
);

/**
 * The whole-word uses of the banned word in one line, outside code spans and the allowed npm package names.
 * shortcut: a code span or template literal that spans lines counts as prose on its inner lines; track spans across
 * lines if one ever hides or flags a use.
 */
export function bannedWordUses(line: string): string[] {
  return line
    .split('`')
    .filter((_, index) => index % 2 === 0)
    .flatMap((prose) => [
      // Stryker disable next-line StringLiteral: each name starts with @ and ends before a non-word character, so no replacement joins two pieces into the word
      ...prose.replace(allowedPackageNames, '').matchAll(bannedWord),
    ])
    .map(([word]) => word);
}

/** One `<path>:<line>: <text>` finding per line of a file that holds a use of the banned word. */
export function bannedWordFindings(path: string, text: string): string[] {
  return text
    .split('\n')
    .flatMap((line, index) =>
      bannedWordUses(line).length > 0 ? [`${path}:${index + 1}: ${line}`] : [],
    );
}
