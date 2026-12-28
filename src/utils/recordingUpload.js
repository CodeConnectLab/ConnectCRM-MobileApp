/**
 * Offline-safe queue that uploads call recordings for lead-linked calls.
 *
 * Flow: after a call batch syncs, lead-linked calls are enqueued. Each
 * background tick processes ONE item: find the OEM recording file
 * (recordingScanner), compress it (react-native-compressor, AAC low quality),
 * and POST it to call-history/recording. Items retry up to MAX_ATTEMPTS
 * (recordings can appear on disk a little after the call ends).
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Audio } from 'react-native-compressor';
import { API } from '../API';
import { END_POINT } from '../API/UrlProvider';
import { findRecordingForCall } from './recordingScanner';

export const RECORDING_QUEUE_KEY = '@recording_upload_queue';
export const RECENT_LINKED_CALLS_KEY = '@recent_linked_calls';
const MAX_ATTEMPTS = 6;
const MAX_QUEUE_SIZE = 50;
const MAX_RECENT_LINKED_CALLS = 30;

// Spaced retries: OEM dialers write the recording file a little (sometimes
// minutes) after the call ends, so quick back-to-back retries always miss it.
const BACKOFF_MS = [30e3, 60e3, 2 * 60e3, 5 * 60e3, 15 * 60e3, 30 * 60e3];

export function backoffMs(attempts) {
  return BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)];
}

/** First queue item whose retry delay has elapsed. Pure (unit-tested). */
export function nextEligibleItem(queue, now = Date.now()) {
  return (queue || []).find(
    (item) => !item?.nextAttemptAt || item.nextAttemptAt <= now,
  );
}

/**
 * Add new queue items, skipping callIds already queued. Pure (unit-tested).
 * Oldest items are dropped past MAX_QUEUE_SIZE.
 */
export function addToQueue(queue, items, maxSize = MAX_QUEUE_SIZE) {
  const existing = new Set((queue || []).map((item) => item.callId));
  const added = (items || []).filter(
    (item) => item?.callId && !existing.has(item.callId),
  );
  return [...(queue || []), ...added].slice(-maxSize);
}

/** Queue items for the lead-linked calls of a just-uploaded batch. */
export function itemsFromSavedCalls(savedCalls) {
  return (savedCalls || [])
    .filter((call) => call && call._id && call.leadId)
    .map((call) => ({
      callId: String(call._id),
      phoneNumber: call.phoneNumber || '',
      timestamp: String(new Date(call.timestamp).getTime()),
      duration: Number(call.duration) || 0,
      attempts: 0,
    }));
}

async function loadQueue() {
  try {
    return JSON.parse(await AsyncStorage.getItem(RECORDING_QUEUE_KEY)) || [];
  } catch (error) {
    return [];
  }
}

async function saveQueue(queue) {
  await AsyncStorage.setItem(RECORDING_QUEUE_KEY, JSON.stringify(queue));
}

/**
 * Merge new linked calls into the recent list: dedupe by callId, newest
 * first, capped. These are the candidates the "Share to ConnectCRM" screen
 * offers. Pure (unit-tested).
 */
export function mergeRecentLinkedCalls(existing, items, maxSize = MAX_RECENT_LINKED_CALLS) {
  const incoming = new Set((items || []).map((item) => item.callId));
  return [...(items || []), ...(existing || []).filter((call) => !incoming.has(call.callId))]
    .sort((a, b) => Number(b.timestamp) - Number(a.timestamp))
    .slice(0, maxSize);
}

export async function loadRecentLinkedCalls() {
  try {
    return JSON.parse(await AsyncStorage.getItem(RECENT_LINKED_CALLS_KEY)) || [];
  } catch (error) {
    return [];
  }
}

export async function enqueueRecordingsForCalls(savedCalls) {
  const items = itemsFromSavedCalls(savedCalls);
  if (items.length === 0) {
    return;
  }
  const queue = await loadQueue();
  await saveQueue(addToQueue(queue, items));
  const recent = await loadRecentLinkedCalls();
  await AsyncStorage.setItem(
    RECENT_LINKED_CALLS_KEY,
    JSON.stringify(mergeRecentLinkedCalls(recent, items)),
  );
}

/**
 * Candidate whose call time is closest to the shared file's mtime; the most
 * recent call when no mtime is known. Pure (unit-tested).
 */
export function pickBestCandidate(calls, lastModified) {
  const sorted = [...(calls || [])].sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
  if (sorted.length === 0) {
    return null;
  }
  if (!lastModified) {
    return sorted[0];
  }
  return sorted.reduce((best, call) =>
    Math.abs(Number(call.timestamp) - lastModified) <
    Math.abs(Number(best.timestamp) - lastModified)
      ? call
      : best,
  );
}

/**
 * Queue a user-shared recording file for a call, replacing any scanner item
 * for the same call (the shared file is definitive). Pure (unit-tested).
 */
export function addSharedToQueue(queue, call, filePath, maxSize = MAX_QUEUE_SIZE) {
  const rest = (queue || []).filter((queued) => queued.callId !== call.callId);
  return [
    ...rest,
    {
      callId: call.callId,
      phoneNumber: call.phoneNumber || '',
      timestamp: String(call.timestamp),
      duration: Number(call.duration) || 0,
      attempts: 0,
      filePath,
    },
  ].slice(-maxSize);
}

export async function enqueueSharedRecording(call, filePath) {
  const queue = await loadQueue();
  await saveQueue(addSharedToQueue(queue, call, filePath));
}

// Formats the compressor handles reliably. WAV is deliberately excluded:
// the LAME-based encoder spins forever on WAV input, pinning the native
// modules thread at 100% and freezing the whole app (seen on device with a
// shared screen-recording .wav). Pure (unit-tested).
const COMPRESS_SAFE_EXTENSIONS = ['m4a', 'mp3', 'aac', 'amr', 'awb', 'ogg', 'opus', '3gp', 'mp4'];
export function canCompress(path) {
  const ext = String(path || '').split('.').pop().toLowerCase();
  return COMPRESS_SAFE_EXTENSIONS.includes(ext);
}

/** Compress to low-bitrate AAC; falls back to the original on failure. */
async function compressRecording(path) {
  if (!canCompress(path)) {
    console.log('[recording] skipping compression for', path);
    return path;
  }
  try {
    const source = path.startsWith('file://') ? path : `file://${path}`;
    return await Audio.compress(source, { quality: 'low' });
  } catch (error) {
    console.log('Recording compression failed, uploading original:', error?.message);
    return path;
  }
}

function uploadRecording(item, filePath, sessionId) {
  return new Promise((resolve) => {
    const formData = new FormData();
    const uri = filePath.startsWith('file://') ? filePath : `file://${filePath}`;
    const name = uri.split('/').pop() || 'recording.m4a';
    formData.append('file', { uri, name, type: 'audio/mp4' });
    formData.append('callHistoryId', item.callId);
    formData.append('durationSec', String(item.duration || 0));
    API.postFileUploadAPI(
      formData,
      END_POINT.afterAuth.callRecording,
      sessionId,
      null,
      (res) => resolve(!!res?.status),
    );
  });
}

/** Shared files live in app cache only until the upload is settled. */
async function cleanupSharedFile(item) {
  if (!item?.filePath) {
    return;
  }
  try {
    await ReactNativeBlobUtil.fs.unlink(item.filePath);
  } catch (error) {
    // best effort
  }
}

// One upload at a time, across all callers.
let processingInFlight = false;

/** Process at most one queued recording. Called from the background loop. */
export async function processRecordingQueue() {
  if (processingInFlight || Platform.OS !== 'android') {
    return;
  }
  processingInFlight = true;
  try {
    const queue = await loadQueue();
    if (queue.length === 0) {
      return;
    }
    const sessionId = JSON.parse(await AsyncStorage.getItem('sessionId'));
    if (!sessionId) {
      return;
    }

    const item = nextEligibleItem(queue);
    if (!item) {
      return; // everything is waiting out its retry delay
    }
    const rest = queue.filter((queued) => queued.callId !== item.callId);

    // Give up quietly after MAX_ATTEMPTS (no recording on this device /
    // recording off) — the call row itself is already saved.
    if ((item.attempts || 0) >= MAX_ATTEMPTS) {
      console.log('[recording] giving up on', item.callId, 'after', item.attempts, 'attempts');
      await saveQueue(rest);
      await cleanupSharedFile(item);
      return;
    }

    // Persist the attempt BEFORE compressing/uploading: if the attempt hangs
    // or kills the app (e.g. the compressor freezing on a bad file), the item
    // must not retry instantly on every launch and brick the app forever.
    const attempts = (item.attempts || 0) + 1;
    await saveQueue([
      ...rest,
      { ...item, attempts, nextAttemptAt: Date.now() + backoffMs(attempts) },
    ]);

    let done = false;
    try {
      // A user-shared file (Share to ConnectCRM) skips the OEM folder scan.
      const file = item.filePath ? { path: item.filePath } : await findRecordingForCall(item);
      if (file) {
        console.log('[recording] found file for', item.callId, file.path);
        const compressedPath = await compressRecording(file.path);
        done = await uploadRecording(item, compressedPath, sessionId);
        console.log('[recording] upload', item.callId, done ? 'OK' : 'FAILED');
      } else {
        console.log('[recording] no file yet for', item.callId, 'attempt', attempts);
      }
    } catch (error) {
      console.log('[recording] attempt failed:', item.callId, error?.message);
    }

    if (done) {
      const fresh = await loadQueue();
      await saveQueue(fresh.filter((queued) => queued.callId !== item.callId));
      await cleanupSharedFile(item);
    }
  } finally {
    processingInFlight = false;
  }
}
