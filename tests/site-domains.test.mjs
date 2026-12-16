import assert from 'node:assert/strict';
import test from 'node:test';
import sitesGateway from '../services/sites/handler.mjs';
import {INSPECT_QUERIES, validateAggregateQuery} from '../lib/inspect-sessions-queries.mjs';

function fakeEnv({flag = 'true', verified = true} = {}) {
  const files = new Map([['sites-public/mon-site/abc/index.html', '<h1>Bonjour</h1>']]);
  return {
    SITES_CUSTOM_DOMAIN_ENABLED: flag,
    BUCKET: {
      get: async (key) => files.has(key)
        ? {text: async () => files.get(key), body: files.get(key)}
        : null,
    },
    DB: {
      prepare: (sql) => ({
        bind: (...args) => ({
          first: async () => (verified && sql.includes('site_domains') && args[0] === 'www.exemple.com'
            ? {id: 'pub1', workspace_id: 'ws1', slug: 'mon-site', live_digest: 'abc', badge: 0}
            : null),
          all: async () => ({results: []}),
          run: async () => ({meta: {changes: 1}}),
        }),
      }),
      batch: async () => [],
    },
  };
}

test('verified custom domain serves the publication at the root', async () => {
  const response = await sitesGateway.fetch(new Request('https://www.exemple.com/'), fakeEnv());
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Bonjour/);
});

test('flag OFF or unverified domain never serves', async () => {
  const off = await sitesGateway.fetch(new Request('https://www.exemple.com/'), fakeEnv({flag: 'false'}));
  assert.notEqual(off.status, 200); // root redirect, never the site
  const unverified = await sitesGateway.fetch(new Request('https://www.exemple.com/'), fakeEnv({verified: false}));
  assert.equal(unverified.status, 404);
});

test('connector shadow evidence query is a valid aggregate', () => {
  const query = INSPECT_QUERIES.find((q) => q.id === 'connector-policy-shadow');
  assert.ok(query);
  assert.deepEqual(validateAggregateQuery(query.sql), []);
  for (const q of INSPECT_QUERIES) assert.deepEqual(validateAggregateQuery(q.sql), [], q.id);
});
