/**
 * Unit tests for the pure parts of the call-log sync:
 * SIM usage matching, personal-call filtering and dedupe-store merging.
 */
import 'react-native';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));
jest.mock('react-native-background-actions', () => ({
  isRunning: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
}));
jest.mock('../src/API', () => ({ API: { postAuthAPI: jest.fn(), postFileUploadAPI: jest.fn() } }));
jest.mock('react-native-blob-util', () => ({
  fs: { isDir: jest.fn(), lstat: jest.fn() },
}));
jest.mock('react-native-compressor', () => ({
  Audio: { compress: jest.fn() },
}));

import {
  usageForLog,
  annotateAndFilterLogs,
  selectNewLogs,
  withinSyncWindow,
  shouldHoldSyncForSimConfig,
  mergeUploadedLogs,
} from '../src/utils/callLogSync';

const SIMS = [
  { subscriptionId: '1', iccId: '8991000011112222333', usage: 'WORK' },
  { subscriptionId: '2', iccId: '8991000044445555666', usage: 'PERSONAL' },
];

describe('usageForLog', () => {
  it('matches by subscriptionId', () => {
    expect(usageForLog({ subscriptionId: 2 }, SIMS)).toBe('PERSONAL');
    expect(usageForLog({ subscriptionId: '1' }, SIMS)).toBe('WORK');
  });

  it('matches by phoneAccountId against iccId (exact and suffix)', () => {
    expect(usageForLog({ phoneAccountId: '8991000044445555666' }, SIMS)).toBe('PERSONAL');
    expect(usageForLog({ phoneAccountId: '000044445555666' }, SIMS)).toBe('PERSONAL');
  });

  it('defaults to BOTH (privacy-first: only lead calls stored) with no config, no match, or unknown SIM', () => {
    expect(usageForLog({ subscriptionId: 9 }, SIMS)).toBe('BOTH');
    expect(usageForLog({ subscriptionId: 1 }, [])).toBe('BOTH');
    expect(usageForLog({ phoneAccountId: null, subscriptionId: null }, SIMS)).toBe('BOTH');
  });
});

describe('annotateAndFilterLogs', () => {
  const logs = [
    { phoneNumber: '111', timestamp: '1', subscriptionId: 1, phoneAccountId: 'x' },
    { phoneNumber: '222', timestamp: '2', subscriptionId: 2, phoneAccountId: 'y' },
  ];

  it('drops PERSONAL SIM calls and annotates the rest', () => {
    const { uploadable, dropped } = annotateAndFilterLogs(logs, SIMS);
    expect(dropped).toHaveLength(1);
    expect(dropped[0].phoneNumber).toBe('222');
    expect(uploadable).toHaveLength(1);
    expect(uploadable[0]).toMatchObject({
      phoneNumber: '111',
      simUsage: 'WORK',
      simSubscriptionId: '1',
    });
    // Raw identifiers shouldn't go to the server payload.
    expect(uploadable[0].phoneAccountId).toBeUndefined();
  });

  it('sends BOTH SIM calls annotated as BOTH', () => {
    const sims = [{ subscriptionId: '1', usage: 'BOTH' }];
    const { uploadable, dropped } = annotateAndFilterLogs(
      [{ phoneNumber: '111', timestamp: '1', subscriptionId: 1 }],
      sims,
    );
    expect(dropped).toHaveLength(0);
    expect(uploadable[0].simUsage).toBe('BOTH');
  });

  it('drops BLOCKED SIM calls', () => {
    const sims = [{ subscriptionId: '1', usage: 'BLOCKED' }];
    const { uploadable, dropped } = annotateAndFilterLogs(
      [{ phoneNumber: '111', timestamp: '1', subscriptionId: 1 }],
      sims,
    );
    expect(uploadable).toHaveLength(0);
    expect(dropped).toHaveLength(1);
  });

  it('without any config everything uploads as BOTH (server keeps lead calls only)', () => {
    const { uploadable, dropped } = annotateAndFilterLogs(logs, []);
    expect(uploadable).toHaveLength(2);
    expect(dropped).toHaveLength(0);
    expect(uploadable.every((log) => log.simUsage === 'BOTH')).toBe(true);
  });
});

describe('selectNewLogs', () => {
  it('filters out logs whose timestamp was already handled', () => {
    const stored = [{ timestamp: '1' }];
    const logs = [{ timestamp: '1' }, { timestamp: '2' }];
    expect(selectNewLogs(logs, stored)).toEqual([{ timestamp: '2' }]);
  });
});

describe('shouldHoldSyncForSimConfig (privacy: first sync before SIM setup)', () => {
  it('holds sync on dual SIM with no saved config', () => {
    expect(shouldHoldSyncForSimConfig([{}, {}], [])).toBe(true);
    expect(shouldHoldSyncForSimConfig([{}, {}], null)).toBe(true);
  });

  it('does not hold once config is saved', () => {
    expect(shouldHoldSyncForSimConfig([{}, {}], [{ usage: 'WORK' }])).toBe(false);
  });

  it('does not hold on single SIM or unknown SIM info', () => {
    expect(shouldHoldSyncForSimConfig([{}], [])).toBe(false);
    expect(shouldHoldSyncForSimConfig([], [])).toBe(false);
    expect(shouldHoldSyncForSimConfig(null, null)).toBe(false);
  });
});

describe('withinSyncWindow', () => {
  it('drops logs older than 7 days, keeps recent ones', () => {
    const now = 1_000_000_000_000;
    const day = 24 * 60 * 60 * 1000;
    const recent = { timestamp: String(now - 2 * day) };
    const old = { timestamp: String(now - 8 * day) };
    expect(withinSyncWindow([recent, old], now)).toEqual([recent]);
  });

  it('drops logs with missing/invalid timestamps', () => {
    expect(withinSyncWindow([{ timestamp: 'abc' }, {}], 1_000_000)).toEqual([]);
  });
});

describe('mergeUploadedLogs', () => {
  it('merges instead of overwriting (regression: logout re-upload)', () => {
    const stored = [{ timestamp: '1' }, { timestamp: '2' }];
    const handled = [{ timestamp: '3' }];
    const merged = mergeUploadedLogs(stored, handled);
    expect(merged.map((l) => l.timestamp)).toEqual(['3', '2', '1']);
  });

  it('dedupes and caps at the limit, keeping the newest', () => {
    const stored = Array.from({ length: 5 }, (_, i) => ({ timestamp: String(i) }));
    const handled = [{ timestamp: '4' }, { timestamp: '10' }];
    const merged = mergeUploadedLogs(stored, handled, 3);
    expect(merged.map((l) => l.timestamp)).toEqual(['10', '4', '3']);
  });
});
