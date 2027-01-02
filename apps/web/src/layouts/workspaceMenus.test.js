// @vitest-environment node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test, expect } from 'vitest';
import { compile } from 'sass-embedded';
import contrast, { readRoles } from '../../tests/contrast.js';

/**
 * WCAG AA inside the menus of the Employee, the Manager and the Moderator
 * Workspace, computed from their compiled stylesheets: each gives the color roles
 * values of its own, which the test of the workspace themes does not see.
 */
const HERE = path.dirname(fileURLToPath(import.meta.url));
const UI_SRC = path.resolve(HERE, '../../../../packages/ui/src');
const MIN_TEXT = 4.5;
const ACTIVE = /a\[aria-current=page\]:hover \{([^}]*)\}/g;

/** The color a block declares, which Sass writes as `#rrggbb` or `rgb()`. */
function declared(block, property) {
  const [, value] = block.match(new RegExp(`(?:^|\\s)${property}: ([^;]+);`));
  return value.startsWith('#')
    ? value.match(/[\da-f]{2}/gi).map((channel) => parseInt(channel, 16))
    : value.match(/[\d.]+/g).map(Number);
}

describe.each(['Employee', 'Manager', 'Moderator'])(
  'the %s menu',
  (workspace) => {
    const { css } = compile(path.join(HERE, `${workspace}Layout.module.scss`), {
      loadPaths: [UI_SRC, path.join(UI_SRC, 'tokens')],
    });
    const [light, dark] = css.split(':global(:root').map(readRoles);

    test.each([
      ['light', light],
      ['dark', dark],
    ])('its text is readable in the %s theme', (_, roles) => {
      ['surface', 'surface-muted'].forEach((surface) =>
        ['text', 'text-muted'].forEach((text) =>
          expect(
            contrast(roles[text], roles[surface]),
            `${text} on ${surface}`,
          ).toBeGreaterThanOrEqual(MIN_TEXT),
        ),
      );
    });

    test('the open section is readable, under the pointer too', () => {
      const blocks = [...css.matchAll(ACTIVE)].map(([, block]) => block);
      expect(blocks).not.toHaveLength(0);
      blocks.forEach((block) =>
        expect(
          contrast(
            declared(block, 'color'),
            declared(block, 'background-color'),
          ),
          block,
        ).toBeGreaterThanOrEqual(MIN_TEXT),
      );
    });
  },
);
