import {
  muirMoiraStorybookIsComputed,
  muirMoiraStorybookIsNode,
  muirMoiraStorybookIsObjectLiteral,
  muirMoiraStorybookIsObjectMethod,
  muirMoiraStorybookIsObjectProperty,
  muirMoiraStorybookKeyNameOf,
  muirMoiraStorybookKeyNodeOf,
  muirMoiraStorybookNameOf,
  type MuirMoiraStorybookNode,
  type MuirMoiraStorybookObjectLiteral,
} from './node-views.ts';

/** What something the file cannot read gives a key: a spread of an imported object, a computed key, or a value that is not an object literal. */
export const muirMoiraStorybookUnknownValue = 'unknown';

/** What one property, one object or one layer of a story gives a key: `undefined` for nothing, `unknownValue` when something the file cannot read may set it, else the value node. */
export type MuirMoiraStorybookLayerValue =
  | MuirMoiraStorybookNode
  | typeof muirMoiraStorybookUnknownValue
  | undefined;

/** The key of `label: ...`, `'label': ...` or `0: ...`; `undefined` for a computed key or a spread, which only running the file resolves. */
export function muirMoiraStorybookPropertyKey(
  property: unknown,
): string | number | undefined {
  return muirMoiraStorybookIsNode(property) &&
    !muirMoiraStorybookIsComputed(property)
    ? muirMoiraStorybookKeyNameOf(muirMoiraStorybookKeyNodeOf(property))
    : undefined;
}

/** A property that may set `key`: one of that key, or a spread or computed key, which only running the file resolves. */
export function muirMoiraStorybookMaySet(
  property: MuirMoiraStorybookNode,
  key: string | number,
): boolean {
  const name = muirMoiraStorybookPropertyKey(property);

  return name === undefined || String(name) === String(key);
}

/** The values the properties of a last-wins-first list that may set `key` give it: `unknownValue` for a spread or a computed key, a method being its own value. */
export function muirMoiraStorybookValuesIn(
  properties: readonly MuirMoiraStorybookNode[],
  key: string | number,
): readonly MuirMoiraStorybookLayerValue[] {
  return properties
    .filter((property) => muirMoiraStorybookMaySet(property, key))
    .map(
      (property): MuirMoiraStorybookLayerValue =>
        muirMoiraStorybookPropertyKey(property) === undefined
          ? muirMoiraStorybookUnknownValue
          : muirMoiraStorybookPropertyValue(property),
    );
}

/** The value node of a property, a method being its own value; `undefined` for none. */
export function muirMoiraStorybookPropertyValue(
  property: MuirMoiraStorybookNode | undefined,
): MuirMoiraStorybookNode | undefined {
  if (muirMoiraStorybookIsObjectMethod(property)) {
    return property;
  }

  return muirMoiraStorybookIsObjectProperty(property)
    ? property.value
    : undefined;
}

/** The value node the file writes for `key` in an object literal, as Storybook 10.6.5 CsfFile reads a meta or story property: the last property whose key is the identifier `key`, computed or not (`t.isIdentifier(p.key)`), so a string-literal key gives none, whether or not a later spread or computed key may replace it when the file runs. It tells what role a node has, such as test code or a tag list, not which value runs; `valuesOf` reads that, with JavaScript's keys. */
export function muirMoiraStorybookWrittenValue(
  object: MuirMoiraStorybookNode | undefined,
  key: string,
): MuirMoiraStorybookNode | undefined {
  return muirMoiraStorybookIsObjectLiteral(object)
    ? muirMoiraStorybookPropertyValue(
        object.properties.findLast(
          (candidate) =>
            muirMoiraStorybookNameOf(muirMoiraStorybookKeyNodeOf(candidate)) ===
            key,
        ),
      )
    : undefined;
}

/** The value the object literal `object` gives `key` as JavaScript reads it, the last property that may set it winning. */
export function muirMoiraStorybookObjectValue(
  object: MuirMoiraStorybookObjectLiteral,
  key: string | number,
): MuirMoiraStorybookLayerValue {
  return muirMoiraStorybookValuesIn(object.properties.toReversed(), key)[0];
}
