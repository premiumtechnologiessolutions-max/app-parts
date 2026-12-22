// The browser's half of Web Push (RFC 8291), so tests can read what the server really sent.
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';

export function createReceiver() {
  const ecdh = createECDH('prime256v1'),
    publicKey = ecdh.generateKeys(),
    auth = randomBytes(16);
  return {
    p256dh: publicKey.toString('base64url'),
    auth: auth.toString('base64url'),
    read(body) {
      const salt = body.subarray(0, 16),
        end = 21 + body[20],
        sender = body.subarray(21, end);
      const key = hkdfSync(
        'sha256',
        ecdh.computeSecret(sender),
        auth,
        Buffer.concat([Buffer.from('WebPush: info\0'), publicKey, sender]),
        32,
      );
      const part = (name, length) =>
        Buffer.from(hkdfSync('sha256', Buffer.from(key), salt, `Content-Encoding: ${name}\0`, length));
      const open = createDecipheriv('aes-128-gcm', part('aes128gcm', 16), part('nonce', 12));
      open.setAuthTag(body.subarray(-16));
      const plain = Buffer.concat([open.update(body.subarray(end, -16)), open.final()]);
      return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString());
    },
  };
}
