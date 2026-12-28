/**
 * App heartbeat: tells the server which phone this employee uses (brand,
 * model, dialer — recording debuggability) and that the app is installed
 * and alive (firstSeenAt/lastSeenAt power the web "installed/active" view).
 * Sent at most once every 12 hours.
 */
import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DeviceInfo from 'react-native-device-info';
import { API } from '../API';
import { END_POINT } from '../API/UrlProvider';

export const HEARTBEAT_SENT_AT_KEY = '@app_heartbeat_sent_at';
export const HEARTBEAT_INTERVAL_MS = 12 * 60 * 60 * 1000;

/** Pure (unit-tested). */
export function shouldSendHeartbeat(lastSentAt, now = Date.now()) {
  return !lastSentAt || now - Number(lastSentAt) >= HEARTBEAT_INTERVAL_MS;
}

export async function sendAppHeartbeat(sessionId) {
  if (Platform.OS !== 'android' || !sessionId) {
    return;
  }
  try {
    const lastSentAt = await AsyncStorage.getItem(HEARTBEAT_SENT_AT_KEY);
    if (!shouldSendHeartbeat(lastSentAt)) {
      return;
    }
    const { CallLogModule } = NativeModules;
    let dialerPackage = '';
    let simCount;
    try {
      dialerPackage = (await CallLogModule?.getDefaultDialer?.()) || '';
    } catch (error) {
      // optional field
    }
    try {
      simCount = ((await CallLogModule?.getSimInfo?.()) || []).length;
    } catch (error) {
      // optional field
    }
    const body = {
      brand: DeviceInfo.getBrand(),
      model: DeviceInfo.getModel(),
      osVersion: DeviceInfo.getSystemVersion(),
      appVersion: DeviceInfo.getVersion(),
      dialerPackage,
    };
    if (typeof simCount === 'number') {
      body.simCount = simCount;
    }
    API.putAuthAPI(
      JSON.stringify(body),
      END_POINT.afterAuth.appHeartbeat,
      sessionId,
      null,
      async (res) => {
        if (res?.status) {
          await AsyncStorage.setItem(HEARTBEAT_SENT_AT_KEY, String(Date.now()));
        }
      },
    );
  } catch (error) {
    console.log('[heartbeat] failed:', error?.message);
  }
}
