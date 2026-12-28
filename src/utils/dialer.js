import { NativeModules, Platform } from 'react-native';

export const GOOGLE_DIALER_PACKAGE = 'com.google.android.dialer';

/**
 * True when the phone's default dialer is the Google Phone app — the one
 * dialer whose recordings our scanner can never read, so the manual
 * "Share to ConnectCRM" guide is only worth showing there.
 */
export async function isGoogleDialer() {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    const pkg = await NativeModules.CallLogModule?.getDefaultDialer?.();
    return pkg === GOOGLE_DIALER_PACKAGE;
  } catch (error) {
    return false;
  }
}
