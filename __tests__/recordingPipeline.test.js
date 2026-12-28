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
  fs: { isDir: jest.fn(), lstat: jest.fn(), unlink: jest.fn() },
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
  mergeRecentLinkedCalls,
  pickBestCandidate,
  addSharedToQueue,
  canCompress,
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

describe('Share to ConnectCRM helpers', () => {
  const linked = (callId, offsetMs) => ({
    callId,
    phoneNumber: '111',
    timestamp: String(CALL_START + offsetMs),
    duration: 30,
  });

  describe('mergeRecentLinkedCalls', () => {
    it('dedupes by callId (newest data wins) and sorts newest first', () => {
      const existing = [linked('a', 0), linked('b', 1000)];
      const next = mergeRecentLinkedCalls(existing, [linked('b', 5000), linked('c', 2000)]);
      expect(next.map((c) => c.callId)).toEqual(['b', 'c', 'a']);
    });

    it('caps the list', () => {
      const existing = [linked('a', 0), linked('b', 1000)];
      const next = mergeRecentLinkedCalls(existing, [linked('c', 2000)], 2);
      expect(next.map((c) => c.callId)).toEqual(['c', 'b']);
    });
  });

  describe('pickBestCandidate', () => {
    const calls = [linked('old', 0), linked('mid', 60_000), linked('new', 120_000)];

    it('picks the call closest to the file mtime', () => {
      expect(pickBestCandidate(calls, CALL_START + 55_000).callId).toBe('mid');
    });

    it('falls back to the most recent call without an mtime', () => {
      expect(pickBestCandidate(calls, 0).callId).toBe('new');
    });

    it('returns null for no candidates', () => {
      expect(pickBestCandidate([], CALL_START)).toBeNull();
    });
  });

  describe('canCompress (WAV freezes the LAME encoder — never compress it)', () => {
    it('allows common compressed formats', () => {
      expect(canCompress('/x/rec.m4a')).toBe(true);
      expect(canCompress('/x/REC.MP3')).toBe(true);
      expect(canCompress('/x/call.amr')).toBe(true);
    });

    it('rejects wav and unknown formats', () => {
      expect(canCompress('/x/record-123.wav')).toBe(false);
      expect(canCompress('/x/noext')).toBe(false);
      expect(canCompress('')).toBe(false);
    });
  });

  describe('addSharedToQueue', () => {
    it('replaces a queued scanner item for the same call and resets attempts', () => {
      const queue = [
        { callId: 'a', attempts: 3, nextAttemptAt: 9 },
        { callId: 'b' },
      ];
      const next = addSharedToQueue(queue, linked('a', 0), '/cache/rec.m4a');
      expect(next.map((i) => i.callId)).toEqual(['b', 'a']);
      const shared = next[1];
      expect(shared.filePath).toBe('/cache/rec.m4a');
      expect(shared.attempts).toBe(0);
      expect(shared.nextAttemptAt).toBeUndefined();
    });
  });
});
