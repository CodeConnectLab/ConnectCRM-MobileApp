/**
 * "How to send recordings" — visual, step-by-step guide.
 *
 * Top card adapts to the phone: Google Phone app (manual share needed) vs an
 * OEM dialer (auto upload, share is a backup). The steps below draw small
 * mock UI of each tap so employees can follow without reading much.
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  NativeModules,
  Platform,
} from 'react-native';
import DeviceInfo from 'react-native-device-info';
import MainContainer from '../../../components/MainContainer';
import { COLORS } from '../../../styles/themes';
import { recordingInstructionsForBrand } from '../CallTrackingSetup';

const { CallLogModule } = NativeModules;

const GOOGLE_DIALER = 'com.google.android.dialer';

/** Small ring that marks "tap here" inside the mock visuals. */
const TapTarget = ({ children }) => (
  <View style={styles.tapTarget}>{children}</View>
);

const Step = ({ number, title, text, children }) => (
  <View style={styles.stepCard}>
    <View style={styles.stepHeader}>
      <View style={styles.stepBadge}>
        <Text style={styles.stepBadgeText}>{number}</Text>
      </View>
      <Text style={styles.stepTitle}>{title}</Text>
    </View>
    {text ? <Text style={styles.stepText}>{text}</Text> : null}
    {children}
  </View>
);

const RecordingGuide = () => {
  const [googleDialer, setGoogleDialer] = useState(false);
  const brand = DeviceInfo.getBrand();

  useEffect(() => {
    if (Platform.OS !== 'android' || !CallLogModule?.getDefaultDialer) {
      return;
    }
    CallLogModule.getDefaultDialer()
      .then((pkg) => setGoogleDialer(pkg === GOOGLE_DIALER))
      .catch(() => {});
  }, []);

  return (
    <MainContainer
      HaderName={'Send Recordings'}
      screenType={3}
      backgroundColor={COLORS.White}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}>
        {googleDialer ? (
          <View style={styles.banner}>
            <Text style={styles.bannerTitle}>📱 This phone needs 2 extra taps</Text>
            <Text style={styles.bannerText}>
              Your phone uses the Google Phone app, which keeps recordings
              private. After a customer call, share the recording to ConnectCRM
              — it takes a few seconds. Follow the steps below.
            </Text>
          </View>
        ) : (
          <View style={[styles.banner, styles.bannerGood]}>
            <Text style={styles.bannerTitle}>✅ Good news — uploads are automatic</Text>
            <Text style={styles.bannerText}>
              On this phone, recordings of your lead calls upload by themselves.
              Just keep call recording ON: {recordingInstructionsForBrand(brand)}
              {'\n\n'}If a recording ever doesn't show up in the CRM, you can
              send it manually with the steps below.
            </Text>
          </View>
        )}

        <Step
          number="1"
          title="Open the call in your Phone app"
          text="After talking to your customer, open the Phone app and tap that call in Recents.">
          <View style={styles.mock}>
            <View style={styles.mockRow}>
              <View style={styles.mockAvatar}>
                <Text style={styles.mockAvatarText}>R</Text>
              </View>
              <View style={styles.mockRowBody}>
                <Text style={styles.mockName}>Ramesh (Lead)</Text>
                <Text style={styles.mockSub}>Outgoing · 2:45 PM · 3 min</Text>
              </View>
              <TapTarget>
                <Text style={styles.mockChevron}>›</Text>
              </TapTarget>
            </View>
          </View>
        </Step>

        <Step
          number="2"
          title="Tap the recording, then Share"
          text='Open "Listen to recording" and tap the Share icon.'>
          <View style={styles.mock}>
            <View style={styles.mockRow}>
              <Text style={styles.mockPlay}>▶</Text>
              <View style={styles.mockRowBody}>
                <Text style={styles.mockName}>Call recording</Text>
                <Text style={styles.mockSub}>0:58</Text>
              </View>
              <TapTarget>
                <Text style={styles.mockShare}>⇪</Text>
              </TapTarget>
            </View>
          </View>
        </Step>

        <Step
          number="3"
          title="Choose ConnectCRM"
          text="In the share menu, pick ConnectCRM.">
          <View style={styles.mock}>
            <View style={styles.mockShareSheet}>
              <View style={styles.mockApp}>
                <View style={styles.mockAppIcon} />
                <Text style={styles.mockAppName}>WhatsApp</Text>
              </View>
              <View style={styles.mockApp}>
                <View style={styles.mockAppIcon} />
                <Text style={styles.mockAppName}>Gmail</Text>
              </View>
              <View style={styles.mockApp}>
                <TapTarget>
                  <View style={[styles.mockAppIcon, styles.mockAppIconCrm]}>
                    <Text style={styles.mockAppIconText}>C</Text>
                  </View>
                </TapTarget>
                <Text style={[styles.mockAppName, styles.mockAppNameCrm]}>ConnectCRM</Text>
              </View>
            </View>
          </View>
        </Step>

        <Step
          number="4"
          title="Confirm the call and attach"
          text="ConnectCRM opens with the right call already selected. Just tap Attach recording.">
          <View style={styles.mock}>
            <View style={[styles.mockRow, styles.mockOptionSelected]}>
              <View style={styles.mockRadio} />
              <View style={styles.mockRowBody}>
                <Text style={styles.mockName}>98765 43210</Text>
                <Text style={styles.mockSub}>Today, 2:45 PM · 3:00 min</Text>
              </View>
            </View>
            <TapTarget>
              <View style={styles.mockButton}>
                <Text style={styles.mockButtonText}>Attach recording</Text>
              </View>
            </TapTarget>
          </View>
        </Step>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            ✔ The recording reaches the CRM in 1–2 minutes, attached to the
            lead.{'\n'}
            🔒 Only calls with your leads can be attached — your personal calls
            never appear here.{'\n'}
            ⏱ Just finished the call? Wait a minute for it to sync, then share.
          </Text>
        </View>
      </ScrollView>
    </MainContainer>
  );
};

const ORANGE = '#f59e0b';

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 14,
  },
  banner: {
    backgroundColor: '#Eef4ff',
    borderRadius: 12,
    padding: 14,
  },
  bannerGood: {
    backgroundColor: '#ECFDF3',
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
    lineHeight: 19,
  },
  stepCard: {
    borderWidth: 1,
    borderColor: '#D2D6D6',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.Black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    color: COLORS.White,
    fontWeight: '700',
    fontSize: 14,
  },
  stepTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.Black,
  },
  stepText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 18,
  },
  mock: {
    backgroundColor: '#F6F6F6',
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  mockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.White,
    borderRadius: 8,
    padding: 10,
  },
  mockRowBody: {
    flex: 1,
  },
  mockAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#C7D2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockAvatarText: {
    fontWeight: '700',
    color: '#3730A3',
  },
  mockName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.Black,
  },
  mockSub: {
    fontSize: 11,
    color: '#777',
  },
  mockChevron: {
    fontSize: 20,
    color: COLORS.Black,
    paddingHorizontal: 6,
  },
  mockPlay: {
    fontSize: 16,
    color: COLORS.Black,
  },
  mockShare: {
    fontSize: 18,
    color: COLORS.Black,
    paddingHorizontal: 4,
  },
  mockShareSheet: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  mockApp: {
    alignItems: 'center',
    gap: 6,
    width: 86,
  },
  mockAppIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#D1D5DB',
  },
  mockAppIconCrm: {
    backgroundColor: COLORS.Black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockAppIconText: {
    color: COLORS.White,
    fontWeight: '700',
    fontSize: 18,
  },
  mockAppName: {
    fontSize: 11,
    color: '#555',
  },
  mockAppNameCrm: {
    fontWeight: '700',
    color: COLORS.Black,
  },
  mockOptionSelected: {
    borderWidth: 1,
    borderColor: COLORS.Black,
  },
  mockRadio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: COLORS.Black,
    backgroundColor: COLORS.Black,
  },
  mockButton: {
    backgroundColor: COLORS.Black,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  mockButtonText: {
    color: COLORS.White,
    fontSize: 13,
    fontWeight: '700',
  },
  tapTarget: {
    borderWidth: 2,
    borderColor: ORANGE,
    borderRadius: 24,
    padding: 3,
  },
  footer: {
    backgroundColor: '#F6F6F6',
    borderRadius: 12,
    padding: 14,
  },
  footerText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 21,
  },
});

export default RecordingGuide;
