/**
 * Unit tests for the recording pipeline's pure parts: file↔call matching and
 * the upload queue helpers.
 */
import 'react-native';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));
jest.mock('react-native-blob-util', () => ({
  fs: { isDir: jest.fn(), lstat: jest.fn() },
}));
jest.mock('react-native-compressor', () => ({
  Audio: { compress: jest.fn() },
}));
jest.mock('../src/API', () => ({ API: { postFileUploadAPI: jest.fn() } }));

import { matchRecordingToCall } from '../src/utils/recordingScanner';
import {
  addToQueue,
  itemsFromSavedCalls,
  nextEligibleItem,
  backoffMs,
} from '../src/utils/recordingUpload';

const CALL_START = 1_700_000_000_000;
const call = {
  phoneNumber: '+91 98765 43210',
  timestamp: String(CALL_START),
  duration: 60, // ends at CALL_START + 60s
};

const file = (name, modifiedOffsetMs, size = 5000) => ({
  filename: name,
  path: `/x/${name}`,
  size,
  lastModified: CALL_START + modifiedOffsetMs,
});

describe('matchRecordingToCall', () => {
  it('matches a file modified at call end', () => {
    const files = [file('rec.m4a', 61_000)];
    expect(matchRecordingToCall(files, call)?.filename).toBe('rec.m4a');
  });

  it('rejects files outside the window', () => {
    const files = [file('old.m4a', -10 * 60_000), file('later.m4a', 10 * 60_000)];
    expect(matchRecordingToCall(files, call)).toBeNull();
  });

  it('prefers the file whose name contains the number', () => {
    const files = [
      file('random.m4a', 60_000),
      file('Call_9876543210_1.m4a', 65_000),
    ];
    expect(matchRecordingToCall(files, call)?.filename).toBe('Call_9876543210_1.m4a');
  });

  it('with several candidates picks the one closest to call end', () => {
    const files = [file('a.m4a', 0), file('b.m4a', 62_000)];
    expect(matchRecordingToCall(files, call)?.filename).toBe('b.m4a');
  });

  it('ignores empty files and bad timestamps', () => {
    expect(matchRecordingToCall([file('empty.m4a', 60_000, 0)], call)).toBeNull();
    expect(matchRecordingToCall([file('rec.m4a', 60_000)], { timestamp: 'nope' })).toBeNull();
  });
});

describe('itemsFromSavedCalls', () => {
  it('queues only lead-linked calls', () => {
    const saved = [
      { _id: 'a', leadId: 'L1', phoneNumber: '111', timestamp: new Date(CALL_START), duration: 30 },
      { _id: 'b', leadId: null, phoneNumber: '222', timestamp: new Date(CALL_START), duration: 30 },
    ];
    const items = itemsFromSavedCalls(saved);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ callId: 'a', duration: 30, attempts: 0 });
    expect(items[0].timestamp).toBe(String(CALL_START));
  });
});

describe('retry backoff (recordings appear on disk late)', () => {
  it('skips items still waiting out their delay, picks the eligible one', () => {
    const now = 100000;
    const queue = [
      { callId: 'a', nextAttemptAt: now + 5000 },
      { callId: 'b', nextAttemptAt: now - 1 },
      { callId: 'c' },
    ];
    expect(nextEligibleItem(queue, now).callId).toBe('b');
    expect(nextEligibleItem([queue[0]], now)).toBeUndefined();
  });

  it('backoff grows with attempts and caps at the last step', () => {
    expect(backoffMs(1)).toBe(30e3);
    expect(backoffMs(2)).toBe(60e3);
    expect(backoffMs(99)).toBe(30 * 60e3);
  });
});

describe('addToQueue', () => {
  it('skips callIds already queued', () => {
    const queue = [{ callId: 'a' }];
    const next = addToQueue(queue, [{ callId: 'a' }, { callId: 'b' }]);
    expect(next.map((i) => i.callId)).toEqual(['a', 'b']);
  });

  it('caps the queue, dropping the oldest', () => {
    const queue = [{ callId: 'a' }, { callId: 'b' }];
    const next = addToQueue(queue, [{ callId: 'c' }], 2);
    expect(next.map((i) => i.callId)).toEqual(['b', 'c']);
  });
});
