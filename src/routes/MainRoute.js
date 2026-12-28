/* eslint-disable no-unused-vars */
import React, {useEffect, useState} from 'react';
import {AppState, NativeModules, Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {createStackNavigator} from '@react-navigation/stack';
import {NavigationContainer} from '@react-navigation/native';
import {navigationRef} from './RootNavigation';
import {ScreenIdentifiers, Screens} from '.';
import {
  horizontalAnimation,
  fadAnimation,
  horizontalLeftAnimation,
  verticalAnimation,
} from './AnimationUtils';

const Stack = createStackNavigator();

/**
 * Picks up audio shared into the app ("Share to ConnectCRM") and routes it to
 * the AttachRecording screen. Runs when navigation is ready (cold-start share)
 * and whenever the app comes back to the foreground (share while running).
 * Ignored when nobody is logged in.
 */
const navigateToAttachRecording = (shared, tries = 0) => {
  const current = navigationRef.current?.getCurrentRoute?.()?.name;
  // On cold start SplashScreen resets the stack a few seconds in, which would
  // wipe this screen — wait until the splash has routed somewhere else.
  if (!current || current === ScreenIdentifiers.SplashScreen) {
    if (tries < 20) {
      setTimeout(() => navigateToAttachRecording(shared, tries + 1), 1000);
    }
    return;
  }
  navigationRef.current?.navigate(ScreenIdentifiers.AttachRecording, shared);
};

const consumePendingSharedRecording = async () => {
  if (Platform.OS !== 'android') {return;}
  const {CallLogModule} = NativeModules;
  if (!CallLogModule?.getPendingSharedRecording) {return;}
  try {
    const shared = await CallLogModule.getPendingSharedRecording();
    if (!shared?.path) {return;}
    const sessionId = JSON.parse((await AsyncStorage.getItem('sessionId')) || 'null');
    if (!sessionId) {return;}
    navigateToAttachRecording(shared);
  } catch (error) {
    console.log('[recording] shared pickup failed:', error?.message);
  }
};

const SplashScreenWrapper = ({
  permissionsHandled,
  callLogPermissionGranted,
  ...props
}) => {
  return (
    <Screens.SplashScreen
      permissionsHandled={permissionsHandled}
      callLogPermissionGranted={callLogPermissionGranted}
      {...props}
    />
  );
};

const MainRoute = ({permissionsHandled = false, callLogPermissionGranted}) => {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        consumePendingSharedRecording();
      }
    });
    return () => subscription.remove();
  }, []);

  return (
    <NavigationContainer ref={navigationRef} onReady={consumePendingSharedRecording}>
      <Stack.Navigator initialRouteName={ScreenIdentifiers.SplashScreen}>
        <Stack.Screen
          name={ScreenIdentifiers.SplashScreen}
          options={fadAnimation}
        >
          {props => (
            <SplashScreenWrapper
              {...props}
              permissionsHandled={permissionsHandled}
              callLogPermissionGranted={callLogPermissionGranted}
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name={ScreenIdentifiers.LoginScreen}
          component={Screens.LoginScreen}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.Dashboard}
          component={Screens.Dashboard}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.ForgotPassword}
          component={Screens.ForgotPassword}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.CallHistory}
          component={Screens.CallHistory}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.CallDetailsList}
          component={Screens.CallDetailsList}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.MenuHeader}
          component={Screens.MenuHeader}
          options={horizontalLeftAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.NotificationsScreen}
          component={Screens.NotificationsScreen}
          options={horizontalAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.Settings}
          component={Screens.Settings}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.LogoutScreen}
          component={Screens.LogoutScreen}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.ChangePassowrd}
          component={Screens.ChangePassowrd}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.UserDetails}
          component={Screens.UserDetails}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.AddLeadScreen}
          component={Screens.AddLeadScreen}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.ImportedLead}
          component={Screens.ImportedLead}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.LeadsDetailsScreen}
          component={Screens.LeadsDetailsScreen}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.CompanyDetails}
          component={Screens.CompanyDetails}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.UpdateCompany}
          component={Screens.UpdateCompany}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.AnalyticReportScreen}
          component={Screens.AnalyticReportScreen}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.CallReportScreen}
          component={Screens.CallReportScreen}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.ImageViewScreen}
          component={Screens.ImageViewScreen}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.Outsourcedlead}
          component={Screens.Outsourcedlead}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.DepartmentScreen}
          component={Screens.DepartmentScreen}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.DepartmentDetails}
          component={Screens.DepartmentDetails}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.ProductService}
          component={Screens.ProductService}
          options={fadAnimation}
        />
         <Stack.Screen
          name={ScreenIdentifiers.CalendarScreen}
          component={Screens.CalendarScreen}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.SimSettings}
          component={Screens.SimSettings}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.CallTrackingSetup}
          component={Screens.CallTrackingSetup}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.AttachRecording}
          component={Screens.AttachRecording}
          options={fadAnimation}
        />
        <Stack.Screen
          name={ScreenIdentifiers.RecordingGuide}
          component={Screens.RecordingGuide}
          options={fadAnimation}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default MainRoute;
