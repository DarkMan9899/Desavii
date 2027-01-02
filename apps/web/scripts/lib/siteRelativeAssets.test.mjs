import { describe, test, expect } from 'vitest';
import { toSiteRelativeAssets } from './siteRelativeAssets.mjs';

const SERVER_ORIGIN = 'http://localhost:5175';

describe('toSiteRelativeAssets', () => {
  test('styles and scripts the page added while it ran lose the temporary address', () => {
    const html = [
      `<link rel="stylesheet" crossorigin="" href="${SERVER_ORIGIN}/assets/Card-a1.css">`,
      `<link rel="modulepreload" as="script" crossorigin="" href="${SERVER_ORIGIN}/assets/Page-b2.js">`,
      `<script type="module" src="${SERVER_ORIGIN}/assets/index-c3.js"></script>`,
    ].join('');

    expect(toSiteRelativeAssets(html, SERVER_ORIGIN)).toBe(
      [
        '<link rel="stylesheet" crossorigin="" href="/assets/Card-a1.css">',
        '<link rel="modulepreload" as="script" crossorigin="" href="/assets/Page-b2.js">',
        '<script type="module" src="/assets/index-c3.js"></script>',
      ].join(''),
    );
  });

  test('works for whatever port the server was given', () => {
    expect(
      toSiteRelativeAssets(
        '<link href="http://localhost:6001/assets/a.css">',
        'http://localhost:6001',
      ),
    ).toBe('<link href="/assets/a.css">');
  });

  test('addresses search engines read stay absolute', () => {
    const html = [
      `<link rel="canonical" href="${SERVER_ORIGIN}/en/about">`,
      `<link rel="alternate" hreflang="hy" href="${SERVER_ORIGIN}/hy/about">`,
      `<meta property="og:url" content="${SERVER_ORIGIN}/en/about">`,
      '<meta property="og:image" content="https://desavii.com/brand/og.png">',
    ].join('');

    expect(toSiteRelativeAssets(html, SERVER_ORIGIN)).toBe(html);
  });

  test('assets that are relative already or on another host stay as they are', () => {
    const html =
      '<script src="/assets/index.js"></script><img src="https://cdn.example.com/assets/a.png">';

    expect(toSiteRelativeAssets(html, SERVER_ORIGIN)).toBe(html);
  });
});
