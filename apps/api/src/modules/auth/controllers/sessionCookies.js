/**
 * The web client's session cookies and request context, shared by the Auth
 * module's controllers (split out of `authController.js` in Phase 1.8).
 *
 * The refresh-token cookie (`FRONTEND_ARCHITECTURE.md` §34.1) is set and
 * cleared here, never in a Service — cookies are an HTTP concern.
 *
 * `X-Client: web` marks a request from the browser app (sent by apps/web's
 * Axios instance).
 *
 * Alongside the httpOnly `refresh_token` cookie goes a plain `session_hint`
 * cookie that says only that a session may exist. JavaScript cannot see the
 * httpOnly one (XSS protection), so without the hint every page load of a
 * signed-out visitor would send a refresh request that must fail.
 */

import { decodeToken } from '../../../core/domain/tokenService.js';
import readRequestLocale from '../../../middleware/requestLocale.js';

const REFRESH_COOKIE_NAME = 'refresh_token';
const SESSION_HINT_COOKIE_NAME = 'session_hint';
const MS_PER_SECOND = 1000;

function isWebClient(req) {
  return req.headers['x-client'] === 'web';
}

export function buildContext(req) {
  return {
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    deviceLabel: req.headers['x-client'] || req.headers['user-agent'] || null,
    requestId: req.requestId,
    locale: readRequestLocale(req),
  };
}

/** Context of a request that opens a session: names the one its cookie still holds. */
export function buildSignInContext(req) {
  return {
    ...buildContext(req),
    previousRefreshToken: isWebClient(req)
      ? (req.cookies?.[REFRESH_COOKIE_NAME] ?? null)
      : null,
  };
}

export function setRefreshCookie(req, res, refreshToken) {
  if (!isWebClient(req)) return;
  const { exp } = decodeToken(refreshToken);
  const expires = new Date(exp * MS_PER_SECOND);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    expires,
  });
  res.cookie(SESSION_HINT_COOKIE_NAME, '1', {
    httpOnly: false,
    secure: true,
    sameSite: 'strict',
    expires,
  });
}

export function clearSessionCookies(req, res) {
  if (!isWebClient(req)) return;
  res.clearCookie(REFRESH_COOKIE_NAME);
  res.clearCookie(SESSION_HINT_COOKIE_NAME);
}

export function readRefreshToken(req) {
  return req.body?.refresh_token || req.cookies?.[REFRESH_COOKIE_NAME] || null;
}
