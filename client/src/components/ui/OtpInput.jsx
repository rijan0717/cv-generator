import { useId, useRef } from 'react';

/**
 * A one-time-code entry made of separate single-digit boxes, instead of one
 * text field.
 *
 * It is still a single controlled string underneath — `value` is the digits
 * typed so far, `onChange` receives the updated string — so a page using it
 * does not need to change how it stores or submits the code, only how it is
 * typed in.
 *
 * Typing a digit moves focus to the next box; Backspace on an empty box
 * steps back to the previous one. Pasting the whole code (from a clipboard,
 * a password manager, or a phone's "fill from SMS" suggestion) into any box
 * fills every box at once — the paste is read as a block of digits and
 * spread across the group, not dropped into a single cell.
 *
 * @param {{
 *   value: string,
 *   onChange: (value: string) => void,
 *   length?: number,
 *   autoFocus?: boolean,
 *   label?: string,
 *   error?: string,
 * }} props
 */
export default function OtpInput({
  value,
  onChange,
  length = 6,
  autoFocus = false,
  label = 'Six-digit code',
  error,
}) {
  const groupId = useId();
  const errorId = `${groupId}-error`;
  const inputRefs = useRef([]);

  const digits = Array.from({ length }, (_, index) => value[index] ?? '');

  /** Keeps only digits, and never more of them than the boxes can hold. */
  function sanitize(raw) {
    return raw.replace(/\D/g, '').slice(0, length);
  }

  function focusBox(index) {
    inputRefs.current[index]?.focus();
    inputRefs.current[index]?.select();
  }

  /**
   * One box changed. A single keystroke lands here as one digit, but a
   * phone's SMS-autofill suggestion or a password manager can also drop
   * the whole code into whichever box happened to be focused, so anything
   * longer than one character is treated the same way a paste would be.
   */
  function handleChange(index, raw) {
    const digitsOnly = raw.replace(/\D/g, '');

    if (digitsOnly.length > 1) {
      applyPaste(index, digitsOnly);
      return;
    }

    const next = digits.slice();
    next[index] = digitsOnly;
    onChange(next.join('').slice(0, length));

    if (digitsOnly && index < length - 1) {
      focusBox(index + 1);
    }
  }

  /** Spreads a block of digits across the boxes starting at `startIndex`. */
  function applyPaste(startIndex, digitsOnly) {
    const next = digits.slice();
    let cursor = startIndex;
    for (const digit of digitsOnly) {
      if (cursor >= length) break;
      next[cursor] = digit;
      cursor += 1;
    }
    onChange(next.join('').slice(0, length));
    focusBox(Math.min(cursor, length - 1));
  }

  function handlePaste(index, event) {
    event.preventDefault();
    const pasted = sanitize(event.clipboardData.getData('text'));
    if (pasted) {
      applyPaste(index, pasted);
    }
  }

  function handleKeyDown(index, event) {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        // Clear the current box and stay put; a second press steps back.
        const next = digits.slice();
        next[index] = '';
        onChange(next.join(''));
        return;
      }
      if (index > 0) {
        event.preventDefault();
        const next = digits.slice();
        next[index - 1] = '';
        onChange(next.join(''));
        focusBox(index - 1);
      }
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusBox(index - 1);
    }
    if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault();
      focusBox(index + 1);
    }
  }

  return (
    <div>
      <span
        id={groupId}
        className="block text-sm font-medium text-slate-700 dark:text-slate-100"
      >
        {label}
      </span>

      <div
        role="group"
        aria-labelledby={groupId}
        aria-describedby={error ? errorId : undefined}
        className="mt-1 flex justify-between gap-2"
      >
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            value={digit}
            aria-label={`Digit ${index + 1} of ${length}`}
            aria-invalid={error ? 'true' : undefined}
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            autoFocus={autoFocus && index === 0}
            onChange={(event) => handleChange(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={(event) => handlePaste(index, event)}
            onFocus={(event) => event.target.select()}
            className={[
              'h-12 w-11 rounded-lg text-center text-lg font-semibold shadow-sm ring-1',
              'text-slate-900 dark:bg-navy-800 dark:text-slate-50',
              'focus:outline-none focus:ring-2',
              error
                ? 'ring-red-400 focus:ring-red-500'
                : 'ring-slate-300 focus:ring-slate-900 dark:ring-slate-600 dark:focus:ring-slate-100',
            ].join(' ')}
          />
        ))}
      </div>

      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-600 dark:text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
