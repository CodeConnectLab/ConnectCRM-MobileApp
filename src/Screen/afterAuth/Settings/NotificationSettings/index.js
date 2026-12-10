/* eslint-disable react-native/no-inline-styles */
/* eslint-disable react-hooks/exhaustive-deps */
import React, {useCallback, useEffect, useState} from 'react';
import {connect} from 'react-redux';
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  Switch,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import MainContainer from '../../../../components/MainContainer';
import {COLORS} from '../../../../styles/themes';
import {API} from '../../../../API';
import {showToast} from '../../../../components/showToast';
import {useUserRole} from '../../../../utils/useUserRole';

const TIME_OPTIONS = [2, 5]; // minutes, same as web

// One card per lead status (same fields and payload as the web page)
const NotificationCard = ({setting, onUpdate}) => {
  const [title, setTitle] = useState(setting.titleTemplate || '');
  const [body, setBody] = useState(setting.bodyTemplate || '');

  useEffect(() => {
    setTitle(setting.titleTemplate || '');
    setBody(setting.bodyTemplate || '');
  }, [setting.titleTemplate, setting.bodyTemplate]);

  const name = setting.statusId?.name || '';
  return (
    <View style={styles.card}>
      <View style={{flexDirection: 'row', alignItems: 'center'}}>
        <Text style={styles.cardTitle}>{`${name} Notifications`}</Text>
        <Switch
          value={!!setting.isEnabled}
          onValueChange={v => onUpdate(setting, {isEnabled: v})}
        />
      </View>
      <Text style={styles.sub}>
        {`Reminder settings for upcoming ${name.toLowerCase()}s and updates`}
      </Text>

      {setting.isEnabled && (
        <>
          <Text style={styles.section}>{'📝 Notification Content'}</Text>
          <Text style={styles.label}>{'Title Template'}</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            onBlur={() =>
              title !== setting.titleTemplate && onUpdate(setting, {titleTemplate: title})
            }
          />
          <Text style={styles.label}>{'Body Template'}</Text>
          <TextInput
            style={[styles.input, {height: 80, textAlignVertical: 'top', paddingTop: 10}]}
            value={body}
            multiline
            onChangeText={setBody}
            onBlur={() =>
              body !== setting.bodyTemplate && onUpdate(setting, {bodyTemplate: body})
            }
          />

          <Text style={styles.section}>{'⏰ Notification Times'}</Text>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap'}}>
            <Text style={styles.text}>{'Remind'}</Text>
            {TIME_OPTIONS.map(m => (
              <Pressable
                key={m}
                onPress={() => onUpdate(setting, {time: m})}
                style={[styles.chip, setting.time === m && {backgroundColor: COLORS.Blue}]}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: setting.time === m ? COLORS.White : COLORS.Black,
                  }}>
                  {`${m} minute`}
                </Text>
              </Pressable>
            ))}
            <Text style={styles.text}>{'before follow-up date and time'}</Text>
            <View style={{flex: 1}} />
            <Switch
              value={!!setting.useFollowUpTime}
              onValueChange={v => onUpdate(setting, {useFollowUpTime: v})}
            />
          </View>

          <Text style={styles.section}>{'👥 Recipients'}</Text>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <Text style={[styles.text, {flex: 1}]}>{'Assigned Employee'}</Text>
            <Switch
              value={!!setting.recipients?.regularUser}
              onValueChange={v =>
                onUpdate(setting, {recipients: {...setting.recipients, regularUser: v}})
              }
            />
          </View>
        </>
      )}
    </View>
  );
};

const NotificationSettings = ({user, authData}) => {
  const {isSuperAdmin, roleLoaded} = useUserRole(user, authData);
  const token = authData?.sessionId;
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    API.getAuthAPI('getNotificationList', token, null, res => {
      setLoading(false);
      setRefreshing(false);
      setItems(res?.status ? res?.data?.data || [] : []);
    });
  }, [token]);

  useEffect(() => {
    load();
  }, []);

  // Same payload the web sends: the full setting, with the changed field replaced
  const onUpdate = (setting, patch) => {
    const merged = {...setting, ...patch};
    setItems(prev => prev.map(s => (s._id === setting._id ? merged : s)));
    const payload = {
      isEnabled: merged.isEnabled,
      useFollowUpTime: merged.useFollowUpTime,
      time: merged.time,
      notificationCustomTime: (merged.notificationCustomTime || []).map(
        ({time, isEnabled}) => ({time, isEnabled}),
      ),
      recipients: merged.recipients,
      titleTemplate: merged.titleTemplate,
      bodyTemplate: merged.bodyTemplate,
    };
    API.putAuthAPI(payload, `updateNotification/${setting._id}`, token, null, res => {
      if (res?.status) {
        showToast('Settings updated successfully.', 'Success', 'OK');
      } else {
        showToast(res?.message || 'Failed to update notification settings', 'Error', 'OK');
        load(); // put the screen back to what is really saved
      }
    });
  };

  // Same permission as web: Notification Settings are Super Admin only
  if (roleLoaded && !isSuperAdmin) {
    return (
      <MainContainer HaderName={'Notification Settings'} screenType={3} backgroundColor={COLORS.White}>
        <View style={styles.center}>
          <Text style={{color: COLORS.Black}}>{'You do not have permission for this.'}</Text>
        </View>
      </MainContainer>
    );
  }

  return (
    <MainContainer HaderName={'Notification Settings'} screenType={3} backgroundColor={COLORS.White}>
      <View style={{flex: 1, width: '100%', backgroundColor: COLORS.lightWhite}}>
        {loading ? (
          <ActivityIndicator style={{marginTop: 30}} color={COLORS.Blue} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={s => s._id}
            contentContainerStyle={{padding: 12, paddingBottom: 60}}
            ListHeaderComponent={<Text style={styles.heading}>{'Manage Your Reminders'}</Text>}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  load();
                }}
              />
            }
            ListEmptyComponent={
              <Text style={{textAlign: 'center', marginTop: 30, color: '#777'}}>{'No data found'}</Text>
            }
            renderItem={({item}) => <NotificationCard setting={item} onUpdate={onUpdate} />}
          />
        )}
      </View>
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  heading: {fontSize: 17, fontWeight: '800', color: COLORS.Black, marginBottom: 10},
  card: {backgroundColor: COLORS.White, borderRadius: 10, padding: 14, marginBottom: 12, elevation: 1},
  cardTitle: {flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.Black},
  sub: {fontSize: 12, color: '#6b7280', marginTop: 2},
  section: {fontSize: 14, fontWeight: '700', color: COLORS.Black, marginTop: 14, marginBottom: 6},
  label: {fontSize: 12, fontWeight: '600', color: '#444', marginTop: 6, marginBottom: 4},
  input: {
    minHeight: 42,
    backgroundColor: '#F2F2F2',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.Black,
  },
  text: {fontSize: 13, color: '#444'},
  chip: {paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: '#E5E7EB'},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
});

const mapStateToProps = state => ({
  user: state.userReducer,
  authData: state.AuthReducer,
});

export default connect(mapStateToProps, React.memo)(NotificationSettings);
