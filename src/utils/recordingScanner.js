/**
 * Finds the OEM call-recording file for a given call.
 *
 * Brands store auto-recordings in different folders; we check the known paths
 * and match files by modified-time against the call window, preferring files
 * whose name contains the dialed number.
 */
import ReactNativeBlobUtil from 'react-native-blob-util';

// Known auto call-recording folders by brand (all under internal storage).
export const RECORDING_DIRS = [
  '/storage/emulated/0/Recordings/Call', // Samsung One UI
  '/storage/emulated/0/Call', // Samsung (older)
  '/storage/emulated/0/MIUI/sound_recorder/call_rec', // Xiaomi / Redmi / Poco
  '/storage/emulated/0/Music/Recordings/Call Recordings', // Oppo / Realme / OnePlus (ColorOS)
  '/storage/emulated/0/Record/Call', // Vivo / iQOO
  '/storage/emulated/0/Record/PhoneRecord', // OnePlus (older OxygenOS)
  '/storage/emulated/0/Sounds/CallRecord', // misc OEMs
  '/storage/emulated/0/PhoneRecord', // misc OEMs
];

// How far a file's modified time may be from the call window.
const MATCH_WINDOW_MS = 90 * 1000;

const digitsOnly = (value) => String(value || '').replace(/\D/g, '');

/**
 * Pick the recording file for a call from a directory listing.
 * Pure function (unit-tested). `files`: [{filename, path, size, lastModified}].
 * Returns the best match or null.
 */
export function matchRecordingToCall(files, call, windowMs = MATCH_WINDOW_MS) {
  const callStart = Number(call?.timestamp);
  if (!callStart || isNaN(callStart)) {
    return null;
  }
  const callEnd = callStart + (Number(call?.duration) || 0) * 1000;

  const candidates = (files || []).filter((file) => {
    const modified = Number(file?.lastModified);
    return (
      Number(file?.size) > 0 &&
      !isNaN(modified) &&
      modified >= callStart - windowMs &&
      modified <= callEnd + windowMs
    );
  });
  if (candidates.length === 0) {
    return null;
  }

  // Recordings are usually written at call end — closest wins.
  const closestTo = (list) =>
    list.reduce((best, file) =>
      Math.abs(Number(file.lastModified) - callEnd) <
      Math.abs(Number(best.lastModified) - callEnd)
        ? file
        : best,
    );

  const number10 = digitsOnly(call?.phoneNumber).slice(-10);
  if (number10) {
    const byNumber = candidates.filter((file) =>
      digitsOnly(file?.filename).includes(number10),
    );
    if (byNumber.length > 0) {
      return closestTo(byNumber);
    }
  }
  return closestTo(candidates);
}

/** Scan the known recording folders for the file matching `call`. */
export async function findRecordingForCall(call) {
  for (const dir of RECORDING_DIRS) {
    try {
      const isDir = await ReactNativeBlobUtil.fs.isDir(dir);
      if (!isDir) {
        continue;
      }
      const entries = await ReactNativeBlobUtil.fs.lstat(dir);
      const files = (entries || []).filter((entry) => entry.type === 'file');
      const match = matchRecordingToCall(files, call);
      if (match) {
        return match;
      }
    } catch (error) {
      // Folder missing or unreadable on this brand — try the next one.
    }
  }
  return null;
}
