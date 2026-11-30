// The muir-shadowcat-react-styling ignorer, through StrykerJS's own instrumenter with only its built-in mutators.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  muirAssertEveryOutcome,
  muirIgnorerOutcomes,
  muirValidateOptions,
} from '@muirjs/test-util-ignorer-packages';

import { strykerValidationSchema } from '../src/index.ts';
import {
  muirShadowcatReactStylingSchema,
  muirShadowcatReactStylingIgnorer,
} from '../src/styling-ignorer.ts';

const classReason =
  'muir-shadowcat-react-styling: class names only style the element; DOM tests do not observe them';
const styleReason =
  'muir-shadowcat-react-styling: inline styles only style the element; DOM tests do not observe them';
const builderReason =
  'muir-shadowcat-react-styling: class-name builder call; DOM tests do not observe class names';

const outcomes = (code: string, options: object = {}) =>
  muirIgnorerOutcomes(muirShadowcatReactStylingIgnorer(options), code);
/** A test that asserts every mutant of `code` has `outcome`. */
const everyOutcome =
  (code: string, outcome: string, options: object = {}) =>
  () =>
    muirAssertEveryOutcome(
      muirShadowcatReactStylingIgnorer(options),
      code,
      outcome,
    );

describe('muir-shadowcat-react-styling', () => {
  it(
    'ignores every mutant in a className expression, with the class reason',
    everyOutcome(
      "export const a = <a className={cn('a', on && 'b')} />;",
      classReason,
    ),
  );

  ['class', 'containerClassName'].forEach((name) => {
    it(
      `ignores every mutant in a ${name} expression`,
      everyOutcome(
        `export const a = <a ${name}={on ? 'a' : 'b'} />;`,
        classReason,
      ),
    );
  });

  it(
    'ignores a NavLink className callback, the arrow and the classes it picks',
    everyOutcome(
      "export const a = <NavLink className={({ isActive }) => cn('p-2', isActive && 'bg-accent')} />;",
      classReason,
    ),
  );

  it('keeps the mutants of a handler beside the className', async () => {
    assert.deepEqual(
      await outcomes(
        "export const a = <a className={on ? 'a' : 'b'} onClick={() => go(true)} />;",
      ),
      [classReason, classReason, 'placed', 'placed'],
    );
  });

  [
    'hidden',
    'invisible',
    'collapse',
    'sr-only',
    'not-sr-only',
    'd-none',
    'visually-hidden',
    'is-hidden',
    'md:hidden',
    'peer-invalid:hidden',
    '!hidden',
    'md:!hidden',
    'hidden!',
  ].forEach((token) => {
    it(
      `keeps the mutants of a className that can add the visibility class ${token}`,
      everyOutcome(
        `export const a = <a className={on ? 'p-2 block' : 'p-2 ${token}'} />;`,
        'placed',
      ),
    );
  });

  it(
    'finds a visibility class in a template literal',
    everyOutcome(
      "export const a = <a className={`p-2 ${on ? 'x' : 'y'} hidden`} />;",
      'placed',
    ),
  );

  it(
    'finds a visibility class in an object key of a class builder',
    everyOutcome(
      "export const a = <a className={cn('p-2', { hidden: !open, 'sr-only': on })} />;",
      'placed',
    ),
  );

  ['{ hidden: !open }', '{ hidden() { return open; } }'].forEach((value) => {
    it(
      `finds a visibility class in the identifier key of ${value} when no string holds it`,
      everyOutcome(
        `export const a = <a className={cn('p-2', ${value})} />;`,
        'placed',
      ),
    );
  });

  it(
    'ignores a class builder whose only visibility word is a computed key',
    everyOutcome(
      "export const a = <a className={cn('p-2', { [hidden]: on })} />;",
      classReason,
    ),
  );

  it(
    'ignores a className whose only visibility word is in a comment',
    everyOutcome(
      "export const a = <a className={on ? 'p-2' /* hidden */ : 'm-2'} />;",
      classReason,
    ),
  );

  [
    'overflow-hidden',
    'hiddenish',
    'hidden-x',
    'md:overflow-hidden',
    'hid!den',
  ].forEach((token) => {
    it(
      `ignores a className whose only near match is ${token}`,
      everyOutcome(
        `export const a = <a className={on ? 'p-2' : '${token}'} />;`,
        classReason,
      ),
    );
  });

  it('keeps the mutants of a className with a visibility class from visibilityClasses, also as a variant', async () => {
    const options = {
      muirShadowcatReactStyling: { visibilityClasses: ['closed'] },
    };
    const outcomeSet = async (code: string) =>
      new Set(await outcomes(code, options));

    assert.deepEqual(
      [
        await outcomeSet(
          "export const a = <a className={on ? 'p-2' : 'closed'} />;",
        ),
        await outcomeSet(
          "export const a = <a className={on ? 'p-2' : 'max-md:closed'} />;",
        ),
        await outcomeSet(
          "export const a = <a className={on ? 'p-2' : 'hidden'} />;",
        ),
      ],
      [new Set(['placed']), new Set(['placed']), new Set(['placed'])],
    );
  });

  it(
    'ignores a class the default list lacks when visibilityClasses does not name it',
    everyOutcome(
      "export const a = <a className={on ? 'p-2' : 'closed'} />;",
      classReason,
    ),
  );

  it(
    'ignores a className that holds none of the visibilityClasses',
    everyOutcome(
      "export const a = <a className={on ? 'p-2' : 'm-2'} />;",
      classReason,
      { muirShadowcatReactStyling: { visibilityClasses: ['was', 'here'] } },
    ),
  );

  [
    'cn',
    'clsx',
    'classnames',
    'classNames',
    'cx',
    'twMerge',
    'cva',
    'tv',
  ].forEach((callee) => {
    it(
      `ignores every mutant in a ${callee} call outside an attribute, with the builder reason`,
      everyOutcome(
        `export const c = ${callee}('p-2', on && 'bg-accent');`,
        builderReason,
      ),
    );
  });

  it(
    'keeps the mutants of a class builder call that can add a visibility class',
    everyOutcome(
      "export const c = cn('p-2', on && 'max-md:hidden');",
      'placed',
    ),
  );

  ['format', 'lib.cn', 'cn.call', 'new cn'].forEach((callee) => {
    it(
      `keeps the mutants of a ${callee} call`,
      everyOutcome(
        `export const c = ${callee}('p-2', on && 'bg-accent');`,
        'placed',
      ),
    );
  });

  it(
    'keeps the mutants of a class builder call inside a className that can add a visibility class',
    everyOutcome(
      "export const a = <a className={on ? 'hidden' : cn('p-2', b && 'm-2')} />;",
      'placed',
    ),
  );

  [
    "export const buttonClassName = 'p-2 m-2';",
    'export const sizeClasses = `p-${size} m-2`;',
    "export const variantClasses = { primary: 'bg-blue', ghost: 'bg-none' };",
  ].forEach((code) => {
    it(
      `ignores every mutant of a class variable: ${code}`,
      everyOutcome(code, classReason),
    );
  });

  [
    "export const label = 'p-2 m-2';",
    "export const buttonClassName = pick('p-2', 'm-2');",
    "export const toggleClasses = { open: 'block', closed: 'hidden' };",
  ].forEach((code) => {
    it(`keeps the mutants of ${code}`, everyOutcome(code, 'placed'));
  });

  it(
    'ignores every mutant in a style object of paint-only keys',
    everyOutcome(
      "export const a = <a style={{ color: on ? 'red' : 'blue', 'background-color': `#${hex}`, boxShadow: on ? 'none' : 'x' }} />;",
      styleReason,
    ),
  );

  [
    'color',
    'background',
    'backgroundColor',
    'backgroundImage',
    'borderColor',
    'borderTopColor',
    'borderRightColor',
    'borderBottomColor',
    'borderLeftColor',
    'borderRadius',
    'outlineColor',
    'boxShadow',
    'textShadow',
    'textDecorationColor',
    'accentColor',
    'caretColor',
    'cursor',
    'fill',
    'stroke',
    "'border-radius'",
  ].forEach((key) => {
    it(
      `ignores the mutants of a style object with only the paint key ${key}`,
      everyOutcome(
        `export const a = <a style={{ ${key}: on ? 'a' : 'b' }} />;`,
        styleReason,
      ),
    );
  });

  it(
    'ignores a style object whose only hidden word is in a value',
    everyOutcome(
      "export const a = <a style={{ color: on ? 'hidden' : 'blue' }} />;",
      styleReason,
    ),
  );

  [
    'display',
    'visibility',
    'width',
    'height',
    'transform',
    'position',
    'opacity',
    'border',
    'padding',
    'paddingTop',
    'margin',
    'gap',
    'fontSize',
    'zIndex',
    "'pointer-events'",
    "'animation-delay'",
    "'maxHeight'",
  ].forEach((key) => {
    it(
      `keeps the mutants of a style object with the key ${key}`,
      everyOutcome(
        `export const a = <a style={{ color: on ? 'red' : 'blue', ${key}: on ? 'a' : 'b' }} />;`,
        'placed',
      ),
    );
  });

  (
    [
      ['a spread', "{{ ...base, color: on ? 'red' : 'blue' }}"],
      ['a computed key', "{{ [prop]: on ? 'red' : 'blue' }}"],
      [
        'a computed key named like a paint key',
        "{{ [color]: on ? 'red' : 'blue' }}",
      ],
      [
        'a value that is not an object literal',
        "{styleOf(on ? 'red' : 'blue')}",
      ],
      ['a numeric key', "{{ color: on ? 'red' : 'blue', 0: on ? 'a' : 'b' }}"],
    ] satisfies readonly (readonly [string, string])[]
  ).forEach(([title, value]) => {
    it(
      `keeps the mutants of a style with ${title}`,
      everyOutcome(`export const a = <a style=${value} />;`, 'placed'),
    );
  });

  [
    'closed',
    null,
    {},
    [1],
    [''],
    ['is closed'],
    [' closed'],
    ['closed\t'],
    ['closed', null],
  ].forEach((visibilityClasses) => {
    it(`refuses visibilityClasses ${JSON.stringify(visibilityClasses)} when it is created`, () => {
      assert.throws(
        () =>
          muirShadowcatReactStylingIgnorer({
            muirShadowcatReactStyling: { visibilityClasses },
          }),
        {
          message: `@muirjs/shadowcat-react: muirShadowcatReactStyling.visibilityClasses must be an array of class names, each without whitespace, not ${JSON.stringify(visibilityClasses)}.`,
        },
      );
    });
  });

  [
    {},
    { muirShadowcatReactStyling: {} },
    { muirShadowcatReactStyling: { visibilityClasses: [] } },
  ].forEach((options) => {
    it(`accepts the options ${JSON.stringify(options)}`, () => {
      assert.equal(
        typeof muirShadowcatReactStylingIgnorer(options).shouldIgnore,
        'function',
      );
    });
  });

  it(
    'ignores a className after a Stryker restore comment',
    everyOutcome(
      "// Stryker disable StringLiteral\n// Stryker restore StringLiteral\nexport const a = <a className={on ? 'a' : 'b'} />;",
      classReason,
    ),
  );

  ['data-state', 'classNames', 'classNameFor'].forEach((name) => {
    it(
      `keeps the mutants of a ${name} attribute`,
      everyOutcome(
        `export const a = <a ${name}={on ? 'a' : 'b'} />;`,
        'placed',
      ),
    );
  });

  it(
    'keeps the mutants of an object literal in an attribute other than style',
    everyOutcome(
      "export const a = <a data-style={{ color: on ? 'red' : 'blue' }} />;",
      'placed',
    ),
  );

  it(
    'keeps the mutants of a className whose value is an element, not an expression',
    everyOutcome(
      'export const a = <a className=<b onClick={() => go(true)} /> />;',
      'placed',
    ),
  );
});

describe('the muir-shadowcat-react-styling options schema', () => {
  const unknownOption =
    /^warn Unknown stryker config option "muirShadowcatReactStyling"/;

  it('describes muirShadowcatReactStyling.visibilityClasses as a list of class names', () => {
    assert.deepEqual(muirShadowcatReactStylingSchema, {
      type: 'object',
      additionalProperties: false,
      description: 'Options of the muir-shadowcat-react-styling ignorer.',
      properties: {
        visibilityClasses: {
          type: 'array',
          items: { type: 'string', pattern: '^\\S+$' },
          description:
            'Class names that hide an element, added to the built-in ones. muir-shadowcat-react-styling keeps the mutants of ' +
            'a class expression that holds one of them.',
        },
      },
    });
  });

  it('lets core accept muirShadowcatReactStyling without the unknown-option warning it gives when the schema is missing', async () => {
    const options = {
      muirShadowcatReactStyling: { visibilityClasses: ['closed'] },
    };
    const without = await muirValidateOptions(options, []);
    const withSchema = await muirValidateOptions(options, [
      strykerValidationSchema,
    ]);

    assert.equal(without.valid, true);
    assert.ok(without.log.some((line) => unknownOption.test(line)));
    assert.deepEqual(withSchema, { valid: true, log: [] });
  });

  describe('in a @storybook/react-vite story file', () => {
    const story = (meta: string, primary: string) =>
      [
        "import type { Meta, StoryObj } from '@storybook/react-vite';",
        "import { Button } from './button';",
        `const meta = { component: Button${meta} } satisfies Meta<typeof Button>;`,
        'export default meta;',
        `export const Primary: StoryObj<typeof meta> = {${primary}};`,
      ].join('\n');
    // The meta object, the story object or the decorators array, and the arrow function: none is styling.
    const placedOutside = ['placed', 'placed', 'placed'];

    it('ignores every mutant in the className and the paint style of a render function', async () => {
      assert.deepEqual(
        await outcomes(
          story(
            '',
            " render: (args) => <Button {...args} className={on ? 'a' : 'b'} style={{ color: 'red' }} /> ",
          ),
        ),
        [...placedOutside, classReason, classReason, styleReason, styleReason],
      );
    });

    it('ignores every mutant in the className of a decorator', async () => {
      assert.deepEqual(
        await outcomes(
          story(
            ", decorators: [(Story) => <div className={cn('p-4', dark && 'dark')}><Story /></div>]",
            '',
          ),
        ),
        [...placedOutside, ...Array<string>(5).fill(classReason)],
      );
    });

    it('places the mutants of a className in args, which is no JSX attribute', async () => {
      assert.deepEqual(
        await outcomes(story(", args: { className: 'btn' }", '')),
        ['placed', 'placed', 'placed'],
      );
    });
  });

  [
    { visibilityClasses: 'closed' },
    { visibilityClasses: [1] },
    { visibilityClasses: [''] },
    { visibilityClasses: ['is closed'] },
    { classes: ['closed'] },
    [],
    'closed',
  ].forEach((muirShadowcatReactStyling) => {
    it(`lets core refuse muirShadowcatReactStyling ${JSON.stringify(muirShadowcatReactStyling)}`, async () => {
      const { valid, log } = await muirValidateOptions(
        { muirShadowcatReactStyling },
        [strykerValidationSchema],
      );

      assert.equal(valid, false);
      assert.ok(
        log.some(
          (line) =>
            line.startsWith('error') &&
            line.includes('muirShadowcatReactStyling'),
        ),
        log.join('\n'),
      );
    });
  });
});
