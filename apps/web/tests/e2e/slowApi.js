/**
 * A local forwarder that passes requests to the API and holds each answer
 * back: the API has already acted while the page is still waiting, as on a
 * slow connection. Delaying the answer in `page.route` cannot stand in for
 * it, because such an answer never reaches a browser whose page was left.
 */

import http from 'node:http';

const LOOPBACK = '127.0.0.1';
const API_PORT = 4000;

/**
 * `firstAnswer` settles when the API has answered the first request, which is
 * `delayMs` before the page can receive that answer.
 *
 * @returns {Promise<{ origin: string, firstAnswer: Promise<void>, close: () => Promise<void> }>}
 */
export async function startSlowApi(delayMs) {
  let reportAnswer;
  const firstAnswer = new Promise((resolve) => {
    reportAnswer = resolve;
  });
  const server = http.createServer((request, response) => {
    const { method, url: path, headers } = request;
    const upstream = http.request(
      { host: LOOPBACK, port: API_PORT, method, path, headers },
      (answer) => {
        reportAnswer();
        setTimeout(() => {
          response.writeHead(answer.statusCode, answer.headers);
          answer.pipe(response);
        }, delayMs);
      },
    );
    upstream.on('error', () => response.destroy());
    request.pipe(upstream);
  });
  await new Promise((resolve) => {
    server.listen(0, LOOPBACK, resolve);
  });
  return {
    origin: `http://localhost:${server.address().port}`,
    firstAnswer,
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}
