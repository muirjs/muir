/** One prompt of `npm init stryker`: pick the choice whose line holds `select`, or take the default with Enter. */
export type MuirInitStep =
  | { readonly prompt: string; readonly select: string }
  | { readonly prompt: string; readonly enter: true };

const down = '\u001b[B';
// eslint-disable-next-line no-control-regex -- the escape sequences a terminal prompt draws with
const escapes = /\u001b\[[0-9;?]*[A-Za-z]/g;

/** The keys that answer `step`, given what init printed since the last answer, or none while its prompt has not shown. */
export function muirInitKeys(
  printed: string,
  step: MuirInitStep,
): string | undefined {
  const text = printed.replaceAll(escapes, '');
  const at = text.lastIndexOf(step.prompt);

  if (at === -1) {
    return undefined;
  }

  if ('enter' in step) {
    return '\r';
  }

  const cursor = text
    .slice(at)
    .split(/\r?\n/)
    .filter((line) => line.includes('❯'))
    .at(-1);

  return cursor?.includes(step.select) === true ? '\r' : down;
}
