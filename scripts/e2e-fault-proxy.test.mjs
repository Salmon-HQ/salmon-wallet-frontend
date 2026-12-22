import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { createFaultProxy } from './e2e-fault-proxy.mjs';

const listen = (server) =>
  new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`))
  );

const backend = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ path: req.url, usdPrice: 2, historyAvailable: true }));
});
let proxy;
let url;

before(async () => {
  proxy = createFaultProxy(`${await listen(backend)}/stage/`);
  url = await listen(proxy);
});
after(() => {
  proxy.close();
  backend.close();
});

const setRules = (rules) =>
  fetch(`${url}/__faults`, { method: 'POST', body: JSON.stringify(rules) });

test('passes a request through when no rule matches', async () => {
  await setRules([{ match: '/other', status: 503 }]);
  const answer = await fetch(`${url}/v1/skr/stake?owner=a`);
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).path, '/stage/v1/skr/stake?owner=a');
});

test('answers the status a rule names, without asking the backend', async () => {
  await setRules([{ match: '/skr/stake', status: 503 }]);
  const answer = await fetch(`${url}/v1/skr/stake`);
  assert.equal(answer.status, 503);
  assert.equal((await answer.json()).error, 'fault_injected');
});

test('cuts the connection for a drop rule', async () => {
  await setRules([{ match: '/skr/stake', drop: true }]);
  await assert.rejects(fetch(`${url}/v1/skr/stake`));
});

test('lays the merge fields over the real answer', async () => {
  await setRules([{ match: '/skr/stake', merge: { usdPrice: null, historyAvailable: false } }]);
  const body = await (await fetch(`${url}/v1/skr/stake`)).json();
  assert.deepEqual(body, { path: '/stage/v1/skr/stake', usdPrice: null, historyAvailable: false });
});

test('DELETE clears every rule', async () => {
  await setRules([{ match: '/skr/stake', status: 503 }]);
  await fetch(`${url}/__faults`, { method: 'DELETE' });
  assert.equal((await fetch(`${url}/v1/skr/stake`)).status, 200);
});
