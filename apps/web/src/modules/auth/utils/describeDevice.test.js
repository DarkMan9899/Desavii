import { describe, test, expect } from 'vitest';
import { describeDevice } from './describeDevice.js';

const CHROMIUM = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0';

describe('describeDevice', () => {
  test.each([
    [`(Windows NT 10.0) ${CHROMIUM} Safari/537.36`, 'Chrome', 'Windows'],
    [
      `(Windows NT 10.0) ${CHROMIUM} Safari/537.36 Edg/140.0`,
      'Edge',
      'Windows',
    ],
    [`(X11; Linux x86_64) ${CHROMIUM} Safari/537.36 OPR/1.0`, 'Opera', 'Linux'],
    [
      `(Linux; Android 15) ${CHROMIUM} SamsungBrowser/28.0`,
      'Samsung Internet',
      'Android',
    ],
    ['(iPhone; like Mac OS X) CriOS/140 Safari/604.1', 'Chrome', 'iPhone'],
    ['(Macintosh; Mac OS X 15) Version/18 Safari/605.1', 'Safari', 'macOS'],
    ['(X11; Linux) Gecko/20100101 Firefox/140.0', 'Firefox', 'Linux'],
  ])('%s', (userAgent, browser, system) => {
    expect(describeDevice(userAgent)).toEqual({ browser, system });
  });

  test.each([null, undefined, '', 'web', 'curl/8.0'])(
    'does not guess: %s',
    (userAgent) => expect(describeDevice(userAgent)).toBeNull(),
  );
});
