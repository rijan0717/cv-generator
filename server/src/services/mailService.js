/**
 * Outgoing mail from the application itself.
 *
 * This is deliberately separate from the Gmail integration. That one
 * writes mail *as the signed-in user*, from their own mailbox, with their
 * permission. This one sends from an account the server owns, to a person
 * who is not signed in — today only the password reset code. Keeping the
 * two apart means the mailbox permission a user granted for cover letters
 * is never used for anything else.
 *
 * Nodemailer is infrastructure in the same sense Puppeteer is: it speaks
 * SMTP so we do not have to. The decision about *what* to send, and to
 * whom, stays in the services that call `sendMail`.
 */
import nodemailer from 'nodemailer';
import { env, isMailConfigured } from '../config/env.js';

/**
 * One transport for the life of the process, made on first use so a
 * server with no mail account never tries to connect to anything.
 * @type {import('nodemailer').Transporter | null}
 */
let transporter = null;

/**
 * Returns the SMTP transport, creating it the first time.
 * @returns {import('nodemailer').Transporter}
 */
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.mail.host,
      port: env.mail.port,
      // Port 465 wants TLS from the first byte; 587 (Gmail's default)
      // starts plain and upgrades with STARTTLS, which `secure: false`
      // lets Nodemailer do on its own.
      secure: env.mail.secure,
      auth: { user: env.mail.user, pass: env.mail.pass },
    });
  }
  return transporter;
}

/**
 * The address the mail appears to come from. `MAIL_FROM` lets it carry a
 * display name ("Smart CV Generator <…>"); without one, the account
 * address itself is used, which is what Gmail insists on anyway.
 * @returns {string}
 */
function fromAddress() {
  return env.mail.from || env.mail.user;
}

/**
 * Sends one email.
 *
 * @param {object} message
 * @param {string} message.to - Recipient address.
 * @param {string} message.subject - Subject line.
 * @param {string} message.text - Plain-text body. Every message has one, so
 *   a client that refuses HTML still shows something readable.
 * @param {string} [message.html] - HTML body, when a nicer one is wanted.
 * @returns {Promise<{messageId: string}>} The id the mail server assigned.
 * @throws {Error} When mail is not configured, or the server refuses it.
 */
export async function sendMail({ to, subject, text, html }) {
  if (!isMailConfigured()) {
    throw new Error('Outgoing mail is not configured (MAIL_HOST, MAIL_USER, MAIL_PASS)');
  }
  const info = await getTransporter().sendMail({
    from: fromAddress(),
    to,
    subject,
    text,
    html,
  });
  return { messageId: info.messageId };
}

/**
 * Builds the password reset email. Kept beside `sendMail` rather than in
 * the controller so the wording lives in one place and a test can check
 * it without a mail server.
 *
 * @param {object} params
 * @param {string} params.name - The account holder's name, for the greeting.
 * @param {string} params.code - The six-digit code.
 * @param {number} params.ttlMinutes - How long the code lasts.
 * @returns {{subject: string, text: string, html: string}}
 */
export function buildPasswordResetMail({ name, code, ttlMinutes }) {
  const firstName = name.split(' ')[0];
  const subject = `${code} is your password reset code`;

  const text = [
    `Hi ${firstName},`,
    '',
    'Someone asked to reset the password on your Smart CV Generator account.',
    `Enter this code on the reset page. It works for ${ttlMinutes} minutes.`,
    '',
    `    ${code}`,
    '',
    'If this was not you, you can ignore this email: nothing changes unless',
    'the code is entered.',
  ].join('\n');

  // Inline styles only: email clients strip stylesheets.
  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a; max-width: 480px;">
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>Someone asked to reset the password on your Smart CV Generator account.
         Enter this code on the reset page. It works for ${ttlMinutes} minutes.</p>
      <p style="font-size: 28px; letter-spacing: 6px; font-weight: bold; margin: 24px 0;">
        ${code}
      </p>
      <p style="color: #475569; font-size: 14px;">If this was not you, you can ignore
         this email: nothing changes unless the code is entered.</p>
    </div>`;

  return { subject, text, html };
}

/**
 * Escapes the five characters HTML cares about. The name is the user's own
 * input and goes into markup, so it must not be able to close a tag.
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
