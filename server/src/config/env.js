/**
 * Loads environment variables from `.env` and exposes them as one typed,
 * validated config object. Importing this module is the only place in the
 * server where `process.env` is read, so every setting is easy to find.
 */
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// server/src/config -> server/.env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Reads a required environment variable, or throws so the problem is obvious
 * at start-up rather than at the first request.
 * @param {string} key - Name of the environment variable.
 * @returns {string} The variable's value.
 */
function required(key) {
  const value = process.env[key];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${key}. See server/.env.example`);
  }
  return value;
}

/**
 * Reads an optional boolean environment variable.
 *
 * Anything in the list below counts as true so the `.env` file can be written
 * naturally (`HTTPS_ENABLED=true`, `=1` or `=yes` all work); everything else,
 * including an unset variable, is false.
 *
 * @param {string} key - Name of the environment variable.
 * @param {boolean} fallback - Value to use when the variable is not set.
 * @returns {boolean} The parsed value.
 */
function optionalBool(key, fallback) {
  const value = process.env[key];
  if (value === undefined || value.trim() === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

/**
 * Reads an optional environment variable, falling back to a default.
 * @param {string} key - Name of the environment variable.
 * @param {string} fallback - Value to use when the variable is not set.
 * @returns {string} The variable's value or the fallback.
 */
function optional(key, fallback) {
  const value = process.env[key];
  return value === undefined || value.trim() === '' ? fallback : value;
}

export const env = {
  nodeEnv: optional('NODE_ENV', 'development'),
  port: Number(optional('PORT', '5000')),
  clientUrl: optional('CLIENT_URL', 'http://localhost:5173'),

  mongoUri: required('MONGODB_URI'),

  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: optional('JWT_EXPIRES_IN', '7d'),
  cookieName: optional('COOKIE_NAME', 'cvg_token'),

  printTokenSecret: optional('PRINT_TOKEN_SECRET', process.env.JWT_SECRET ?? ''),
  printTokenExpiresIn: optional('PRINT_TOKEN_EXPIRES_IN', '2m'),

  admin: {
    name: optional('ADMIN_NAME', 'System Administrator'),
    email: optional('ADMIN_EMAIL', ''),
    password: optional('ADMIN_PASSWORD', ''),
  },

  maxUploadSizeMb: Number(optional('MAX_UPLOAD_SIZE_MB', '2')),

  // Google sign-in. Empty turns the feature off: the endpoint refuses and
  // the client hides the button.
  googleClientId: optional('GOOGLE_CLIENT_ID', ''),

  // --- Connect Gmail -------------------------------------------------------
  // Sign-in above only proves who someone is, and needs no secret. Composing
  // mail acts *as* that person, which is the authorisation-code flow: the
  // server trades a one-time code for a refresh token, and that trade must be
  // authenticated. Hence the secret and the redirect URI here.
  //
  // `tokenKey` is ours, not Google's: 32 bytes of hex that encrypt the refresh
  // token before it is stored, so a database dump never hands over mailbox
  // access. Run `npm run setup:gmail` to fill all three in.
  //
  // Any of them empty turns the whole feature off — the routes refuse with a
  // clear message and the client hides the button — so the project still runs
  // for anyone who clones it without Google credentials.
  gmail: {
    clientSecret: optional('GOOGLE_CLIENT_SECRET', ''),
    redirectUri: optional('GOOGLE_REDIRECT_URI', 'http://localhost:5000/api/gmail/callback'),
    tokenKey: optional('GMAIL_TOKEN_KEY', ''),
  },

  // --- Outgoing mail -------------------------------------------------------
  // The one email this application sends on its own behalf: the password
  // reset code. "Connect Gmail" above cannot do this job — it writes mail
  // *as the signed-in user*, and someone who has forgotten their password
  // is not signed in. So this is a plain SMTP account the server owns.
  //
  // For Gmail, `MAIL_USER` is the address and `MAIL_PASS` is an app
  // password (Google account → Security → 2-Step Verification → App
  // passwords); the host and port below are Gmail's defaults.
  //
  // Any of host, user or pass empty turns sending off. Outside production
  // the reset code is then printed to the server console instead, so the
  // feature can still be demonstrated on a machine with no mail account.
  mail: {
    host: optional('MAIL_HOST', 'smtp.gmail.com'),
    port: Number(optional('MAIL_PORT', '587')),
    secure: optionalBool('MAIL_SECURE', false),
    user: optional('MAIL_USER', ''),
    pass: optional('MAIL_PASS', ''),
    from: optional('MAIL_FROM', ''),
  },

  // --- Optional HTTPS ------------------------------------------------------
  // The developer decides whether the Express server speaks HTTP or HTTPS.
  // When HTTPS_ENABLED is off (the default) nothing changes, so a normal
  // `npm run dev` keeps working exactly as before. When it is on, the key and
  // certificate below are loaded and the server listens over TLS instead.
  https: {
    enabled: optionalBool('HTTPS_ENABLED', false),
    keyPath: optional('HTTPS_KEY_PATH', '../certs/localhost-key.pem'),
    certPath: optional('HTTPS_CERT_PATH', '../certs/localhost-cert.pem'),
    // A locally generated certificate is self-signed, so Puppeteer would
    // refuse to open the print page unless it is told to accept it. Set this
    // to false only if you use a certificate a real authority signed.
    allowSelfSigned: optionalBool('HTTPS_ALLOW_SELF_SIGNED', true),
  },
};

export const isProduction = env.nodeEnv === 'production';
export const isTest = env.nodeEnv === 'test';

/**
 * True when the server itself is serving HTTPS. Used to decide the protocol in
 * start-up logs and whether the auth cookie may be marked `secure`.
 */
export const isHttps = env.https.enabled;

/**
 * True when "Connect Gmail" has everything it needs to work.
 *
 * Checked by the routes and reported to the client, so a missing setting
 * produces one honest "this feature is not configured on this server"
 * instead of a confusing failure part-way through the Google consent screen.
 *
 * @returns {boolean} Whether the Gmail feature is usable.
 */
export function isGmailConfigured() {
  return Boolean(
    env.googleClientId && env.gmail.clientSecret && env.gmail.redirectUri && env.gmail.tokenKey,
  );
}

/**
 * True when the server has an SMTP account to send the password reset
 * code from. Without one the code goes to the console in development
 * and the request is refused in production.
 *
 * @returns {boolean} Whether outgoing mail is usable.
 */
export function isMailConfigured() {
  return Boolean(env.mail.host && env.mail.user && env.mail.pass);
}
