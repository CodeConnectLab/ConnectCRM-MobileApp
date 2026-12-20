/**
 * Per-SIM Work/Personal settings.
 *
 * - Single-SIM (or no READ_PHONE_STATE): no choices — the SIM is used as the
 *   Work SIM and the screen just says so.
 * - Dual-SIM: each SIM can be Work / Work + Personal / Personal / Block.
 *   PERSONAL and BLOCKED calls never leave the phone; BOTH calls are stored
 *   by the server only when they match a lead (see callLogSync.js).
 *
 * Saved to AsyncStorage ('simConfig') for the sync filter, and mirrored to the
 * backend (PUT sim-config) so the config survives reinstalls.
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  NativeModules,
  PermissionsAndroid,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { connect } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MainContainer from '../../../../components/MainContainer';
import { COLORS } from '../../../../styles/themes';
import { showToast } from '../../../../components/showToast';
import { API } from '../../../../API';
import { END_POINT } from '../../../../API/UrlProvider';
import { SIM_CONFIG_KEY } from '../../../../utils/callLogSync';

const { CallLogModule } = NativeModules;

const USAGE_OPTIONS = [
  {
    value: 'WORK',
    title: 'Work',
    description: 'Calls sync to CRM and count in your performance.',
  },
  {
    value: 'BOTH',
    title: 'Work + Personal',
    description:
      'Only calls with your customers/leads are saved. Your personal calls are never recorded or sent to the company.',
  },
  {
    value: 'PERSONAL',
    title: 'Personal',
    description: 'Calls stay only on your phone, never shared.',
  },
  {
    value: 'BLOCKED',
    title: 'Block',
    description: 'Ignore this SIM completely.',
  },
];

/** Fetch active SIMs from the device, asking for READ_PHONE_STATE if needed. */
async function detectSims() {
  if (Platform.OS !== 'android' || !CallLogModule?.getSimInfo) return [];
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE,
      {
        title: 'SIM Detection',
        message: 'This app needs phone access to detect your SIM cards.',
        buttonPositive: 'OK',
        buttonNegative: 'Cancel',
      },
    );
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) return [];
    return (await CallLogModule.getSimInfo()) || [];
  } catch (error) {
    console.error('Error detecting SIMs:', error);
    return [];
  }
}

const SimSettings = ({ authData }) => {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sims, setSims] = useState([]);

  useEffect(() => {
    (async () => {
      const detected = await detectSims();
      let savedSims = [];
      try {
        const raw = await AsyncStorage.getItem(SIM_CONFIG_KEY);
        savedSims = raw ? JSON.parse(raw)?.sims || [] : [];
      } catch (error) {
        console.error('Error reading saved sim config:', error);
      }
      const savedUsage = new Map(
        savedSims.map((sim) => [String(sim.subscriptionId), sim.usage]),
      );
      setSims(
        detected.map((sim) => ({
          subscriptionId: String(sim.subscriptionId),
          slotIndex: sim.slotIndex,
          carrierName: sim.carrierName || sim.displayName || `SIM ${sim.slotIndex + 1}`,
          iccId: sim.iccId || '',
          label: `SIM ${sim.slotIndex + 1}`,
          usage: savedUsage.get(String(sim.subscriptionId)) || 'WORK',
        })),
      );
      setLoading(false);
    })();
  }, []);

  const setUsage = (subscriptionId, usage) => {
    setSims((current) =>
      current.map((sim) =>
        sim.subscriptionId === subscriptionId ? { ...sim, usage } : sim,
      ),
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await AsyncStorage.setItem(SIM_CONFIG_KEY, JSON.stringify({ sims }));
    } catch (error) {
      setSaving(false);
      showToast('Could not save SIM settings.');
      return;
    }
    // The sync filter reads the on-phone copy; the server copy is only a
    // backup mirror, so don't make the user wait for the network.
    API.putAuthAPI(
      JSON.stringify({
        sims: sims.map(({ subscriptionId, slotIndex, carrierName, label, usage }) => ({
          subscriptionId,
          slotIndex,
          carrierName,
          label,
          usage,
        })),
      }),
      END_POINT.afterAuth.simConfig,
      authData?.sessionId,
      null,
      (res) => {
        if (!res?.status) {
          console.log('[simConfig] server mirror failed:', res?.message);
        }
      },
    );
    showToast('SIM settings saved.', 'Saved', 'OK');
    navigation.goBack();
  };

  const renderBody = () => {
    if (loading) {
      return <ActivityIndicator size="large" color={COLORS.Black} style={styles.loader} />;
    }

    if (sims.length <= 1) {
      return (
        <View style={styles.card}>
          <Text style={styles.simTitle}>
            {sims.length === 1 ? sims[0].carrierName : 'No SIM detected'}
          </Text>
          <Text style={styles.infoText}>
            {sims.length === 1
              ? 'You have one SIM — it is used as your Work SIM. Calls from it sync to CRM and count in your performance.'
              : 'SIM details are not available. Calls will sync as Work SIM calls.'}
          </Text>
        </View>
      );
    }

    return (
      <>
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>Your work deserves credit</Text>
          <Text style={styles.bannerText}>
            Every Work SIM call counts in your performance. Keep the SIM you
            call customers from as Work — otherwise your calls won't show in
            your reports.
          </Text>
        </View>

        {sims.map((sim) => (
          <View key={sim.subscriptionId} style={styles.card}>
            <Text style={styles.simTitle}>
              {sim.label} — {sim.carrierName}
            </Text>
            {USAGE_OPTIONS.map((option) => {
              const selected = sim.usage === option.value;
              return (
                <Pressable
                  key={option.value}
                  style={[styles.option, selected && styles.optionSelected]}
                  onPress={() => setUsage(sim.subscriptionId, option.value)}>
                  <View style={[styles.radio, selected && styles.radioSelected]} />
                  <View style={styles.optionTextWrap}>
                    <Text style={styles.optionTitle}>{option.title}</Text>
                    <Text style={styles.optionDescription}>{option.description}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}

        <Pressable
          style={[styles.saveButton, saving && styles.saveButtonDisabled]}
          disabled={saving}
          onPress={handleSave}>
          <Text style={styles.saveButtonText}>{saving ? 'Saving...' : 'Save'}</Text>
        </Pressable>
      </>
    );
  };

  return (
    <MainContainer
      HaderName={'SIM Settings'}
      screenType={3}
      backgroundColor={COLORS.White}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}>
        {renderBody()}
      </ScrollView>
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 16,
  },
  loader: {
    marginTop: 40,
  },
  banner: {
    backgroundColor: '#Eef4ff',
    borderRadius: 12,
    padding: 14,
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.Black,
    marginBottom: 4,
  },
  bannerText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 18,
  },
  card: {
    borderWidth: 1,
    borderColor: '#D2D6D6',
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  simTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.Black,
  },
  infoText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 18,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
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
    lineHeight: 16,
    marginTop: 2,
  },
  saveButton: {
    backgroundColor: COLORS.Black,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: COLORS.White,
    fontSize: 16,
    fontWeight: '700',
  },
});

const mapStateToProps = (state) => ({
  authData: state.AuthReducer,
});

export default connect(mapStateToProps)(SimSettings);
