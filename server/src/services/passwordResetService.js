/**
 * Password reset by emailed code.
 *
 * Three steps, each one function here:
 *   1. `issueResetCode`  — make a code, store its hash, email the code.
 *   2. `verifyResetCode` — check a typed code against the stored hash.
 *   3. `consumeReset`    — spend the verified record on a new password.
 *
 * The controller only decides what to tell the client; the rules about
 * expiry, attempts and single use are all here, so the tests can exercise
 * them against the database without going through HTTP.
 */
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  PasswordReset,
  RESET_CODE_TTL_MINUTES,
  RESET_CODE_MAX_ATTEMPTS,
} from '../models/PasswordReset.js';
import { sendMail, buildPasswordResetMail } from './mailService.js';
import { isMailConfigured, isProduction } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Fewer rounds than a password: a code only lives ten minutes, and the
 * verify step must stay quick for a person typing six digits.
 */
const CODE_BCRYPT_ROUNDS = 8;

/**
 * Makes a six-digit code from the operating system's random source.
 *
 * `Math.random` is not used: it is seeded predictably and was never meant
 * for secrets. `randomInt` is uniform over the range, so every code from
 * 000000 to 999999 is equally likely, and the leading zeros are kept so
 * every code is the same length.
 *
 * @returns {string} Six digits.
 */
export function generateResetCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

/**
 * Step one. Replaces any code already live for the account, hashes the
 * new one, and emails it.
 *
 * Earlier codes are deleted rather than left to expire, so there is only
 * ever one answer that works: a second request should not double the
 * number of codes a guesser could hit.
 *
 * Without a mail account, in development the code is printed to the
 * console so the flow can be followed on a laptop with no SMTP set up.
 * In production that would be a silent failure, so it is refused instead.
 *
 * @param {import('../models/User.js').User} user - The account, already looked up.
 * @param {string} [ip] - The requesting address, kept on the record.
 * @returns {Promise<void>}
 * @throws {ApiError} 503 in production when mail is not configured.
 */
export async function issueResetCode(user, ip = '') {
  if (!isMailConfigured() && isProduction) {
    throw new ApiError(503, 'Password reset by email is not available on this server');
  }

  const code = generateResetCode();
  const codeHash = await bcrypt.hash(code, CODE_BCRYPT_ROUNDS);

  await PasswordReset.deleteMany({ user: user._id });
  await PasswordReset.create({ user: user._id, codeHash, ip });

  const mail = buildPasswordResetMail({
    name: user.name,
    code,
    ttlMinutes: RESET_CODE_TTL_MINUTES,
  });

  if (isMailConfigured()) {
    await sendMail({ to: user.email, ...mail });
  } else {
    console.warn(
      `[passwordReset] mail is not configured; the code for ${user.email} is ${code} ` +
        '(development only — set MAIL_USER and MAIL_PASS to send it by email)',
    );
  }
}

/**
 * Step two. Checks a typed code against the live record for the account.
 *
 * Every refusal is the same 400 with the same words, whether the code is
 * wrong, expired, already used or was never issued: telling them apart
 * would tell a guesser which addresses have a reset in progress. The
 * attempt counter is written before the hash is compared, so a request
 * that is cut off part-way still counts.
 *
 * @param {import('../models/User.js').User} user - The account, already looked up.
 * @param {string} code - The six digits as typed.
 * @returns {Promise<import('mongoose').Document>} The verified record, for the token.
 * @throws {ApiError} 400 when the code cannot be accepted.
 */
export async function verifyResetCode(user, code) {
  const refusal = () => ApiError.badRequest('That code is not valid. Please request a new one');

  const reset = await PasswordReset.findOne({
    user: user._id,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .select('+codeHash');

  if (!reset || reset.attempts >= RESET_CODE_MAX_ATTEMPTS) {
    throw refusal();
  }

  reset.attempts += 1;
  await reset.save();

  const matches = await bcrypt.compare(String(code), reset.codeHash);
  if (!matches) {
    // On the last allowed miss the code is removed outright, so the limit
    // holds even if the counter were somehow reset.
    if (reset.attempts >= RESET_CODE_MAX_ATTEMPTS) {
      await reset.deleteOne();
    }
    throw refusal();
  }

  reset.verifiedAt = new Date();
  await reset.save();
  return reset;
}

/**
 * Step three. Finds the record a reset token names and marks it used.
 *
 * The token alone is not enough: it is checked against the database so
 * that a record which has already been spent, or has since expired, is
 * refused even while the token's own clock still says it is good.
 *
 * @param {string} resetId - The record id carried in the reset token.
 * @param {string} userId - The user id carried in the same token.
 * @returns {Promise<import('mongoose').Document>} The record, now used.
 * @throws {ApiError} 400 when there is no live, verified, unused record.
 */
export async function consumeReset(resetId, userId) {
  const reset = await PasswordReset.findOneAndUpdate(
    {
      _id: resetId,
      user: userId,
      verifiedAt: { $ne: null },
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    // Set in the same query that finds it, so two requests racing on one
    // token cannot both succeed.
    { $set: { usedAt: new Date() } },
    { new: true },
  );

  if (!reset) {
    throw ApiError.badRequest('This reset link has expired. Please request a new code');
  }
  return reset;
}
