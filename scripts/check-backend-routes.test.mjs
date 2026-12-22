import assert from 'node:assert/strict';
import { test } from 'node:test';

import { classesShape, codeFindings, missingRoutes, namedIn } from './check-backend-routes.mjs';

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

test('a classification file of another shape is a finding, a missing owed list included', () => {
  assert.deepEqual(classesShape({ classes: {}, ownMessageOwed: [] }), []);
  for (const doc of [null, [], {}, { classes: [] }, { classes: null, ownMessageOwed: [] }])
    assert.match(classesShape(doc)[0], /"classes" object/);
  for (const doc of [
    { classes: {} },
    { classes: {}, ownMessageOwed: null },
    { classes: {}, ownMessageOwed: 'x' },
  ])
    assert.match(classesShape(doc)[0], /"ownMessageOwed" is not a list/);
});

test('a code is named by a quoted string or an object key, never by a comment', () => {
  const named = namedIn(
    [
      "if (error.code === 'no_route') return x;",
      'const MAP = {',
      "  upstream_unavailable: 'busy',",
      "const ONE = { inline_key: 'x', second_key: 'y' };",
      '};',
      "// see `only_in_line_comment` and 'quoted_in_comment'",
      '/** A 404 (`only_in_block_comment`) is expected. */',
      'const y = ok ? not_a_key: 1;',
      "const url = 'https://example.test'; const z = 'after_url';",
    ].join('\n')
  );
  assert.equal(named('no_route'), true);
  assert.equal(named('upstream_unavailable'), true);
  assert.equal(named('after_url'), true);
  assert.equal(named('inline_key'), true);
  assert.equal(named('second_key'), true);
  for (const code of [
    'only_in_line_comment',
    'quoted_in_comment',
    'only_in_block_comment',
    'not_a_key',
    'route',
    'a(b',
  ])
    assert.equal(named(code), false, code);
});

test('a class is read from the file itself, never from an inherited name', () => {
  const answer = {
    features: [
      { id: 'f', triggers: ['GET /v1/a'], errors: [{ status: 400, code: 'constructor' }] },
    ],
  };
  assert.deepEqual(
    codeFindings(caller, answer, {}, () => false),
    ['constructor: the backend answers it on GET /v1/a and it has no class.']
  );
});
