import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {createSitesWorker} from '../worker/index.js';

const origin = 'https://jurassic-voice.example';
const audioOffer = 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';

function setup(t, upstreamStatus = 200) {
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(new URL('../drizzle/0000_voice_session_quota.sql', import.meta.url), 'utf8'));
  t.after(() => database.close());

  const DB = {
    prepare(sql) {
      return {
        bind(...params) {
          const statement = database.prepare(sql);
          return () => {
            const numbered = sql.includes('?1');
            const argumentsForSql = numbered
              ? [Object.fromEntries(params.map((value, index) => ['?' + (index + 1), value]))]
              : params;
            return {meta: {changes: statement.run(...argumentsForSql).changes}};
          };
        },
      };
    },
    async batch(statements) {
      database.exec('BEGIN');
      try {
        const results = statements.map(run => run());
        database.exec('COMMIT');
        return results;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const env = {
    DB,
    OPENAI_API_KEY: 'test-secret',
    ASSETS: {fetch: request => new Response(new URL(request.url).pathname)},
  };
  const calls = [];
  let currentTime = Date.parse('2026-11-28T18:00:00Z');
  const worker = createSitesWorker({
    now: () => currentTime,
    async fetchImpl(url, options) {
      calls.push({url, options});
      const body = upstreamStatus === 200 ? audioOffer : 'test-secret upstream diagnostics';
      return new Response(body, {status: upstreamStatus});
    },
  });

  const request = (path, {user, ...options} = {}) => {
    const headers = new Headers(options.headers);
    if (user) {
      headers.set('oai-authenticated-user-id', user);
      headers.set('oai-authenticated-user-email', user + '@example.com');
    }
    return worker.fetch(new Request(origin + path, {...options, headers}), env);
  };
  const post = (user, body = audioOffer, headers = {}) => request('/api/realtime/session', {
    user, method: 'POST', body,
    headers: {Origin: origin, 'Content-Type': 'application/sdp', ...headers},
  });
  return {env, calls, request, post, advance: ms => { currentTime += ms; }};
}

test('game assets are public and both Realtime endpoints require Sites identity', async t => {
  const {request, post, calls} = setup(t);
  assert.equal(await (await request('/')).text(), '/');
  assert.equal(await (await request('/assets/models/raptor.glb')).text(), '/assets/models/raptor.glb');

  const anonymous = await request('/api/voice-config');
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).code, 'sign_in_required');
  assert.equal(anonymous.headers.get('cache-control'), 'private, no-store');
  assert.equal((await post()).status, 401);

  const config = await request('/api/voice-config', {user: 'first'});
  assert.deepEqual(await config.json(), {configured: true, model: 'gpt-realtime-2.1-mini'});
  assert.equal(calls.length, 0);
});

test('valid authenticated requests relay the game config and only return the SDP answer', async t => {
  const {post, calls} = setup(t);
  const response = await post('first');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/sdp');
  assert.equal(await response.text(), audioOffer);
  assert.equal(calls[0].url, 'https://api.openai.com/v1/realtime/calls');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-secret');
  assert.equal(calls[0].options.body.get('sdp'), audioOffer);
  assert.equal(JSON.parse(calls[0].options.body.get('session')).tools[0].name, 'control_dinosaur');
});

test('invalid requests and missing bindings fail closed before calling OpenAI', async t => {
  const {env, request, post, calls} = setup(t);
  assert.equal((await request('/api/realtime/session', {user: 'first'})).status, 405);
  assert.equal((await post('first', audioOffer, {Origin: 'https://unrelated.example'})).status, 403);
  assert.equal((await post('first', '{}', {'Content-Type': 'application/json'})).status, 415);
  assert.equal((await post('first', 'invalid')).status, 400);
  assert.equal((await post('first', audioOffer + '.'.repeat(65_536))).status, 413);
  delete env.DB;
  assert.equal((await post('first')).status, 503);
  assert.equal(calls.length, 0);
});

test('parallel starts share an account cooldown and durable daily quotas', async t => {
  const {advance, post, calls} = setup(t);
  const statuses = (await Promise.all([post('first'), post('first')])).map(r => r.status).sort();
  assert.deepEqual(statuses, [200, 429]);
  for (let count = 1; count < 8; count++) {
    advance(15_000);
    assert.equal((await post('first')).status, 200);
  }
  advance(15_000);
  assert.equal((await post('first')).status, 429);

  for (let count = 8; count < 40; count++) {
    assert.equal((await post('user-' + count)).status, 200);
  }
  assert.equal((await post('another')).status, 429);
  assert.equal(calls.length, 40);
  advance(86_400_000);
  assert.equal((await post('first')).status, 200);
});

test('upstream failures redact the response from OpenAI', async t => {
  const {post} = setup(t, 401);
  const response = await post('first');
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    code: 'upstream_401',
    error: 'The OpenAI API key was rejected.',
  });
});
