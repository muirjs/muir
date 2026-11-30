import {
  muirMoiraStorybookWithoutBinding,
  type MuirMoiraStorybookBindings,
} from './bindings.ts';
import {
  muirMoiraStorybookKeyOf,
  muirMoiraStorybookMemberRoot,
  muirMoiraStorybookUnwrap,
} from './csf-nodes.ts';
import {
  muirMoiraStorybookIsMember,
  muirMoiraStorybookIsObjectLiteral,
  muirMoiraStorybookIsSpreadElement,
  muirMoiraStorybookNameOf,
  type MuirMoiraStorybookNode,
  type MuirMoiraStorybookObjectLiteral,
} from './node-views.ts';
import {
  muirMoiraStorybookPropertyKey,
  muirMoiraStorybookUnknownValue,
  muirMoiraStorybookValuesIn,
  type MuirMoiraStorybookLayerValue,
} from './object-value.ts';

/** The value the last property of exactly `key` gives it, as `shownValue` reads `object`, past any spread or computed key the file does not resolve, which may or may not set it: the object a site is when nothing the file reads replaces it. `undefined` for an object the file does not show, which is no site. */
export function muirMoiraStorybookOwnValue(
  object: MuirMoiraStorybookNode | undefined,
  key: string,
  bindings: MuirMoiraStorybookBindings,
): MuirMoiraStorybookLayerValue {
  return muirMoiraStorybookOwnValueOf(shownObject(object, bindings), key);
}

export function muirMoiraStorybookOwnValueOf(
  layer: MuirMoiraStorybookLayer,
  key: string,
): MuirMoiraStorybookLayerValue {
  return typeof layer === 'object'
    ? muirMoiraStorybookValuesIn(
        layer.lastWinsProperties.filter(
          (property) => muirMoiraStorybookPropertyKey(property) === key,
        ),
        key,
      )[0]
    : layer;
}

/** Every value that `properties`, in source order, give `key`, the one JavaScript keeps first, each spread read as `shownValue` reads it. */
export function muirMoiraStorybookResolvedPropertyValues(
  properties: readonly MuirMoiraStorybookNode[],
  key: string | number,
  bindings: MuirMoiraStorybookBindings,
): readonly MuirMoiraStorybookLayerValue[] {
  return muirMoiraStorybookValuesIn(inLastWinsOrder(properties, bindings), key);
}

class MuirMoiraStorybookResolvedObject {
  readonly #node: MuirMoiraStorybookObjectLiteral;
  readonly #bindings: MuirMoiraStorybookBindings;

  constructor(
    node: MuirMoiraStorybookObjectLiteral,
    bindings: MuirMoiraStorybookBindings,
  ) {
    this.#node = node;
    this.#bindings = bindings;
  }

  get node(): MuirMoiraStorybookObjectLiteral {
    return this.#node;
  }

  get lastWinsProperties(): readonly MuirMoiraStorybookNode[] {
    return inLastWinsOrder(this.#node.properties, this.#bindings);
  }

  layerOf(key: string | number): MuirMoiraStorybookLayer {
    const value = muirMoiraStorybookValuesIn(this.lastWinsProperties, key)[0];

    return typeof value === 'object'
      ? (shownObject(value, this.#bindings) ?? muirMoiraStorybookUnknownValue)
      : value;
  }

  /** What the value the object gives `key` shows, as `shownValue` reads its node; `undefined` when no property may set `key`. */
  shownValueOf(
    key: string | number,
  ): { readonly shown: MuirMoiraStorybookShownValue } | undefined {
    const value = muirMoiraStorybookValuesIn(this.lastWinsProperties, key)[0];

    if (value === undefined) {
      return undefined;
    }

    return {
      shown:
        typeof value === 'object'
          ? muirMoiraStorybookShownValue(value, this.#bindings)
          : value,
    };
  }
}

export type { MuirMoiraStorybookResolvedObject };

export type MuirMoiraStorybookLayer =
  | MuirMoiraStorybookResolvedObject
  | typeof muirMoiraStorybookUnknownValue
  | undefined;

/** What a value node shows, as `muirMoiraStorybookShownValue` reads it. */
export type MuirMoiraStorybookShownValue =
  | MuirMoiraStorybookResolvedObject
  | MuirMoiraStorybookNode
  | typeof muirMoiraStorybookUnknownValue
  | undefined;

export function muirMoiraStorybookIsResolvedObject(
  value: MuirMoiraStorybookShownValue,
): value is MuirMoiraStorybookResolvedObject {
  return value instanceof MuirMoiraStorybookResolvedObject;
}

export function muirMoiraStorybookRootLayer(
  expression: MuirMoiraStorybookNode | undefined,
  owner: unknown,
  written: ReadonlySet<unknown>,
  unchanged: MuirMoiraStorybookBindings,
): MuirMoiraStorybookLayer {
  if (expression === undefined) {
    return undefined;
  }

  return written.has(owner)
    ? muirMoiraStorybookUnknownValue
    : (shownObject(expression, unchanged) ?? muirMoiraStorybookUnknownValue);
}

export function muirMoiraStorybookAsWrittenLayer(
  expression: MuirMoiraStorybookNode | undefined,
  bindings: MuirMoiraStorybookBindings,
): MuirMoiraStorybookLayer {
  return muirMoiraStorybookIsObjectLiteral(expression)
    ? new MuirMoiraStorybookResolvedObject(expression, bindings)
    : undefined;
}

export function muirMoiraStorybookLayerOf(
  layer: MuirMoiraStorybookLayer,
  key: string | number,
): MuirMoiraStorybookLayer {
  return typeof layer === 'object' ? layer.layerOf(key) : layer;
}

export function muirMoiraStorybookValuesOf(
  layer: MuirMoiraStorybookLayer,
  key: string | number,
): readonly MuirMoiraStorybookLayerValue[] {
  if (layer === undefined) {
    return [];
  }

  return layer === muirMoiraStorybookUnknownValue
    ? [muirMoiraStorybookUnknownValue]
    : muirMoiraStorybookValuesIn(layer.lastWinsProperties, key);
}

/**
 * What the value node `node` shows, read through `as const`, `satisfies` and parentheses, a name `bindings` holds, and
 * a member with a static key such as `Base.args`: the object literal it reads, `unknownValue` for a member the file
 * cannot read, `undefined` for a member its object does not give, else the node it ends at, such as a literal, a
 * function or a name `bindings` does not hold. Given `unchangedBindings`, a name the file may change ends there.
 */
export function muirMoiraStorybookShownValue(
  node: MuirMoiraStorybookNode | undefined,
  bindings: MuirMoiraStorybookBindings,
): MuirMoiraStorybookShownValue {
  const current = muirMoiraStorybookUnwrap(node);
  const name = muirMoiraStorybookNameOf(current);

  if (muirMoiraStorybookIsObjectLiteral(current)) {
    return new MuirMoiraStorybookResolvedObject(current, bindings);
  }

  if (name !== undefined) {
    const init = bindings.get(name);

    return init === undefined
      ? current
      : muirMoiraStorybookShownValue(
          init,
          muirMoiraStorybookWithoutBinding(bindings, name),
        );
  }

  if (!muirMoiraStorybookIsMember(current)) {
    return current;
  }

  const key = muirMoiraStorybookKeyOf(current);
  const object = muirMoiraStorybookShownValue(current.object, bindings);
  const value =
    muirMoiraStorybookIsResolvedObject(object) && key !== undefined
      ? muirMoiraStorybookValuesIn(object.lastWinsProperties, key)[0]
      : muirMoiraStorybookUnknownValue;

  // Without the member's root name, a value that names the member again, as in `const A = { b: A.b }`, ends.
  return typeof value === 'object'
    ? muirMoiraStorybookShownValue(
        value,
        muirMoiraStorybookWithoutBinding(
          bindings,
          muirMoiraStorybookNameOf(muirMoiraStorybookMemberRoot(current)),
        ),
      )
    : value;
}

/** The object literal `node` shows, as `shownValue` reads it; `undefined` for one the file does not show. */
function shownObject(
  node: MuirMoiraStorybookNode | undefined,
  bindings: MuirMoiraStorybookBindings,
): MuirMoiraStorybookResolvedObject | undefined {
  const shown = muirMoiraStorybookShownValue(node, bindings);

  return muirMoiraStorybookIsResolvedObject(shown) ? shown : undefined;
}

/** `properties` last-wins first, each spread of an object `shownValue` reads replaced by that object's properties; a spread it does not read stays in place, for `valuesIn` to read as one that may set any key. */
function inLastWinsOrder(
  properties: readonly MuirMoiraStorybookNode[],
  bindings: MuirMoiraStorybookBindings,
): readonly MuirMoiraStorybookNode[] {
  return properties
    .toReversed()
    .flatMap(
      (property) =>
        (muirMoiraStorybookIsSpreadElement(property)
          ? shownObject(property.argument, bindings)
          : undefined
        )?.lastWinsProperties ?? [property],
    );
}
