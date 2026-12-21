import React, { useEffect, useState } from 'react';
import {
  Image,
  View,
  StyleSheet,
} from 'react-native';
import { connect } from 'react-redux';
import { useNavigation, CommonActions } from '@react-navigation/native';
import MainContainer from '../components/MainContainer';
import { ImagerHanlde } from '../utils/ImageProvider';
import { COLORS } from '../styles/themes';
import { VersionView } from '../utils';
import { ScreenIdentifiers } from '../routes';
import {
  setupBackgroundTask,
  shouldStartCallLogBackgroundSync,
} from '../utils/callLogSync';
import { sendAppHeartbeat } from '../utils/appHeartbeat';

const SplashScreen = ({
  authData,
  permissionsHandled = false,
  callLogPermissionGranted,
}) => {
  const navigation = useNavigation();
  const sessionId = authData?.sessionId;
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    console.log('SplashScreen mounted, sessionId:', sessionId);
    console.log('permissionsHandled:', permissionsHandled);

    if (
      shouldStartCallLogBackgroundSync(permissionsHandled, callLogPermissionGranted)
    ) {
      initializeBackgroundTasks();
    }

    // Initialize the app but don't navigate until permissions are handled
    initializeApp();

    return () => {
      console.log('SplashScreen unmounting');
    };
  }, [permissionsHandled, callLogPermissionGranted]);

  // Device/installed-active check-in; throttled to once per 12h inside.
  useEffect(() => {
    sendAppHeartbeat(sessionId);
  }, [sessionId]);

  // Effect to handle navigation after everything is ready
  useEffect(() => {
    // If both initialization is done AND permissions are handled, then navigate
    if (isInitialized && permissionsHandled) {
      // Add a small delay for better UX
      setTimeout(() => {
        handleNavigation();
      }, 1000);
    }
  }, [isInitialized, permissionsHandled]);

  const initializeApp = async () => {
    try {
      // Add a small delay to show the splash screen
      setTimeout(() => {
        setIsInitialized(true);
      }, 2000);
    } catch (error) {
      console.error('Error in app initialization:', error);
      setIsInitialized(true);
    }
  };

  const initializeBackgroundTasks = async () => {
    try {
      // Set up background tasks now that we have permission
      await setupBackgroundTask();
    } catch (error) {
      console.error('Error setting up background tasks:', error);
    }
  };

  const handleNavigation = () => {
    const targetScreen = sessionId ? ScreenIdentifiers.Dashboard : ScreenIdentifiers.LoginScreen;
    console.log('Navigating to:', targetScreen);

    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: targetScreen }],
      }),
    );
  };

  return (
    <MainContainer
      screenType={0}
      backgroundColor={COLORS.lightWhite}
      paddingTop={0}
    >
      <View style={styles.container}>
        <Image
          source={ImagerHanlde.logo}
          resizeMode="contain"
          style={styles.splashImg}
        />
      </View>
      {VersionView()}
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashImg: {
    width: 250,
    height: 80,
    alignSelf: 'center',
  },
});

const mapStateToProps = (state) => ({
  authData: state.AuthReducer,
});

export default connect(mapStateToProps)(SplashScreen);
