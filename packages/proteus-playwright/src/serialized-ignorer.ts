import {
  muirMoiraMutatorsFieldOf,
  muirMoiraMutatorsMemberNameOf,
} from '@muirjs/moira-mutators';
import type { Ignorer } from '@stryker-mutator/api/ignore';

/** A node whose type names a function or a method, such as `ArrowFunctionExpression` or `ObjectMethod`. */
function isFunctionNode(node: unknown): boolean {
  const type = muirMoiraMutatorsFieldOf(node, 'type');

  return typeof type === 'string' && /Function|Method/.test(type);
}

const serializingMethods: readonly unknown[] = [
  'evaluate',
  'evaluateHandle',
  'evaluateAll',
  '$eval',
  '$$eval',
  'addInitScript',
  'waitForFunction',
];

export const muirProteusPlaywrightSerializedIgnorer: Ignorer = {
  shouldIgnore(path) {
    const callee = muirMoiraMutatorsFieldOf(
      muirMoiraMutatorsFieldOf(
        muirMoiraMutatorsFieldOf(path, 'parentPath'),
        'node',
      ),
      'callee',
    );
    const method = muirMoiraMutatorsMemberNameOf(callee);

    if (
      isFunctionNode(muirMoiraMutatorsFieldOf(path, 'node')) &&
      serializingMethods.includes(method)
    ) {
      return `muir-proteus-playwright-serialized: Playwright's ${String(method)} runs this function's source text where Stryker's per-file functions do not exist`;
    }

    return undefined;
  },
};
