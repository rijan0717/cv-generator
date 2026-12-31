import api from './axios.js';

/**
 * Registers a new account. The server sets the session cookie in its reply.
 * @param {{name: string, email: string, password: string}} payload
 * @returns {Promise<object>} The newly created user.
 */
export async function register(payload) {
  const { data } = await api.post('/api/auth/register', payload);
  return data.data.user;
}

/**
 * Logs in and starts a session.
 * @param {{email: string, password: string}} payload
 * @returns {Promise<object>} The logged-in user.
 */
export async function login(payload) {
  const { data } = await api.post('/api/auth/login', payload);
  return data.data.user;
}

/**
 * Signs in, or creates an account, with the ID token from Google's button.
 * @param {string} credential - The Google ID token.
 * @returns {Promise<{user: object, isNew: boolean}>} The user, and whether
 *   the account was created just now.
 */
export async function googleLogin(credential) {
  const { data } = await api.post('/api/auth/google', { credential });
  return data.data;
}

/**
 * Step one of a password reset: asks the server to email a code. The reply
 * is the same whether or not the address has an account.
 * @param {string} email
 * @returns {Promise<string>} The server's neutral message, to show as is.
 */
export async function requestPasswordReset(email) {
  const { data } = await api.post('/api/auth/forgot-password', { email });
  return data.message;
}

/**
 * Step two: proves the code arrived. The reset token it returns is what
 * the final step takes, so the code is only ever sent once.
 * @param {{email: string, code: string}} payload
 * @returns {Promise<string>} The short-lived reset token.
 */
export async function verifyResetCode(payload) {
  const { data } = await api.post('/api/auth/verify-otp', payload);
  return data.data.resetToken;
}

/**
 * Step three: saves the new password against the reset token.
 * @param {{resetToken: string, password: string}} payload
 * @returns {Promise<string>} The server's confirmation message.
 */
export async function resetPassword(payload) {
  const { data } = await api.post('/api/auth/reset-password', payload);
  return data.message;
}

/**
 * Ends the session by asking the server to clear the cookie.
 * @returns {Promise<void>}
 */
export async function logout() {
  await api.post('/api/auth/logout');
}

/**
 * Asks the server who the current user is. Used on start-up to find out
 * whether a cookie the browser already holds is still valid.
 * @returns {Promise<object>} The current user.
 */
export async function getCurrentUser() {
  const { data } = await api.get('/api/auth/me');
  return data.data.user;
}

/**
 * Updates the logged-in user's display name.
 * @param {{name: string}} payload
 * @returns {Promise<object>} The updated user.
 */
export async function updateProfile(payload) {
  const { data } = await api.put('/api/users/me', payload);
  return data.data.user;
}

/**
 * Changes the logged-in user's password.
 * @param {{currentPassword: string, newPassword: string}} payload
 * @returns {Promise<void>}
 */
export async function changePassword(payload) {
  await api.put('/api/users/me/password', payload);
}

/**
 * Uploads a new avatar image.
 * @param {File} file - The image chosen by the user.
 * @returns {Promise<object>} The updated user.
 */
export async function uploadAvatar(file) {
  const formData = new FormData();
  formData.append('avatar', file);

  const { data } = await api.post('/api/users/me/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.data.user;
}

/**
 * Records the one-time account type choice.
 * @param {'jobseeker'|'employer'} accountType
 * @returns {Promise<object>} The updated user.
 */
export async function setAccountType(accountType) {
  const { data } = await api.patch('/api/users/me/account-type', { accountType });
  return data.data.user;
}
