import 'react-native';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));
jest.mock('react-native-device-info', () => ({
  getBrand: jest.fn(), getModel: jest.fn(), getSystemVersion: jest.fn(), getVersion: jest.fn(),
}));
jest.mock('../src/API', () => ({ API: { putAuthAPI: jest.fn() } }));

import { shouldSendHeartbeat, HEARTBEAT_INTERVAL_MS } from '../src/utils/appHeartbeat';

describe('shouldSendHeartbeat (12h throttle)', () => {
  const now = 1_800_000_000_000;

  it('sends when never sent before', () => {
    expect(shouldSendHeartbeat(null, now)).toBe(true);
    expect(shouldSendHeartbeat(undefined, now)).toBe(true);
  });

  it('skips inside the interval, sends after it', () => {
    expect(shouldSendHeartbeat(String(now - HEARTBEAT_INTERVAL_MS + 1000), now)).toBe(false);
    expect(shouldSendHeartbeat(String(now - HEARTBEAT_INTERVAL_MS), now)).toBe(true);
  });
});
