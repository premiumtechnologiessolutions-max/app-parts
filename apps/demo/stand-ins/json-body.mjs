// Inside a tab a question arrives whole, so there is no stream to read.
import { ServiceError } from '../../api/src/service-error.mjs';

export async function readJson(req) {
  try {
    return JSON.parse(req.text);
  } catch {
    throw new ServiceError('INVALID_JSON', 400);
  }
}
