/**
 * The browser and system named by a User-Agent string, for the session
 * list. Order matters: most browsers also claim to be Chrome or Safari, and
 * phones also claim to be a desktop system. Names are product names, the
 * same in every language.
 */

const BROWSERS = [
  ['Edge', /Edg(?:A|iOS)?\//],
  ['Opera', /OPR\//],
  ['Yandex Browser', /YaBrowser\//],
  ['Samsung Internet', /SamsungBrowser\//],
  ['Firefox', /Firefox\/|FxiOS\//],
  ['Chrome', /Chrome\/|CriOS\//],
  ['Safari', /Safari\//],
];

const SYSTEMS = [
  ['iPhone', /iPhone/],
  ['iPad', /iPad/],
  ['Android', /Android/],
  ['Windows', /Windows/],
  ['macOS', /Macintosh/],
  ['Linux', /Linux/],
];

function findName(candidates, userAgent) {
  return candidates.find(([, pattern]) => pattern.test(userAgent))?.[0] ?? null;
}

/** @returns {{ browser: string, system: string }|null} `null` when either is unknown */
export function describeDevice(userAgent) {
  const browser = findName(BROWSERS, userAgent ?? '');
  const system = findName(SYSTEMS, userAgent ?? '');
  return browser && system ? { browser, system } : null;
}
