import assert from 'node:assert/strict';
import test from 'node:test';
import {b64urlDecode, b64urlEncode, encryptPushPayload, sendPush, vapidAuthorization} from '../lib/push-sender.mjs';

// RFC 8291 section 5 / appendix A worked example (published constants,
// not recorded from this implementation).
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  authSecret: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

async function ecKeyPair(publicB64, privateScalarB64, usages) {
  const raw = b64urlDecode(publicB64);
  const jwk = {
    kty: 'EC', crv: 'P-256', d: privateScalarB64,
    x: b64urlEncode(raw.slice(1, 33)), y: b64urlEncode(raw.slice(33, 65)),
  };
  const privateKey = await crypto.subtle.importKey('jwk', jwk, {name: 'ECDH', namedCurve: 'P-256'}, false, usages);
  const publicKey = await crypto.subtle.importKey('raw', raw, {name: 'ECDH', namedCurve: 'P-256'}, true, []);
  return {privateKey, publicKey};
}

test('RFC 8291 example encrypts byte-for-byte to the published body', async () => {
  const senderKeyPair = await ecKeyPair(RFC.asPublic, RFC.asPrivate, ['deriveBits']);
  const body = await encryptPushPayload({
    plaintext: RFC.plaintext,
    uaPublic: RFC.uaPublic,
    authSecret: RFC.authSecret,
    senderKeyPair,
    salt: b64urlDecode(RFC.salt),
  });
  assert.equal(b64urlEncode(body), RFC.body);
});

test('VAPID JWT verifies against the public key and carries aud/exp/sub', async () => {
  const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const header = await vapidAuthorization({
    endpoint: 'https://push.example.net/push/abc',
    subject: 'mailto:contact@braand.fun',
    publicKey: b64urlEncode(publicRaw),
    privateScalar: jwk.d,
    now: 1700000000000,
  });
  const match = header.match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/);
  assert.ok(match, header);
  const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(match[2])));
  assert.equal(claims.aud, 'https://push.example.net');
  assert.equal(claims.sub, 'mailto:contact@braand.fun');
  assert.ok(claims.exp > 1700000000 && claims.exp <= 1700000000 + 24 * 3600);
  const ok = await crypto.subtle.verify(
    {name: 'ECDSA', hash: 'SHA-256'}, pair.publicKey,
    b64urlDecode(match[3]), new TextEncoder().encode(`${match[1]}.${match[2]}`),
  );
  assert.ok(ok);
});

test('sendPush posts aes128gcm with VAPID and reports gone subscriptions', async () => {
  const vapidPair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
  const uaPair = await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const vapid = {
    subject: 'mailto:contact@braand.fun',
    publicKey: b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', vapidPair.publicKey))),
    privateScalar: (await crypto.subtle.exportKey('jwk', vapidPair.privateKey)).d,
  };
  const subscription = {
    endpoint: 'https://push.example.net/push/xyz',
    p256dh: b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', uaPair.publicKey))),
    auth: b64urlEncode(crypto.getRandomValues(new Uint8Array(16))),
  };
  let seen;
  const gone = await sendPush({
    subscription, payload: {title: 'Braand', body: 'Prêt'}, vapid,
    fetchImpl: async (url, init) => { seen = {url, init}; return new Response(null, {status: 410}); },
  });
  assert.deepEqual(gone, {status: 410, gone: true});
  assert.equal(seen.init.headers['Content-Encoding'], 'aes128gcm');
  assert.match(seen.init.headers.Authorization, /^vapid t=/);
  assert.ok(seen.init.body.length > 86);
  const failed = await sendPush({
    subscription, payload: {title: 'x'}, vapid,
    fetchImpl: async () => { throw new Error('network'); },
  });
  assert.deepEqual(failed, {status: 0, gone: false});
});

test('oversized payloads and bad subscription keys are refused', async () => {
  await assert.rejects(
    encryptPushPayload({plaintext: 'x'.repeat(3994), uaPublic: RFC.uaPublic, authSecret: RFC.authSecret}),
    /push_payload_too_large/,
  );
  await assert.rejects(
    encryptPushPayload({plaintext: 'x', uaPublic: b64urlEncode(new Uint8Array(10)), authSecret: RFC.authSecret}),
    /push_subscription_key_invalid/,
  );
});
