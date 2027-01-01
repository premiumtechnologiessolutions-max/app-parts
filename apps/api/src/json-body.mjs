import { ServiceError } from './service-error.mjs';
/** @param {import('node:http').IncomingMessage} req @param {number} [maxBytes] @returns {Promise<unknown>} */
export async function readJson(req, maxBytes = 16384) {
  if (!/^application\/json(?:\s*;.*)?$/i.test(req.headers['content-type'] ?? ''))
    throw new ServiceError('UNSUPPORTED_MEDIA_TYPE', 415);
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += b.length;
    if (size > maxBytes) {
      req.pause();
      throw new ServiceError('BODY_TOO_LARGE', 413);
    }
    chunks.push(b);
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new ServiceError('INVALID_JSON', 400);
  }
}
