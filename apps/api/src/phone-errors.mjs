import { createHash } from 'node:crypto';
import { ServiceError } from './service-error.mjs';

/** What is left of an error once nothing in it can be about a person: no long numbers, no addresses, no typed text.
 * @param {unknown} message */
export const plainError = message =>
  String(message ?? '')
    .replace(/https?:\/\/\S+/g, 'URL')
    .replace(/\S+@\S+/g, '…')
    .replace(/\d{4,}/g, '#')
    .replace(/[^\x20-\x7e]+/g, '…')
    .replace(/(["'`])(?:(?!\1).){31,}\1/g, '"…"')
    .trim()
    .slice(0, 300);

/** Errors on people's phones: counted here and shown to the admins, because otherwise nobody hears of them.
 * @param {Pick<import('pg').Pool,'query'>} client @param {{logger?:Pick<Console,'error'>}} [options] */
export function createPhoneErrors(client, { logger } = {}) {
  return {
    /** @param {{place?:unknown,release?:unknown,message?:unknown}|null} input */
    async note(input) {
      const { place, release } = input ?? {},
        message = plainError(input?.message);
      if (
        !message ||
        typeof place !== 'string' ||
        !/^\/[a-z/:]{0,119}$/.test(place) ||
        typeof release !== 'string' ||
        !/^[A-Za-z0-9_-]{1,40}$/.test(release)
      )
        throw new ServiceError('INVALID_REPORT', 400);
      const digest = createHash('sha256').update([message, place, release].join('\n')).digest();
      await client.query('SELECT note_phone_error($1,$2,$3,$4)', [digest, message, place, release]);
      logger?.error({ code: 'PHONE_ERROR', place, release, message });
      return { noted: true };
    },
  };
}
