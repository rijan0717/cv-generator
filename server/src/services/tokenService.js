/**
 * Creates and verifies the JSON Web Tokens used for authentication, and owns
 * the rules for the cookie that carries them.
 *
 * The token is stored in an httpOnly cookie rather than in localStorage, so
 * JavaScript running in the page cannot read it. That removes the most common
 * way a cross-site scripting bug turns into a stolen session.
 */
import jwt from 'jsonwebtoken';
import { env, isHttps, isProduction, isTest } from '../config/env.js';

/**
 * Signs a login token for a user.
 * @param {import('../models/User.js').User} user - The authenticated user.
 * @returns {string} A signed JWT containing the user id and role.
 */
export function signAuthToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

/**
 * Verifies a login token.
 * @param {string} token - The raw JWT taken from the cookie.
 * @returns {{sub: string, role: string}} The decoded payload.
 * @throws {jsonwebtoken.JsonWebTokenError} When the token is invalid or expired.
 */
export function verifyAuthToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

/**
 * The `purpose` claim on a password reset token. Checked on the way back
 * in, so a login token can never be handed to the reset endpoint, nor the
 * other way round: both are signed with the same secret, and without this
 * claim one could stand in for the other.
 */
const RESET_PURPOSE = 'password-reset';

/**
 * Signs the short-lived token handed out once a reset code has been
 * verified. It names the reset record rather than the user, so the
 * reset endpoint can mark that one record as used and refuse the token
 * a second time.
 *
 * @param {string} resetId - The `_id` of the verified PasswordReset document.
 * @param {string} userId - The account the record belongs to.
 * @returns {string} A signed JWT that expires in 10 minutes.
 */
export function signPasswordResetToken(resetId, userId) {
  return jwt.sign(
    { sub: userId.toString(), rid: resetId.toString(), purpose: RESET_PURPOSE },
    env.jwtSecret,
    { expiresIn: '10m' },
  );
}

/**
 * Verifies a password reset token.
 * @param {string} token - The token the client got back from `verify-otp`.
 * @returns {{sub: string, rid: string}} The user id and reset record id.
 * @throws {Error} When the token is invalid, expired or not a reset token.
 */
export function verifyPasswordResetToken(token) {
  const payload = jwt.verify(token, env.jwtSecret);
  if (payload.purpose !== RESET_PURPOSE) {
    throw new jwt.JsonWebTokenError('Not a password reset token');
  }
  return payload;
}

/**
 * Builds the options used when setting or clearing the auth cookie. They must
 * match exactly in both cases, otherwise the browser will not clear it.
 * @returns {import('express').CookieOptions}
 */
function cookieOptions() {
  return {
    httpOnly: true, // not readable by JavaScript
    // Only sent over HTTPS: always in production, and also in development as
    // soon as the developer enables HTTPS, so the secure path is the one being
    // exercised rather than an untested production-only setting.
    //
    // Never in the test suite, though. Supertest drives the app over plain
    // HTTP, so a secure cookie would be dropped and every test that needs a
    // logged-in user would fail for a reason that has nothing to do with what
    // it is testing.
    secure: !isTest && (isProduction || isHttps),
    sameSite: 'lax', // sent on normal navigation, not on cross-site posts
    path: '/',
  };
}

/**
 * Writes the auth token to the response as an httpOnly cookie.
 * @param {import('express').Response} res - Express response object.
 * @param {string} token - The signed JWT.
 * @returns {void}
 */
export function setAuthCookie(res, token) {
  res.cookie(env.cookieName, token, {
    ...cookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days, matching the default token life
  });
}

/**
 * Removes the auth cookie, logging the user out.
 * @param {import('express').Response} res - Express response object.
 * @returns {void}
 */
export function clearAuthCookie(res) {
  res.clearCookie(env.cookieName, cookieOptions());
}
