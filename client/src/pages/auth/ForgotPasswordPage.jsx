import { useState } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import { useToast } from '../../context/useToast.js';
import { requestPasswordReset, verifyResetCode, resetPassword } from '../../api/auth.js';
import Button from '../../components/ui/Button.jsx';
import TextField from '../../components/ui/TextField.jsx';
import OtpInput from '../../components/ui/OtpInput.jsx';
import BrandMark, { BrandSpark } from '../../components/ui/BrandMark.jsx';
import { homePathFor } from '../../utils/homePath.js';

/**
 * Forgot-password page, in three steps on one route.
 *
 * One page rather than three because the steps share state — the email
 * from step one is needed in step two, and the reset token from step two
 * in step three — and carrying that through router state would lose it
 * on a refresh anyway. A refresh here simply starts again at step one,
 * which is the honest outcome: the code is still in the inbox.
 *
 * Validation is light, as on the login page: the server decides whether
 * a code is right, and its words are what get shown — except the one
 * check below that needs no round trip to explain: a new password that
 * repeats the current one is rejected under the field itself, the moment
 * the server says so, rather than folded into the page-wide banner.
 */
const STEPS = {
  EMAIL: 'email',
  CODE: 'code',
  PASSWORD: 'password',
};


export default function ForgotPasswordPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(STEPS.EMAIL);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // The one message that stays in the page rather than in a toast: the
  // "check your inbox" line, which the user needs to still be able to
  // read while they go and look.
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  // Kept apart from `error`: this one marks the new-password field itself
  // rather than the page, so it has to survive past the generic banner.
  const [passwordError, setPasswordError] = useState('');

  // Someone already logged in changes their password on the profile page.
  if (!isLoading && isAuthenticated) {
    return <Navigate to={homePathFor(user)} replace />;
  }

  /** Step one: ask for the code. */
  async function handleRequest(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      const message = await requestPasswordReset(email.trim());
      setNotice(message);
      setStep(STEPS.CODE);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  /** Step two: prove the code arrived. */
  async function handleVerify(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      const token = await verifyResetCode({ email: email.trim(), code: code.trim() });
      setResetToken(token);
      setNotice('');
      setStep(STEPS.PASSWORD);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  /** Step three: save the new password and go to the login page. */
  async function handleReset(event) {
    event.preventDefault();
    setPasswordError('');
    if (password !== confirm) {
      setError('The two passwords do not match');
      return;
    }
    setIsSubmitting(true);
    setError('');
    try {
      const message = await resetPassword({ resetToken, password });
      toast.success(message);
      navigate('/login', { replace: true });
    } catch (err) {
      // The server marks a password-rule failure or a repeat of the
      // current password against the "password" field specifically; any
      // other refusal (an expired code, a spent token) has nowhere to
      // point and goes in the page banner instead.
      const fieldMessage = err.response?.data?.errors?.find(
        (fieldError) => fieldError.field === 'password',
      )?.message;
      if (fieldMessage) {
        setPasswordError(fieldMessage);
      } else {
        setError(err.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  /** Back to step one, keeping the email so it need not be retyped. */
  function startAgain() {
    setStep(STEPS.EMAIL);
    setCode('');
    setNotice('');
    setError('');
    setPasswordError('');
  }

  const heading = {
    [STEPS.EMAIL]: 'Reset your password',
    [STEPS.CODE]: 'Enter the code',
    [STEPS.PASSWORD]: 'Choose a new password',
  }[step];

  const intro = {
    [STEPS.EMAIL]: 'Enter the email address on your account and we will send you a code.',
    [STEPS.CODE]: `We sent a six-digit code to ${email}. It works for 10 minutes.`,
    [STEPS.PASSWORD]: 'At least 8 characters, with a letter and a number.',
  }[step];

  return (
    <div className="min-h-full w-full bg-white dark:bg-navy-900 lg:grid lg:grid-cols-2">
      {/* A thin brand strip at the very top on a phone, where the panel
          below is hidden and there is otherwise nothing coloured on the
          page at all. */}
      <div className="h-1.5 cvg-gradient-bg-soft lg:hidden" aria-hidden="true" />

      {/* Left: a plain line about what the account is for, not a pitch —
          there is nothing to sell someone who already has an account.
          Dropped below the form on a narrow screen, where there is no
          room to show both at once. */}
      <div className="cvg-gradient-bg-soft hidden flex-col justify-between p-10 lg:flex lg:p-14">
        <Link to="/" className="inline-flex items-center gap-2.5 self-start">
          <BrandSpark className="h-9 w-9 rounded-xl" />
          <span className="text-xl font-semibold leading-none">SmartCV</span>
        </Link>

        <div className="max-w-xs space-y-4 text-lg leading-relaxed">
          <p>
            A CV builder with five templates, a strength score for every section, and a match
            score against any job description.
          </p>
          <p>It can also write the cover letter, automatically, from that same CV.</p>
        </div>

        <p className="max-w-xs text-xs opacity-70">
          Your account, your CVs — a reset code only ever goes to the email already on file.
        </p>
      </div>

      {/* Right: the form, centred in whatever space is left. The whole
          page on a phone; the right half of it once there is room for
          the panel beside it. */}
      <div className="flex flex-col justify-center px-4 py-12 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <BrandMark size="sm" className="mb-6 lg:hidden" />

          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {heading}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-100">{intro}</p>

          {notice && (
            <p
              role="status"
              className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-100"
            >
              {notice}
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-900/40 dark:text-red-100"
            >
              {error}
            </p>
          )}

          {step === STEPS.EMAIL && (
            <form onSubmit={handleRequest} className="mt-6 space-y-4" noValidate>
              <TextField
                label="Email address"
                type="email"
                name="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
              <Button type="submit" className="w-full" isLoading={isSubmitting}>
                {isSubmitting ? 'Sending' : 'Send code'}
              </Button>
            </form>
          )}

          {step === STEPS.CODE && (
            <form onSubmit={handleVerify} className="mt-6 space-y-4" noValidate>
              <OtpInput value={code} onChange={setCode} length={6} autoFocus />
              <Button
                type="submit"
                className="w-full"
                isLoading={isSubmitting}
                disabled={code.length !== 6}
              >
                {isSubmitting ? 'Checking' : 'Continue'}
              </Button>
              <button
                type="button"
                onClick={startAgain}
                className="w-full text-sm font-medium text-slate-600 dark:text-slate-100 underline"
              >
                Did not get it? Send a new code
              </button>
            </form>
          )}

          {step === STEPS.PASSWORD && (
            <form onSubmit={handleReset} className="mt-6 space-y-4" noValidate>
              <TextField
                label="New password"
                type="password"
                name="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setPasswordError('');
                }}
                autoComplete="new-password"
                error={passwordError}
                required
              />
              <TextField
                label="Confirm new password"
                type="password"
                name="confirm"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                required
              />
              <Button type="submit" className="w-full" isLoading={isSubmitting}>
                {isSubmitting ? 'Saving' : 'Change password'}
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-100">
            Remembered it?{' '}
            <Link to="/login" className="font-medium text-slate-900 dark:text-slate-50 underline">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

