/**
 * "Share to ConnectCRM" landing screen.
 *
 * Opened when the user shares a call recording into the app (Google Dialer →
 * recording → Share). Shows the recent lead-linked calls as candidates, with
 * the call closest to the file's modified time preselected; confirming puts
 * the file on the normal recording upload queue.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import MainContainer from '../../../components/MainContainer';
import { COLORS } from '../../../styles/themes';
import { showToast } from '../../../components/showToast';
import {
  loadRecentLinkedCalls,
  pickBestCandidate,
  enqueueSharedRecording,
} from '../../../utils/recordingUpload';

const CANDIDATE_WINDOW_MS = 48 * 60 * 60 * 1000;

function formatDuration(seconds) {
  const total = Number(seconds) || 0;
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')} min`;
}

function formatCallTime(timestamp) {
  const date = new Date(Number(timestamp));
  return isNaN(date.getTime()) ? '' : date.toLocaleString();
}

const AttachRecording = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { path, name, lastModified } = route.params || {};

  const [candidates, setCandidates] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const recent = await loadRecentLinkedCalls();
      const cutoff = Date.now() - CANDIDATE_WINDOW_MS;
      const fresh = recent
        .filter((call) => Number(call.timestamp) >= cutoff)
        .sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
      setCandidates(fresh);
      const best = pickBestCandidate(fresh, Number(lastModified) || 0);
      setSelectedId(best?.callId || null);
      setLoaded(true);
    })();
  }, [lastModified]);

  const handleAttach = async () => {
    const call = candidates.find((candidate) => candidate.callId === selectedId);
    if (!call || !path) {
      return;
    }
    await enqueueSharedRecording(call, path);
    showToast('Recording attached — uploading in background.', 'Attached', 'OK');
    navigation.goBack();
  };

  return (
    <MainContainer
      HaderName={'Attach Recording'}
      screenType={3}
      backgroundColor={COLORS.White}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}>
        <View style={styles.fileCard}>
          <Text style={styles.fileLabel}>Shared recording</Text>
          <Text style={styles.fileName}>{name || 'Audio file'}</Text>
        </View>

        {loaded && candidates.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.emptyTitle}>No recent CRM call found</Text>
            <Text style={styles.emptyText}>
              Recordings can only be attached to calls with your leads from the
              last 2 days. If the call just ended, wait a minute for it to sync
              and share the recording again.
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.question}>Which call is this recording for?</Text>
            {candidates.map((call) => {
              const selected = call.callId === selectedId;
              return (
                <Pressable
                  key={call.callId}
                  style={[styles.option, selected && styles.optionSelected]}
                  onPress={() => setSelectedId(call.callId)}>
                  <View style={[styles.radio, selected && styles.radioSelected]} />
                  <View style={styles.optionTextWrap}>
                    <Text style={styles.optionTitle}>{call.phoneNumber || 'Unknown number'}</Text>
                    <Text style={styles.optionDescription}>
                      {formatCallTime(call.timestamp)} · {formatDuration(call.duration)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
            {candidates.length > 0 && (
              <Pressable
                style={[styles.attachButton, !selectedId && styles.attachButtonDisabled]}
                disabled={!selectedId}
                onPress={handleAttach}>
                <Text style={styles.attachButtonText}>Attach recording</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 12,
  },
  fileCard: {
    backgroundColor: '#Eef4ff',
    borderRadius: 12,
    padding: 14,
  },
  fileLabel: {
    fontSize: 12,
    color: '#555',
    marginBottom: 2,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.Black,
  },
  question: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.Black,
    marginTop: 4,
  },
  card: {
    borderWidth: 1,
    borderColor: '#D2D6D6',
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.Black,
  },
  emptyText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 18,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D2D6D6',
  },
  optionSelected: {
    borderColor: COLORS.Black,
    backgroundColor: '#F6F6F6',
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#999',
    marginTop: 2,
  },
  radioSelected: {
    borderColor: COLORS.Black,
    backgroundColor: COLORS.Black,
  },
  optionTextWrap: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.Black,
  },
  optionDescription: {
    fontSize: 12,
    color: '#555',
    marginTop: 2,
  },
  attachButton: {
    backgroundColor: COLORS.Black,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  attachButtonDisabled: {
    opacity: 0.6,
  },
  attachButtonText: {
    color: COLORS.White,
    fontSize: 16,
    fontWeight: '700',
  },
});

export default AttachRecording;
