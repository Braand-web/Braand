export function b64urlEncode(bytes: Uint8Array): string;
export function b64urlDecode(text: string): Uint8Array;
export function vapidAuthorization(input: {
  endpoint: string; subject: string; publicKey: string; privateScalar: string; now?: number;
}): Promise<string>;
export function encryptPushPayload(input: {
  plaintext: string | Uint8Array; uaPublic: string | Uint8Array; authSecret: string | Uint8Array;
  senderKeyPair?: CryptoKeyPair; salt?: Uint8Array;
}): Promise<Uint8Array>;
export function sendPush(input: {
  subscription: {endpoint: string; p256dh: string; auth: string};
  payload: Record<string, unknown>;
  vapid: {subject: string; publicKey: string; privateScalar: string};
  ttlSeconds?: number;
  fetchImpl?: typeof fetch;
}): Promise<{status: number; gone: boolean}>;
