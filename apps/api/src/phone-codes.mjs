import { createHash, randomInt, randomUUID } from 'node:crypto';
import { ServiceError } from './service-error.mjs';
import { isUuid } from './shop.mjs';
import { normalizeLebanesePhone, readCode } from '../../../packages/domain/src/phone.mjs';

/**
 * How a code reaches a phone: `send({phone, code, lang})` resolves once the message is accepted and throws when it
 * is not. It must give up by itself within 8 seconds. `whatsapp.mjs` is the real one.
 *
 * This one sends nothing and hands the code back to be shown, so the whole road can be tried.
 */
export const createTestCodes =
  () =>
  async ({ code }) => ({ shown: code });

const WAIT = 60; // seconds before another code; ask_phone_code enforces it
// Tied to the account, so the same six digits look different for everyone.
const hash = (account, code) => createHash('sha256').update(`${account}:${code}`).digest();
const answers = {
  42501: ['FORBIDDEN', 403],
  P0002: ['NOT_FOUND', 404],
  22023: ['CODE_NEEDS_MOBILE', 409],
  40001: ['ORDER_CONFLICT', 409],
  54000: ['TOO_MANY_OPEN_ORDERS', 409],
  AP004: ['CODE_TOO_SOON', 429],
  AP005: ['CODE_LIMIT', 429],
  AP006: ['ALREADY_PROVED', 409],
};
const only = (input, keys) =>
  input && typeof input === 'object' && Object.keys(input).every(k => keys.includes(k));

export function createPhoneCodes(client, { send = undefined, logger = console } = {}) {
  const run = async (sql, args) => {
    try {
      return (await client.query(`SELECT ${sql} AS answer`, args)).rows[0].answer;
    } catch (e) {
      if (answers[e.code]) throw ServiceError.fromTuple(answers[e.code]);
      throw e;
    }
  };
  return {
    /** Sends a code to the number on this order. `admit` runs before anything is written; it may refuse. */
    async ask(ctx, order, input, admit = () => {}) {
      if (!isUuid(order)) throw new ServiceError('NOT_FOUND', 404);
      if (!only(input, ['lang']) || !['ar', 'en'].includes(input.lang))
        throw new ServiceError('INVALID_CODE_REQUEST', 400);
      admit();
      const id = randomUUID(),
        code = String(randomInt(1e6)).padStart(6, '0');
      const phone = await run('ask_phone_code($1,$2,$3,$4)', [
        id,
        ctx.accountId,
        order,
        hash(ctx.accountId, code),
      ]);
      try {
        const sent = await send({ phone, code, lang: input.lang });
        return { proof: 'sent', again: WAIT, ...(sent?.shown && { shown: sent.shown }) };
      } catch (e) {
        // Neither the number nor the code belongs in a log. Nothing went out, so the wait does not count.
        logger.error({ code: 'PHONE_CODE_NOT_SENT', error: e?.name, reason: e?.reason });
        await client.query('DELETE FROM phone_codes WHERE id=$1', [id]);
        throw new ServiceError('CODE_NOT_SENT', 502);
      }
    },
    async check(ctx, order, input) {
      if (!isUuid(order)) throw new ServiceError('NOT_FOUND', 404);
      const code = only(input, ['code']) ? readCode(input.code) : null;
      if (!code) throw new ServiceError('INVALID_CODE', 422);
      const answer = await run('prove_phone($1,$2,$3)', [ctx.accountId, order, hash(ctx.accountId, code)]);
      if (answer === 'wrong') throw new ServiceError('WRONG_CODE', 422);
      if (answer === 'gone') throw new ServiceError('CODE_GONE', 409);
      return { proof: 'proved' };
    },
    /** Corrects the number the supplier will call. A new number starts unproved. */
    async change(ctx, order, input) {
      if (!isUuid(order)) throw new ServiceError('NOT_FOUND', 404);
      if (!only(input, ['phone', 'version']) || !Number.isInteger(input.version) || input.version < 0)
        throw new ServiceError('INVALID_STEP', 400);
      const phone = normalizeLebanesePhone(input.phone);
      if (!phone) throw new ServiceError('INVALID_PHONE', 422, { newPhone: 'INVALID_PHONE' });
      await run('change_cod_phone($1,$2,$3,$4)', [ctx.accountId, order, input.version, phone]);
      return { id: order, phone };
    },
  };
}
