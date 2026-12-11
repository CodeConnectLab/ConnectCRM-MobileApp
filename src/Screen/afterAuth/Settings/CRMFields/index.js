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
  Modal,
  Alert,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import MainContainer from '../../../../components/MainContainer';
import {COLORS} from '../../../../styles/themes';
import {API} from '../../../../API';
import {showToast} from '../../../../components/showToast';
import {useUserRole} from '../../../../utils/useUserRole';

// Same endpoints / payloads as the web "CRM Field" settings
const TABS = [
  {
    key: 'source',
    title: 'Lead Source',
    endpoint: 'lead-sources',
    nameKey: 'name',
    label: 'Lead source name',
  },
  {
    key: 'status',
    title: 'Lead Status',
    endpoint: 'lead-status',
    nameKey: 'name',
    label: 'Status name',
    hasColor: true,
  },
  {
    key: 'lost',
    title: 'Lost Reason',
    endpoint: 'lost-reason',
    nameKey: 'reason',
    label: 'Lost reason',
  },
];

const COLOR_PRESETS = [
  '#5750F1',
  '#039EA2',
  '#114D91',
  '#FF9500',
  '#F23030',
  '#22AD01',
  '#E8E800',
  '#0B7285',
  '#9C36B5',
  '#555555',
];

const STATUS_FLAGS = [
  {k: 'showDashboard', t: 'Show on dashboard'},
  {k: 'showFollowUp', t: 'Show in follow-up'},
  {k: 'showImported', t: 'Show in imported'},
  {k: 'showOutSourced', t: 'Show in new leads'},
];

const CRMFields = ({user, authData}) => {
  const {isSuperAdmin, roleLoaded} = useUserRole(user, authData);
  const [tabKey, setTabKey] = useState('source');
  const tab = TABS.find(t => t.key === tabKey);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editor, setEditor] = useState(null); // {item|null}
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLOR_PRESETS[0]);
  const [saving, setSaving] = useState(false);

  const token = authData?.sessionId;

  const load = useCallback(() => {
    API.getAuthAPI(tab.endpoint, token, null, res => {
      setLoading(false);
      setRefreshing(false);
      setItems(res?.status ? res?.data?.data || [] : []);
    });
  }, [tab.endpoint, token]);

  useEffect(() => {
    setLoading(true);
    setItems([]);
    load();
  }, [tabKey]);

  const put = (id, body, cb) =>
    API.putAuthAPI(body, `${tab.endpoint}/${id}`, token, null, res => {
      if (!res?.status) {
        showToast(res?.message || 'Update failed', 'Error', 'OK');
      }
      cb && cb(res);
    });

  const toggleActive = item =>
    put(item._id, {isActive: !item.isActive}, load);

  const toggleFlag = (item, k) => put(item._id, {[k]: !item[k]}, load);

  const toggleApi = item =>
    put(item._id, {isApiRequired: !item.isApiRequired, name: item.name}, load);

  // won: only one status can be won; lost: any number of statuses can be lost.
  // A status cannot be both.
  const toggleWonLoss = (item, k) => {
    const other = k === 'wonStatus' ? 'lossStatus' : 'wonStatus';
    if (item[k]) {
      put(item._id, {[k]: false}, load);
      return;
    }
    const clash =
      k === 'wonStatus' ? items.find(i => i._id !== item._id && i[k]) : null;
    const apply = () => {
      const run = () => put(item._id, {[k]: true, [other]: false}, load);
      if (clash) {
        put(clash._id, {[k]: false}, run);
      } else {
        run();
      }
    };
    if (clash) {
      Alert.alert(
        'Change status',
        `"${clash.name}" is currently marked. It will be unmarked and "${item.name}" will be marked instead.`,
        [
          {text: 'Cancel', style: 'cancel'},
          {text: 'Continue', onPress: apply},
        ],
      );
    } else {
      apply();
    }
  };

  const askDelete = item => {
    Alert.alert(
      'Delete',
      `Delete "${item[tab.nameKey]}"? This cannot be undone.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            API.deleteAuthAPI(
              null,
              `${tab.endpoint}/${item._id}`,
              token,
              null,
              res => {
                if (res?.status) {
                  showToast('Deleted successfully', 'Success', 'OK');
                  load();
                } else {
                  showToast(res?.message || 'Delete failed', 'Error', 'OK');
                }
              },
            ),
        },
      ],
    );
  };

  const openEditor = item => {
    setEditor({item});
    setName(item ? item[tab.nameKey] || '' : '');
    setColor(item?.color || COLOR_PRESETS[0]);
  };

  const save = () => {
    if (!name.trim()) {
      showToast(`Please enter ${tab.label.toLowerCase()}`, 'Error', 'OK');
      return;
    }
    const body =
      tab.key === 'status'
        ? {name: name.trim(), displayName: name.trim(), color}
        : {[tab.nameKey]: name.trim()};
    setSaving(true);
    const done = res => {
      setSaving(false);
      if (res?.status) {
        setEditor(null);
        load();
      } else {
        showToast(res?.message || 'Operation failed', 'Error', 'OK');
      }
    };
    if (editor?.item) {
      API.putAuthAPI(body, `${tab.endpoint}/${editor.item._id}`, token, null, done);
    } else {
      API.postAuthAPI(body, tab.endpoint, token, null, done);
    }
  };

  const renderItem = ({item}) => (
    <View style={styles.card}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
        {tab.hasColor && (
          <View style={[styles.dot, {backgroundColor: item.color || '#999'}]} />
        )}
        <Text style={styles.itemName}>{item[tab.nameKey]}</Text>
        <Text style={{fontSize: 11, color: item.isActive ? COLORS.Green : COLORS.Red}}>
          {item.isActive ? 'Active' : 'Inactive'}
        </Text>
        <Switch value={!!item.isActive} onValueChange={() => toggleActive(item)} />
      </View>

      {tab.key === 'source' && (
        <View style={styles.row}>
          <Text style={styles.small}>{'API integration'}</Text>
          <Switch
            value={!!item.isApiRequired}
            onValueChange={() => toggleApi(item)}
          />
        </View>
      )}

      {tab.key === 'status' && (
        <View style={{marginTop: 6}}>
          {STATUS_FLAGS.map(f => (
            <View key={f.k} style={styles.row}>
              <Text style={styles.small}>{f.t}</Text>
              <Switch value={!!item[f.k]} onValueChange={() => toggleFlag(item, f.k)} />
            </View>
          ))}
          <View style={styles.row}>
            <Text style={styles.small}>{'Won status'}</Text>
            <Switch
              value={!!item.wonStatus}
              disabled={!!item.lossStatus}
              onValueChange={() => toggleWonLoss(item, 'wonStatus')}
            />
          </View>
          <View style={styles.row}>
            <Text style={styles.small}>{'Lost status'}</Text>
            <Switch
              value={!!item.lossStatus}
              disabled={!!item.wonStatus}
              onValueChange={() => toggleWonLoss(item, 'lossStatus')}
            />
          </View>
        </View>
      )}

      <View style={{flexDirection: 'row', gap: 10, marginTop: 8}}>
        <Pressable onPress={() => openEditor(item)} style={styles.btn}>
          <Text style={{color: COLORS.Blue, fontWeight: '700', fontSize: 12}}>{'Edit'}</Text>
        </Pressable>
        <Pressable
          onPress={() => askDelete(item)}
          style={[styles.btn, {borderColor: COLORS.Red}]}>
          <Text style={{color: COLORS.Red, fontWeight: '700', fontSize: 12}}>{'Delete'}</Text>
        </Pressable>
      </View>
    </View>
  );

  // Same permission as web: CRM fields are Super Admin only
  if (roleLoaded && !isSuperAdmin) {
    return (
      <MainContainer HaderName={'CRM Fields'} screenType={3} backgroundColor={COLORS.White}>
        <View style={styles.center}>
          <Text style={{color: COLORS.Black}}>{'You do not have permission for this.'}</Text>
        </View>
      </MainContainer>
    );
  }

  return (
    <MainContainer HaderName={'CRM Fields'} screenType={3} backgroundColor={COLORS.White}>
      <View style={{flex: 1, width: '100%', backgroundColor: COLORS.lightWhite}}>
        <View style={styles.tabs}>
          {TABS.map(t => (
            <Pressable
              key={t.key}
              onPress={() => setTabKey(t.key)}
              style={[styles.tab, tabKey === t.key && {backgroundColor: COLORS.Blue}]}>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '700',
                  color: tabKey === t.key ? COLORS.White : COLORS.Black,
                }}>
                {t.title}
              </Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator style={{marginTop: 30}} color={COLORS.Blue} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={i => i._id}
            renderItem={renderItem}
            contentContainerStyle={{padding: 12, paddingBottom: 100}}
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
              <Text style={{textAlign: 'center', marginTop: 30, color: '#777'}}>
                {'No data found'}
              </Text>
            }
          />
        )}

        <Pressable onPress={() => openEditor(null)} style={styles.fab}>
          <Text style={{color: COLORS.White, fontSize: 26, marginTop: -2}}>{'+'}</Text>
        </Pressable>
      </View>

      <Modal visible={!!editor} transparent animationType="fade" onRequestClose={() => setEditor(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalBox}>
            <Text style={{fontSize: 16, fontWeight: '700', color: COLORS.Black}}>
              {`${editor?.item ? 'Edit' : 'Add'} ${tab.title}`}
            </Text>
            <Text style={styles.label}>{tab.label}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={tab.label}
              placeholderTextColor="#999"
              style={styles.input}
            />
            {tab.hasColor && (
              <>
                <Text style={styles.label}>{'Color'}</Text>
                <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 10}}>
                  {COLOR_PRESETS.map(c => (
                    <Pressable
                      key={c}
                      onPress={() => setColor(c)}
                      style={[
                        styles.swatch,
                        {backgroundColor: c},
                        color === c && {borderWidth: 3, borderColor: COLORS.Black},
                      ]}
                    />
                  ))}
                </View>
              </>
            )}
            <View style={{flexDirection: 'row', gap: 10, marginTop: 18}}>
              <Pressable
                onPress={() => setEditor(null)}
                style={[styles.mBtn, {backgroundColor: '#E5E7EB'}]}>
                <Text style={{fontWeight: '700', color: COLORS.Black}}>{'Cancel'}</Text>
              </Pressable>
              <Pressable
                disabled={saving}
                onPress={save}
                style={[styles.mBtn, {backgroundColor: COLORS.Blue, opacity: saving ? 0.6 : 1}]}>
                <Text style={{fontWeight: '700', color: COLORS.White}}>
                  {saving ? 'Saving...' : 'Save'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  tabs: {flexDirection: 'row', gap: 8, padding: 12},
  tab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
  },
  card: {
    backgroundColor: COLORS.White,
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    elevation: 1,
  },
  dot: {width: 14, height: 14, borderRadius: 7},
  itemName: {flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.Black},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  small: {fontSize: 12, color: '#444'},
  btn: {
    borderWidth: 1,
    borderColor: COLORS.Blue,
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 40,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.Blue,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {backgroundColor: COLORS.White, borderRadius: 12, padding: 16},
  label: {fontSize: 13, fontWeight: '600', color: COLORS.Black, marginTop: 14, marginBottom: 6},
  input: {
    height: 46,
    backgroundColor: '#F2F2F2',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
    color: COLORS.Black,
  },
  swatch: {width: 32, height: 32, borderRadius: 16},
  mBtn: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
});

const mapStateToProps = state => ({
  user: state.userReducer,
  authData: state.AuthReducer,
});

export default connect(mapStateToProps, React.memo)(CRMFields);
