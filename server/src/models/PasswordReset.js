/**
 * PasswordReset model: one emailed reset code, while it is live.
 *
 * The flow is in three steps — ask for a code, prove you received it,
 * choose a new password — and this document is what links them. It is
 * created at step one, checked at step two and marked used at step three.
 *
 * What is stored is a bcrypt hash of the code, never the code itself. A
 * reset code is a password that happens to be six digits long, and it is
 * treated like one: someone who reads the database gets nothing they can
 * type into the form. The only copy in clear text is the one in the email.
 *
 * Each document deletes itself after `expiresAt` (a MongoDB TTL index),
 * so there is no clean-up job and no pile of stale codes.
 */
import mongoose from 'mongoose';

/** How long a code may be used after it is sent. */
export const RESET_CODE_TTL_MINUTES = 10;

/**
 * Wrong answers allowed before the code is thrown away. Six digits is a
 * million possibilities; five guesses makes the chance of one landing
 * 0.0005 percent, with the rate limiter on top of that.
 */
export const RESET_CODE_MAX_ATTEMPTS = 5;

const passwordResetSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    /** bcrypt hash of the six-digit code. Never the code. */
    codeHash: {
      type: String,
      required: true,
      select: false,
    },

    /** Wrong answers so far. Compared with RESET_CODE_MAX_ATTEMPTS. */
    attempts: {
      type: Number,
      default: 0,
    },

    /** Set once the code has been verified, so it cannot be verified twice. */
    verifiedAt: {
      type: Date,
      default: null,
    },

    /** Set once a new password has been saved from it. One reset per code. */
    usedAt: {
      type: Date,
      default: null,
    },

    /** Kept for tracing a run of requests, never shown. */
    ip: {
      type: String,
      default: '',
    },

    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + RESET_CODE_TTL_MINUTES * 60 * 1000),
    },
  },
  { timestamps: true },
);

// MongoDB removes the document itself once `expiresAt` passes.
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/** Step two looks the live code up by account, newest first. */
passwordResetSchema.index({ user: 1, createdAt: -1 });

export const PasswordReset =
  mongoose.models.PasswordReset ?? mongoose.model('PasswordReset', passwordResetSchema);
export default PasswordReset;
