// Demo OTP provider: sends nothing. The code is returned to the app, which shows it on screen
// labelled "Demo OTP — no SMS sent". Never use this provider where real verification is claimed.
export default {
  name: 'demo',
  isDemo: true,
  async send(_phone, code) {
    return { demoCode: code };
  },
};
