// @vitest-environment node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test, expect } from 'vitest';
import { compile, compileString } from 'sass-embedded';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const UI_SRC = path.resolve(HERE, '../../../../../../../packages/ui/src');
const loadPaths = [UI_SRC, path.join(UI_SRC, 'tokens')];

/**
 * The marketplace's card is drawn for a light page. The account's dark
 * theme must not reach into it, or its price disappears on white.
 */
describe('FavoritesGrid', () => {
  test('gives its cards the palette of the public pages, every color of it', () => {
    const names = compileString(
      "@use 'sass:map'; @use 'tokens/theme' as theme; a { b: map.keys(theme.$roles); }",
      { loadPaths },
    )
      .css.match(/b: ([^;]+);/)[1]
      .split(', ')
      .map((name) => name.replaceAll('"', ''));
    const { css } = compile(path.join(HERE, 'FavoritesGrid.module.scss'), {
      loadPaths,
    });
    expect(names.length).toBeGreaterThan(10);
    names.forEach((name) => expect(css).toContain(`--ds-${name}: initial;`));
  });
});
