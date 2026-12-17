import assert from 'node:assert/strict';
import { test } from 'node:test';

import { codeFindings, missingRoutes } from './check-backend-routes.mjs';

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

const coded = {
  features: [
    {
      id: 'balance',
      triggers: ['GET /v1/a'],
      errors: [
        { status: 400, code: 'bad_request' },
        { status: 422, code: 'no_route' },
      ],
    },
    {
      id: 'events',
      triggers: ['POST /v1/events'],
      errors: [{ status: 400, code: 'invalid_json' }],
    },
    { id: 'unused', triggers: ['GET /v1/x'], errors: [{ status: 418, code: 'never_called' }] },
  ],
};
const caller = { features: [{ id: 'send', backendRoutes: ['GET /v1/a', 'POST /v1/events'] }] };
const classes = { bad_request: 'generic', no_route: 'handled', invalid_json: 'not-shown' };
const named = (code) => code === 'no_route';

test('every code of a called route classified, and handled ones named in the source: no finding', () => {
  assert.deepEqual(codeFindings(caller, coded, classes, named), []);
});

test('a code of a called route with no class is a finding that names its routes', () => {
  const partial = { ...classes };
  delete partial.invalid_json;
  assert.deepEqual(codeFindings(caller, coded, partial, named), [
    'invalid_json: the backend answers it on POST /v1/events and it has no class.',
  ]);
});

test('a class for a code no called route answers is stale', () => {
  assert.deepEqual(codeFindings(caller, coded, { ...classes, never_called: 'generic' }, named), [
    'never_called: no route the apps call answers it. Delete its class.',
  ]);
});

test('handled means the source names the code, and a named code is handled', () => {
  assert.deepEqual(codeFindings(caller, coded, { ...classes, no_route: 'generic' }, named), [
    'no_route: the source names it, so its class is handled.',
  ]);
  assert.deepEqual(codeFindings(caller, coded, { ...classes, bad_request: 'handled' }, named), [
    'bad_request: its class is handled and the source does not name it.',
  ]);
});

test('a class outside the known ones is a finding', () => {
  assert.deepEqual(codeFindings(caller, coded, { ...classes, bad_request: 'whatever' }, named), [
    'bad_request: "whatever" is not a class (handled, generic, not-shown).',
  ]);
});

test('a backend index with no error lists is a finding, not a pass', () => {
  const bare = { features: [{ id: 'balance', triggers: ['GET /v1/a'] }] };
  assert.deepEqual(codeFindings(caller, bare, {}, named), [
    'balance: the backend index lists no errors for it. Read an index that carries them.',
  ]);
});

test('a code owed its own message is one that is generic today', () => {
  assert.deepEqual(codeFindings(caller, coded, classes, named, ['bad_request']), []);
  assert.deepEqual(codeFindings(caller, coded, classes, named, ['invalid_json']), [
    'invalid_json: listed as owed its own message, and its class is not generic.',
  ]);
});
