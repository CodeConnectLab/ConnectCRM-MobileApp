/**
 * Call-log background sync.
 *
 * Extracted from SplashScreen so Login can also start the sync right after a
 * successful sign-in (previously it only started on a cold start).
 *
 * Phase 1 additions:
 * - Per-SIM filtering: PERSONAL/BLOCKED SIM calls never leave the phone;
 *   BOTH SIM calls are sent with simUsage 'BOTH' (server keeps only
 *   lead-matched ones); WORK / unknown SIMs sync as before.
 * - Dedupe store is merged (not overwritten) so logout/edge cases don't
 *   re-upload old calls.
 * - An in-flight guard so two upload loops can't run at once.
 */
import { NativeModules, Platform, PermissionsAndroid } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BackgroundActions from 'react-native-background-actions';
import { API } from '../API';
import { END_POINT } from '../API/UrlProvider';
import { enqueueRecordingsForCalls, processRecordingQueue } from './recordingUpload';

const { CallLogModule } = NativeModules;

export const SIM_CONFIG_KEY = 'simConfig';
const UPLOADED_LOGS_KEY = 'uploadedLogs';
// Dedupe memory: how many sent timestamps we remember.
const UPLOADED_LOGS_CAP = 1000;

export const taskOptions = {
  taskName: 'UploadCallLogs',
  taskTitle: 'Uploading Call Logs',
  taskDesc: 'Syncing your call history',
  taskIcon: {
    name: 'ic_launcher',
    type: 'mipmap',
  },
  color: '#FF0000',
  linkingURI: 'yourapp://call-logs',
  delay: 5000, // 5 seconds between checks
  batchSize: 500, // Number of logs to fetch at once
};

// Sleep function
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** If callLogPermissionGranted is false, skip background sync; undefined preserves legacy behavior. */
export function shouldStartCallLogBackgroundSync(permissionsHandled, callLogPermissionGranted) {
  if (!permissionsHandled || Platform.OS !== 'android') {
    return false;
  }
  if (callLogPermissionGranted === false) {
    return false;
  }
  return true;
}

export function isCallLogPermissionError(error) {
  const msg = String(error?.message ?? error ?? '');
  return (
    msg.includes('SecurityException') ||
    msg.includes('READ_CALL_LOG') ||
    msg.includes('WRITE_CALL_LOG') ||
    msg.includes('Permission Denial') ||
    msg.includes('CallLogProvider')
  );
}

/**
 * Which usage a call log falls under, per the saved SIM config.
 * Matches by subscriptionId first, then phoneAccountId vs iccId (OEMs store
 * either in the call log). No config / no match / single SIM without config
 * → WORK, so no data is ever silently lost.
 */
export function usageForLog(log, sims) {
  // Privacy-first default: with no saved SIM config (single-SIM phones, or an
  // unmatched SIM) calls sync as BOTH — the server then stores only the calls
  // that match a CRM lead, so personal calls never reach the company.
  if (!Array.isArray(sims) || sims.length === 0) {
    return 'BOTH';
  }
  const match = sims.find((sim) => {
    if (
      log?.subscriptionId != null &&
      sim?.subscriptionId != null &&
      String(log.subscriptionId) === String(sim.subscriptionId)
    ) {
      return true;
    }
    if (log?.phoneAccountId && sim?.iccId) {
      return (
        log.phoneAccountId === sim.iccId ||
        log.phoneAccountId.endsWith(sim.iccId) ||
        sim.iccId.endsWith(log.phoneAccountId)
      );
    }
    return false;
  });
  return match?.usage || 'BOTH';
}

/**
 * Split logs into uploadable (annotated with simUsage/simSubscriptionId) and
 * dropped (PERSONAL/BLOCKED — these never leave the phone).
 */
export function annotateAndFilterLogs(logs, sims) {
  const uploadable = [];
  const dropped = [];
  for (const log of logs || []) {
    const usage = usageForLog(log, sims);
    if (usage === 'PERSONAL' || usage === 'BLOCKED') {
      dropped.push(log);
      continue;
    }
    const { phoneAccountId, subscriptionId, ...rest } = log;
    uploadable.push({
      ...rest,
      simUsage: usage,
      simSubscriptionId: subscriptionId != null ? String(subscriptionId) : undefined,
    });
  }
  return { uploadable, dropped };
}

/** Logs whose timestamp we haven't handled yet. */
export function selectNewLogs(callLogs, storedLogs) {
  return (callLogs || []).filter(
    (log) => !(storedLogs || []).some((storedLog) => storedLog?.timestamp === log?.timestamp)
  );
}

/**
 * On a dual-SIM phone with no saved SIM settings, hold the sync entirely.
 * Single SIM (or unknown — no READ_PHONE_STATE) keeps the old behaviour.
 */
export function shouldHoldSyncForSimConfig(simInfo, sims) {
  return (simInfo || []).length > 1 && !(sims || []).length;
}

/** Only calls from the last SYNC_WINDOW_DAYS ever leave the phone (first install must not upload months of old history). */
export const SYNC_WINDOW_DAYS = 7;

export function withinSyncWindow(callLogs, now = Date.now()) {
  const cutoff = now - SYNC_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  return (callLogs || []).filter((log) => Number(log?.timestamp) >= cutoff);
}

/**
 * Merge handled timestamps into the dedupe store (newest first, capped).
 * The old code overwrote the store with the latest fetch, which re-uploaded
 * history after logout or when a batch straddled the fetch window.
 */
export function mergeUploadedLogs(storedLogs, handledLogs, cap = UPLOADED_LOGS_CAP) {
  const seen = new Set();
  const merged = [];
  for (const log of [...(handledLogs || []), ...(storedLogs || [])]) {
    const timestamp = log?.timestamp;
    if (!timestamp || seen.has(timestamp)) {
      continue;
    }
    seen.add(timestamp);
    merged.push({ timestamp });
  }
  merged.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
  return merged.slice(0, cap);
}

export async function loadSimConfig() {
  try {
    const raw = await AsyncStorage.getItem(SIM_CONFIG_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed?.sims) ? parsed.sims : [];
  } catch (error) {
    console.error('Error reading sim config:', error);
    return [];
  }
}

// In-flight guard: one upload at a time, across all callers.
let uploadInFlight = false;

export const uploadCallLogs = async () => {
  if (uploadInFlight) {
    return;
  }
  uploadInFlight = true;
  try {
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,
      );
      if (!granted) {
        return;
      }
    }

    const storedLogs = JSON.parse(await AsyncStorage.getItem(UPLOADED_LOGS_KEY)) || [];
    const sessionId = JSON.parse(await AsyncStorage.getItem('sessionId'));

    if (!sessionId) {
      console.log('No session ID available, skipping upload');
      return;
    }

    if (!CallLogModule?.getCallLogs) {
      console.error('CallLogModule is not properly initialized');
      return;
    }

    // Privacy: on a dual-SIM phone, don't upload anything until the user has
    // saved their SIM settings — otherwise the first sync (right after login)
    // sends personal-SIM calls before they got a chance to mark the SIM.
    const sims = await loadSimConfig();
    let simInfo = [];
    try {
      simInfo = (await CallLogModule.getSimInfo?.()) || [];
    } catch (error) {
      simInfo = [];
    }
    if (shouldHoldSyncForSimConfig(simInfo, sims)) {
      console.log('[callSync] dual SIM, no SIM settings yet — holding sync');
      return;
    }

    const callLogs = await CallLogModule.getCallLogs(
      'ALL CALLS',
      'simType',
      taskOptions.batchSize,
    );

    if (!callLogs || callLogs.length === 0) {
      console.log('No call logs available');
      return;
    }

    const newLogs = selectNewLogs(withinSyncWindow(callLogs), storedLogs);
    if (newLogs.length === 0) {
      return;
    }

    const { uploadable, dropped } = annotateAndFilterLogs(newLogs, sims);

    if (uploadable.length === 0) {
      // Everything new was personal — remember it so we don't reprocess.
      if (dropped.length > 0) {
        await AsyncStorage.setItem(
          UPLOADED_LOGS_KEY,
          JSON.stringify(mergeUploadedLogs(storedLogs, dropped)),
        );
      }
      return;
    }

    console.log(`Uploading ${uploadable.length} new call logs (${dropped.length} kept private)`);

    const body = JSON.stringify(uploadable);
    await API.postAuthAPI(
      body,
      END_POINT.afterAuth.CallHistory,
      sessionId,
      null,
      async (res) => {
        if (res?.data) {
          await AsyncStorage.setItem(
            UPLOADED_LOGS_KEY,
            JSON.stringify(mergeUploadedLogs(storedLogs, [...uploadable, ...dropped])),
          );
          console.log(`Successfully uploaded ${uploadable.length} call logs`);
          // Queue recording uploads for calls the server linked to a lead.
          try {
            await enqueueRecordingsForCalls(res?.data?.savedCalls);
          } catch (error) {
            console.log('Could not queue recordings:', error?.message);
          }
        }
      },
    );
  } catch (error) {
    if (isCallLogPermissionError(error)) {
      return;
    }
    console.error('Error in uploadCallLogs:', error);
    throw error;
  } finally {
    uploadInFlight = false;
  }
};

const uploadCallLogsTask = async (taskData) => {
  while (BackgroundActions.isRunning()) {
    try {
      await uploadCallLogs();
      // At most one recording upload per tick, so the loop stays responsive.
      await processRecordingQueue();
      await sleep(taskData?.delay || taskOptions.delay);
    } catch (error) {
      if (!isCallLogPermissionError(error)) {
        console.error('Error in background task:', error);
      }
      await sleep(taskOptions.delay);
    }
  }
};

export const setupBackgroundTask = async () => {
  try {
    if (await BackgroundActions.isRunning()) {
      await BackgroundActions.stop();
    }

    await BackgroundActions.start(uploadCallLogsTask, {
      ...taskOptions,
      parameters: {
        delay: taskOptions.delay,
        batchSize: taskOptions.batchSize,
      },
    });
    console.log('Background task started successfully');
  } catch (error) {
    console.error('Failed to start background task:', error);
  }
};
