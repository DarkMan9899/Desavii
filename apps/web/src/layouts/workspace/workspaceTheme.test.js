// @vitest-environment node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test, expect, beforeAll } from 'vitest';
import { compileString } from 'sass-embedded';
import contrast, { readRoles } from '../../../tests/contrast.js';

/**
 * WCAG AA of both workspace themes, computed from the compiled stylesheet: text
 * at least 4.5:1 and control borders at least 3:1 on every surface they are
 * used on.
 */
const HERE = path.dirname(fileURLToPath(import.meta.url));
const UI_SRC = path.resolve(HERE, '../../../../../packages/ui/src');
const MIN_TEXT = 4.5;
const MIN_BORDER = 3;
// How strong the tint behind a badge is, unless a theme sets it.
const DEFAULT_TINT = 0.12;

const SURFACES = ['canvas', 'surface', 'surface-raised', 'surface-muted'];
const TEXT = ['text', 'text-muted', 'text-subtle', 'heading', 'accent'];
const STATUS_TEXT = ['success-strong', 'warning-strong', 'danger-strong'];
const TINTED = [
  ['accent', 'accent'],
  ['success-strong', 'success'],
  ['warning-strong', 'warning'],
  ['danger-strong', 'danger'],
];
const BADGE_ROLES = ['accent', 'text-muted', ...STATUS_TEXT];

const SOURCE = `
  @use 'sass:map';
  @use 'tokens/theme' as theme;
  @use 'workspaceTheme';
  :root {
    @each $role, $value in theme.$roles {
      --ds-#{$role}: #{theme.channels($value)};
    }
  }
`;

const blockOf = (css, selector) => {
  const start = css.lastIndexOf(selector);
  return css.slice(start, css.indexOf('}', start));
};

const tint = (color, surface, share) =>
  color.map((channel, index) => channel * share + surface[index] * (1 - share));

describe.each(['light', 'dark'])('the %s workspace theme', (theme) => {
  let roles;
  let badgeTint;

  beforeAll(() => {
    const { css } = compileString(SOURCE, {
      loadPaths: [HERE, UI_SRC, path.join(UI_SRC, 'tokens')],
    });
    const palette = readRoles(blockOf(css, ':root {'));
    const block = blockOf(css, `[data-workspace-theme=${theme}]`);
    const own = readRoles(block);
    badgeTint = Number(
      block.match(/--ds-badge-tint: ([\d.]+)/)?.[1] ?? DEFAULT_TINT,
    );
    roles = { ...palette, ...own };
    expect(Object.keys(own).length).toBeGreaterThan(0);
  });

  const failures = (pairs, minimum) =>
    pairs
      .map(([name, front, back]) => [name, contrast(front, back)])
      .filter(([, ratio]) => ratio < minimum)
      .map(([name, ratio]) => `${name}: ${ratio.toFixed(2)}`);

  test('text is readable on every surface', () => {
    const pairs = SURFACES.flatMap((surface) =>
      [...TEXT, ...STATUS_TEXT].map((role) => [
        `${role} on ${surface}`,
        roles[role],
        roles[surface],
      ]),
    );
    expect(failures(pairs, MIN_TEXT)).toEqual([]);
  });

  test('status text is readable on its own tint', () => {
    const pairs = TINTED.map(([role, tintRole]) => [
      `${role} on the tint of ${tintRole}`,
      roles[role],
      tint(roles[tintRole], roles.surface, DEFAULT_TINT),
    ]);
    expect(failures(pairs, MIN_TEXT)).toEqual([]);
  });

  test('a badge is readable on every surface, a row under the pointer included', () => {
    const pairs = SURFACES.flatMap((surface) =>
      BADGE_ROLES.map((role) => [
        `${role} badge on ${surface}`,
        roles[role],
        tint(roles[role], roles[surface], badgeTint),
      ]),
    );
    expect(failures(pairs, MIN_TEXT)).toEqual([]);
  });

  test('the edge of a control is visible', () => {
    const pairs = ['surface', 'surface-raised'].map((surface) => [
      `control-border on ${surface}`,
      roles['control-border'],
      roles[surface],
    ]);
    expect(failures(pairs, MIN_BORDER)).toEqual([]);
  });
});
