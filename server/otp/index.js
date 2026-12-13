import demo from './demo.js';

/**
 * OTP providers. Each one is `{ name, isDemo, send(phone, code) }`:
 * - `send` delivers the code (e.g. SMS) and resolves when the provider accepted it, or throws.
 * - Only a provider with `isDemo: true` may return `{ demoCode }`; the server passes that to the app.
 *
 * To add a real SMS provider (MSG91, Twilio, Exotel…): create `otp/<name>.js` exporting that shape,
 * register it below, and set OTP_PROVIDER=<name>. Code generation, hashing, expiry, attempt limits
 * and resend throttling stay in auth.js and do not change.
 */
const PROVIDERS = { demo };

export function getOtpProvider(name = process.env.OTP_PROVIDER || 'demo') {
  const p = PROVIDERS[name];
  if (!p) throw new Error(`Unknown OTP_PROVIDER "${name}". Available: ${Object.keys(PROVIDERS).join(', ')}`);
  return p;
}
