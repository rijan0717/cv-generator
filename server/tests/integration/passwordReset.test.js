import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import request from 'supertest';

// No mail server in the tests: `sendMail` is replaced and each test reads
// the code out of the message it would have sent. Everything else in the
// module — the message builder in particular — is the real thing.
vi.mock('../../src/services/mailService.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, sendMail: vi.fn().mockResolvedValue({ messageId: 'test-message' }) };
});

const { createApp } = await import('../../src/app.js');
const { User } = await import('../../src/models/User.js');
const { PasswordReset } = await import('../../src/models/PasswordReset.js');
const { ActivityLog } = await import('../../src/models/ActivityLog.js');
const { env } = await import('../../src/config/env.js');
const { sendMail } = await import('../../src/services/mailService.js');
const { connectMemoryDb, clearMemoryDb, closeMemoryDb } = await import('../helpers/memoryDb.js');

const app = createApp();

const account = { name: 'Asha Rai', email: 'asha@example.com', password: 'password123' };

beforeAll(async () => {
  await connectMemoryDb();
  // Pretend an SMTP account is set up, so the service takes the "send"
  // branch rather than printing the code to the console.
  env.mail.host = 'smtp.test';
  env.mail.user = 'cvg@test';
  env.mail.pass = 'secret';
});

afterEach(async () => {
  await clearMemoryDb();
  vi.mocked(sendMail).mockClear();
});

afterAll(async () => {
  await closeMemoryDb();
});

/** Registers the account the tests reset. */
async function registerAccount(overrides = {}) {
  await request(app)
    .post('/api/auth/register')
    .send({ ...account, ...overrides });
}

/** Asks for a code and returns the six digits "emailed". */
async function requestCode(email = account.email) {
  const res = await request(app).post('/api/auth/forgot-password').send({ email });
  expect(res.status).toBe(200);
  const sent = vi.mocked(sendMail).mock.calls.at(-1)?.[0];
  return sent ? sent.text.match(/\b(\d{6})\b/)[1] : null;
}

/** Verifies a code and returns the reset token. */
async function verify(code, email = account.email) {
  return request(app).post('/api/auth/verify-otp').send({ email, code });
}

describe('POST /api/auth/forgot-password', () => {
  it('emails a six-digit code to a registered account', async () => {
    await registerAccount();
    const code = await requestCode();

    expect(code).toMatch(/^\d{6}$/);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0].to).toBe(account.email);

    // Only the hash is stored, never the code.
    const stored = await PasswordReset.findOne({}).select('+codeHash');
    expect(stored.codeHash).not.toContain(code);
    expect(stored.attempts).toBe(0);
  });

  it('gives the same reply for an unknown address, and sends nothing', async () => {
    await registerAccount();
    const known = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: account.email });
    vi.mocked(sendMail).mockClear();

    const unknown = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@example.com' });

    expect(unknown.status).toBe(200);
    expect(unknown.body.message).toBe(known.body.message);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('sends nothing to a blocked account but replies as if it had', async () => {
    await registerAccount();
    await User.updateOne({ email: account.email }, { status: 'blocked' });

    const res = await request(app).post('/api/auth/forgot-password').send({ email: account.email });

    expect(res.status).toBe(200);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('replaces an earlier code, so only the newest one works', async () => {
    await registerAccount();
    const first = await requestCode();
    const second = await requestCode();

    expect(await PasswordReset.countDocuments({})).toBe(1);
    expect((await verify(first)).status).toBe(400);
    expect((await verify(second)).status).toBe(200);
  });

  it('records the request in the activity log', async () => {
    await registerAccount();
    await requestCode();
    expect(await ActivityLog.countDocuments({ action: 'PASSWORD_RESET_REQUEST' })).toBe(1);
  });

  it('refuses an address that is not an email', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'nope' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/verify-otp', () => {
  it('returns a reset token for the right code', async () => {
    await registerAccount();
    const code = await requestCode();

    const res = await verify(code);

    expect(res.status).toBe(200);
    expect(typeof res.body.data.resetToken).toBe('string');
  });

  it('refuses a wrong code and counts the attempt', async () => {
    await registerAccount();
    await requestCode();

    const res = await verify('000000');

    expect(res.status).toBe(400);
    expect((await PasswordReset.findOne({})).attempts).toBe(1);
  });

  it('throws the code away after five wrong answers, even if the sixth is right', async () => {
    await registerAccount();
    const code = await requestCode();

    for (let i = 0; i < 5; i += 1) {
      // A wrong code that can never collide with the real one.
      await verify(code === '111111' ? '222222' : '111111');
    }

    expect(await PasswordReset.countDocuments({})).toBe(0);
    expect((await verify(code)).status).toBe(400);
  });

  it('refuses a code that has expired', async () => {
    await registerAccount();
    const code = await requestCode();
    await PasswordReset.updateOne({}, { expiresAt: new Date(Date.now() - 1000) });

    expect((await verify(code)).status).toBe(400);
  });

  it('refuses the same wording for an address with no account', async () => {
    const res = await verify('123456', 'nobody@example.com');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not valid/);
  });

  it('refuses a code that is not six digits', async () => {
    await registerAccount();
    expect((await verify('12345')).status).toBe(400);
    expect((await verify('abcdef')).status).toBe(400);
  });
});

describe('POST /api/auth/reset-password', () => {
  /** Runs steps one and two and returns the reset token. */
  async function getResetToken() {
    const code = await requestCode();
    const res = await verify(code);
    return res.body.data.resetToken;
  }

  it('sets the new password, which then logs in', async () => {
    await registerAccount();
    const resetToken = await getResetToken();

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, password: 'newpass456' });

    expect(res.status).toBe(200);

    const oldLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: account.email, password: account.password });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: account.email, password: 'newpass456' });
    expect(newLogin.status).toBe(200);

    expect(await ActivityLog.countDocuments({ action: 'PASSWORD_RESET' })).toBe(1);
  });

  it('gives a Google-only account its first password', async () => {
    await User.create({
      name: 'Google Person',
      email: account.email,
      googleId: 'g-1',
      hasPassword: false,
    });
    const resetToken = await getResetToken();

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, password: 'newpass456' });

    expect(res.status).toBe(200);
    const user = await User.findOne({ email: account.email });
    expect(user.hasPassword).toBe(true);
  });

  it('accepts a token only once', async () => {
    await registerAccount();
    const resetToken = await getResetToken();

    const first = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, password: 'newpass456' });
    const second = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, password: 'another789' });

    expect(first.status).toBe(200);
    expect(second.status).toBe(400);
  });

  it('refuses a login token in place of a reset token', async () => {
    await registerAccount();
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: account.email, password: account.password });
    const loginToken = login.headers['set-cookie'][0].split(';')[0].split('=')[1];

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken: loginToken, password: 'newpass456' });

    expect(res.status).toBe(400);
  });

  it('applies the password rules', async () => {
    await registerAccount();
    const resetToken = await getResetToken();

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, password: 'short' });

    expect(res.status).toBe(400);
    // Nothing was spent: the same token still works with a valid password.
    const retry = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, password: 'newpass456' });
    expect(retry.status).toBe(200);
  });

  it('refuses a new password that is the same as the current one', async () => {
    await registerAccount();
    const resetToken = await getResetToken();

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, password: account.password });

    expect(res.status).toBe(400);
    expect(res.body.errors?.[0]).toMatchObject({ field: 'password' });

    // Nothing was spent: the same token still works with a different password.
    const retry = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, password: 'newpass456' });
    expect(retry.status).toBe(200);
  });

  it('refuses a token whose record has been removed', async () => {
    await registerAccount();
    const resetToken = await getResetToken();
    await PasswordReset.deleteMany({});

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ resetToken, password: 'newpass456' });

    expect(res.status).toBe(400);
  });
});
