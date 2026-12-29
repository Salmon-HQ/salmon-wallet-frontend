#!/usr/bin/env node
/**
 * Fault proxy for the device suites — stands between the app and the Salmon
 * backend so a flow can make one request fail on purpose and assert what the
 * screen says about it.
 *
 * A failure notice ("could not load", "may be out of date") is unreachable on
 * a healthy backend, so without this no flow can prove it. The app is not
 * changed: the dev build is pointed here (EXPO_PUBLIC_API_PORT) and every
 * request without a matching rule goes to the backend untouched.
 *
 *   FAULT_PROXY_UPSTREAM=http://127.0.0.1:3001 node scripts/e2e-fault-proxy.mjs
 *
 * Rules (replaced as a whole, first match wins, `match` is a substring of the
 * request path and query):
 *   POST   /__faults   [{ "match": "/skr/stake", "status": 503 }]   answer that status
 *                      [{ "match": "/skr/stake", "drop": true }]    cut the connection
 *                      [{ "match": "/skr/stake", "merge": { "usdPrice": null } }]
 *                                              the real answer with these fields on top
 *   DELETE /__faults   no rule: everything passes through
 *
 * Listens on 127.0.0.1 only: it rewrites answers and must not be reachable
 * from the network.
 */
import http from 'node:http';
import { pathToFileURL } from 'node:url';

const HOP_HEADERS = new Set(['host', 'connection', 'content-length', 'accept-encoding']);
const BODY_HEADERS = new Set(['content-encoding', 'content-length', 'transfer-encoding']);

const readBody = async (stream) => {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
};

export function createFaultProxy(upstream) {
  let rules = [];

  return http.createServer(async (req, res) => {
    try {
      const body = await readBody(req);

      if (req.url === '/__faults') {
        rules = req.method === 'DELETE' ? [] : JSON.parse(body.toString() || '[]');
        res.writeHead(204).end();
        return;
      }

      const rule = rules.find((candidate) => req.url.includes(candidate.match));
      if (rule?.drop) return void req.socket.destroy();
      if (rule?.status) {
        res.writeHead(rule.status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'fault_injected', error_description: rule.match }));
        return;
      }

      const headers = Object.fromEntries(
        Object.entries(req.headers).filter(([name]) => !HOP_HEADERS.has(name))
      );
      // The backend's address may carry a path (a stage name): the request path goes after it.
      const answer = await fetch(upstream.replace(/\/$/, '') + req.url, {
        method: req.method,
        headers,
        body: body.length ? body : undefined,
      });
      let payload = Buffer.from(await answer.arrayBuffer());
      if (rule?.merge) {
        payload = Buffer.from(JSON.stringify({ ...JSON.parse(payload.toString()), ...rule.merge }));
      }
      res.writeHead(
        answer.status,
        Object.fromEntries([...answer.headers].filter(([name]) => !BODY_HEADERS.has(name)))
      );
      res.end(payload);
    } catch (error) {
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'fault_proxy_error', error_description: error.message }));
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const upstream = process.env.FAULT_PROXY_UPSTREAM || 'http://127.0.0.1:3001';
  const port = Number(process.env.FAULT_PROXY_PORT || 3101);
  createFaultProxy(upstream).listen(port, '127.0.0.1', () =>
    console.log(`fault proxy on http://127.0.0.1:${port} → ${upstream}`)
  );
}
