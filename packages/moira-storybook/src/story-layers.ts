import {
  muirMoiraStorybookWithoutBinding,
  type MuirMoiraStorybookBindings,
} from './bindings.ts';
import {
  muirMoiraStorybookStoryArgument,
  muirMoiraStorybookUnwrap,
} from './csf-nodes.ts';
import {
  muirMoiraStorybookIsMethodCall,
  muirMoiraStorybookNameOf,
  type MuirMoiraStorybookNode,
} from './node-views.ts';
import { muirMoiraStorybookUnknownValue } from './object-value.ts';

export interface MuirMoiraStorybookExtendLevel {
  /** The story's initializer at this level: a `.story()` or `.extend()` call, or a CSF3 story object. */
  readonly init: MuirMoiraStorybookNode | undefined;
  readonly argument: MuirMoiraStorybookNode | undefined;
  readonly owner: unknown;
  readonly bindings: MuirMoiraStorybookBindings;
}

export function muirMoiraStorybookExtendLevels(
  init: MuirMoiraStorybookNode | undefined,
  owner: unknown,
  unchangedBindings: MuirMoiraStorybookBindings,
): readonly [
  MuirMoiraStorybookExtendLevel,
  ...(MuirMoiraStorybookExtendLevel | typeof muirMoiraStorybookUnknownValue)[],
] {
  const call = muirMoiraStorybookUnwrap(init);
  const own = {
    init,
    argument: muirMoiraStorybookStoryArgument(call),
    owner,
    bindings: unchangedBindings,
  };
  const base = muirMoiraStorybookIsMethodCall(call, 'extend')
    ? muirMoiraStorybookNameOf(call.callee.object)
    : undefined;

  if (base === undefined) {
    return [own];
  }

  return unchangedBindings.has(base)
    ? [
        own,
        ...muirMoiraStorybookExtendLevels(
          unchangedBindings.get(base),
          base,
          muirMoiraStorybookWithoutBinding(unchangedBindings, base),
        ),
      ]
    : [own, muirMoiraStorybookUnknownValue];
}
