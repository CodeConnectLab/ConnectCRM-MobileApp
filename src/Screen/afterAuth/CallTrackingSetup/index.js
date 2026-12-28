/**
 * One-time call-tracking onboarding, shown after the first login.
 *
 * Walks the employee through: permissions → SIM Work/Personal choice (dual-SIM
 * only) → turning on the phone brand's call recording → a test-call check.
 * Marked done via the AuthReducer.firstTime flag (dispatchFirstTime).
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
} from 'react-native';
import { connect } from 'react-redux';
import { useNavigation, CommonActions } from '@react-navigation/native';
import DeviceInfo from 'react-native-device-info';
import MainContainer from '../../../components/MainContainer';
import { COLORS } from '../../../styles/themes';
import { ScreenIdentifiers } from '../../../routes';
import { dispatchFirstTime } from '../../../redux/actionDispatchers/auth-dispatchers';
import { requestAllPermissionsAtOnce } from '../../../utils/Permissions';
import { showToast } from '../../../components/showToast';

const { CallLogModule } = NativeModules;

/** Where to switch on auto call recording, per phone brand. */
export function recordingInstructionsForBrand(brand) {
  const b = String(brand || '').toLowerCase();
  if (b.includes('samsung')) {
    return 'Open the Phone app → ⋮ menu → Settings → Record calls → turn ON "Auto record calls".';
  }
  if (b.includes('xiaomi') || b.includes('redmi') || b.includes('poco')) {
    return 'Open the Phone/Dialer app → Settings → Call recording → turn ON "Record calls automatically".';
  }
  if (b.includes('vivo') || b.includes('iqoo')) {
    return 'Open the Phone app → Settings → Call recording → turn ON "Auto record all calls".';
  }
  if (b.includes('oppo') || b.includes('realme') || b.includes('oneplus')) {
    return 'Open the Phone app → Settings → Call recording → turn ON "Auto record".';
  }
  return 'Open your Phone app → Settings → look for "Call recording" and turn on auto recording. If your dialer has no recording option, ask your manager for help.';
}

const CallTrackingSetup = () => {
  const navigation = useNavigation();
  const [permissionsOk, setPermissionsOk] = useState(false);
  const [isDualSim, setIsDualSim] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [googleDialer, setGoogleDialer] = useState(false);
  const brand = DeviceInfo.getBrand();

  const checkPermissions = async () => {
    if (Platform.OS !== 'android') return;
    const callLog = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,
    );
    const phoneState = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE,
    );
    setPermissionsOk(callLog && phoneState);
    if (phoneState && CallLogModule?.getSimInfo) {
      try {
        const sims = await CallLogModule.getSimInfo();
        setIsDualSim((sims || []).length > 1);
      } catch (error) {
        console.error('Error reading SIM info:', error);
      }
    }
  };

  useEffect(() => {
    checkPermissions();
    // Google Dialer keeps recordings private — no app can upload them.
    (async () => {
      try {
        const dialer = await CallLogModule?.getDefaultDialer?.();
        setGoogleDialer(dialer === 'com.google.android.dialer');
      } catch (error) {
        setGoogleDialer(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGrantPermissions = async () => {
    await requestAllPermissionsAtOnce();
    await checkPermissions();
  };

  const handleTestCall = async () => {
    try {
      if (!CallLogModule?.getCallLogs) {
        setTestResult({ ok: false, text: 'Call log is not available on this device.' });
        return;
      }
      const logs = await CallLogModule.getCallLogs('ALL CALLS', 'simType', 1);
      const latest = logs && logs[0];
      if (!latest) {
        setTestResult({
          ok: false,
          text: 'No call found yet. Make a short call to any number, then tap Verify again.',
        });
        return;
      }
      const ageMinutes = (Date.now() - Number(latest.timestamp)) / 60000;
      if (ageMinutes <= 10) {
        // Include SIM details so SIM-mapping problems are visible right here.
        const simBits = [
          latest.simSlot,
          latest.subscriptionId != null ? `id ${latest.subscriptionId}` : null,
        ]
          .filter(Boolean)
          .join(', ');
        setTestResult({
          ok: true,
          text: `Found your call to ${latest.phoneNumber || 'a number'}${
            simBits ? ` (${simBits})` : ''
          } — tracking works!`,
        });
      } else {
        setTestResult({
          ok: false,
          text: 'Your last call is older than 10 minutes. Make a fresh short call, then tap Verify again.',
        });
      }
    } catch (error) {
      setTestResult({ ok: false, text: 'Could not read the call log. Check permissions above.' });
    }
  };

  const handleDone = () => {
    if (!permissionsOk) {
      showToast('Please grant permissions first — without them your calls are not counted.');
      return;
    }
    dispatchFirstTime();
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: ScreenIdentifiers.Dashboard }],
      }),
    );
  };

  return (
    <MainContainer
      HaderName={'Call Tracking Setup'}
      screenType={3}
      backgroundColor={COLORS.White}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          Your work deserves credit. A quick one-time setup makes sure every
          call you make is counted in your performance.
        </Text>

        <View style={styles.card}>
          <Text style={styles.stepTitle}>
            {permissionsOk ? '✅' : '1️⃣'} Allow permissions
          </Text>
          <Text style={styles.stepText}>
            Call log and phone access are needed to count your calls.
          </Text>
          {!permissionsOk && (
            <Pressable style={styles.actionButton} onPress={handleGrantPermissions}>
              <Text style={styles.actionButtonText}>Grant permissions</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.stepTitle}>
            2️⃣ {isDualSim ? 'Set up your SIMs' : 'Choose how your SIM is used'}
          </Text>
          <Text style={styles.stepText}>
            {isDualSim
              ? 'Tell us which SIM you use for work. Personal SIM calls never leave your phone.'
              : 'By default only calls with your CRM leads are saved — personal calls never reach the company. Using a company phone? Pick Work so every call counts.'}
          </Text>
          <Pressable
            style={styles.actionButton}
            onPress={() => navigation.navigate(ScreenIdentifiers.SimSettings)}>
            <Text style={styles.actionButtonText}>Open SIM settings</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.stepTitle}>3️⃣ Turn on call recording</Text>
          {googleDialer ? (
            <>
              <Text style={styles.stepText}>
                This phone uses the Google Phone app, which keeps call
                recordings private — they cannot upload automatically. To send
                one to the CRM: open the Phone app → the call → Listen to
                recording → Share → ConnectCRM. Your calls are tracked and
                counted normally either way.
              </Text>
              <Pressable
                style={styles.actionButton}
                onPress={() => navigation.navigate(ScreenIdentifiers.RecordingGuide)}>
                <Text style={styles.actionButtonText}>See step-by-step guide</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.stepText}>{recordingInstructionsForBrand(brand)}</Text>
              <Text style={styles.stepHint}>
                Also turn OFF Wi-Fi calling (phone Settings → Connections) — calls
                made over Wi-Fi cannot be recorded.
              </Text>
            </>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.stepTitle}>
            {testResult?.ok ? '✅' : '4️⃣'} Test it
          </Text>
          <Text style={styles.stepText}>
            Make a short call to any number, come back, and tap Verify.
          </Text>
          {testResult && (
            <Text style={[styles.testResult, { color: testResult.ok ? '#1a7f37' : '#b35900' }]}>
              {testResult.text}
            </Text>
          )}
          <Pressable style={styles.actionButton} onPress={handleTestCall}>
            <Text style={styles.actionButtonText}>Verify my last call</Text>
          </Pressable>
        </View>

        <Pressable style={styles.doneButton} onPress={handleDone}>
          <Text style={styles.doneButtonText}>Done</Text>
        </Pressable>
      </ScrollView>
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 14,
  },
  intro: {
    fontSize: 14,
    color: '#333',
    lineHeight: 20,
  },
  card: {
    borderWidth: 1,
    borderColor: '#D2D6D6',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.Black,
  },
  stepText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 18,
  },
  stepHint: {
    fontSize: 12,
    color: '#555',
    lineHeight: 16,
  },
  testResult: {
    fontSize: 13,
    fontWeight: '600',
  },
  actionButton: {
    borderWidth: 1,
    borderColor: COLORS.Black,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  actionButtonText: {
    color: COLORS.Black,
    fontSize: 14,
    fontWeight: '600',
  },
  doneButton: {
    backgroundColor: COLORS.Black,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  doneButtonText: {
    color: COLORS.White,
    fontSize: 16,
    fontWeight: '700',
  },
});

const mapStateToProps = (state) => ({
  authData: state.AuthReducer,
});

export default connect(mapStateToProps)(CallTrackingSetup);
