import { describe, it, expect } from 'vitest';
import { generateResetCode } from '../../src/services/passwordResetService.js';
import { buildPasswordResetMail } from '../../src/services/mailService.js';

describe('generateResetCode', () => {
  it('is always exactly six digits, with leading zeros kept', () => {
    for (let i = 0; i < 500; i += 1) {
      expect(generateResetCode()).toMatch(/^\d{6}$/);
    }
  });

  it('does not repeat itself in a short run', () => {
    const codes = new Set(Array.from({ length: 200 }, generateResetCode));
    // 200 draws from a million: a repeat is possible but vanishingly rare,
    // and a generator that repeated often would fail this loudly.
    expect(codes.size).toBeGreaterThan(190);
  });
});

describe('buildPasswordResetMail', () => {
  const mail = buildPasswordResetMail({ name: 'Asha Rai', code: '042517', ttlMinutes: 10 });

  it('puts the code in the subject, the text and the html', () => {
    expect(mail.subject).toContain('042517');
    expect(mail.text).toContain('042517');
    expect(mail.html).toContain('042517');
  });

  it('greets by first name and says how long the code lasts', () => {
    expect(mail.text).toMatch(/^Hi Asha,/);
    expect(mail.text).toContain('10 minutes');
  });

  it('escapes a name that contains markup', () => {
    const risky = buildPasswordResetMail({ name: '<b>Bob</b>', code: '000000', ttlMinutes: 10 });
    expect(risky.html).not.toContain('<b>Bob</b>');
    expect(risky.html).toContain('&lt;b&gt;Bob&lt;/b&gt;');
  });
});
