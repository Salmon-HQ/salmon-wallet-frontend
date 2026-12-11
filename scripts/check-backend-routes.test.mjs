import assert from 'node:assert/strict';
import { test } from 'node:test';

import { missingRoutes } from './check-backend-routes.mjs';

const backend = {
  features: [
    { id: 'balance', triggers: ['GET /v1/a', 'GET /v1/b'] },
    { id: 'events', triggers: ['POST /v1/events'] },
  ],
};

test('every called route served: no finding', () => {
  const frontend = {
    features: [{ id: 'send', backendRoutes: ['GET /v1/a', 'POST /v1/events'] }, { id: 'local' }],
  };
  assert.deepEqual(missingRoutes(frontend, backend), []);
});

test('a called route no backend contract serves is named with its callers', () => {
  const frontend = {
    features: [
      { id: 'send', backendRoutes: ['GET /v1/a', 'GET /v1/gone'] },
      { id: 'nft', backendRoutes: ['GET /v1/gone'] },
    ],
  };
  assert.deepEqual(missingRoutes(frontend, backend), [
    'GET /v1/gone: send, nft call it and no backend contract serves it.',
  ]);
});

test('the method is part of the key', () => {
  const frontend = { features: [{ id: 'send', backendRoutes: ['POST /v1/a'] }] };
  assert.equal(missingRoutes(frontend, backend).length, 1);
});
