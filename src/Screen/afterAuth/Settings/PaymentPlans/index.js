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
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import MainContainer from '../../../../components/MainContainer';
import {COLORS} from '../../../../styles/themes';
import {API} from '../../../../API';
import {showToast} from '../../../../components/showToast';
import {useUserRole} from '../../../../utils/useUserRole';

const ENDPOINT = 'payment-plans';
const MAX_INSTALLMENTS = 12; // same limit as the backend

const planText = plan =>
  (plan.installments || []).map(i => `${i.percentage}%`).join(' : ');

const PaymentPlans = ({user, authData}) => {
  const {isSuperAdmin, roleLoaded} = useUserRole(user, authData);
  const token = authData?.sessionId;
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editor, setEditor] = useState(null); // {plan|null}
  const [name, setName] = useState('');
  const [rows, setRows] = useState(['50', '50']);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    // includeInactive: the settings page also lists plans that are turned off
    API.getAuthAPI(`${ENDPOINT}?includeInactive=true`, token, null, res => {
      setLoading(false);
      setRefreshing(false);
      setPlans(res?.status ? res?.data?.data || [] : []);
    });
  }, [token]);

  useEffect(() => {
    load();
  }, []);

  const total = rows.reduce((s, v) => s + (Number(v) || 0), 0);
  const totalOk = Math.abs(total - 100) <= 0.01;

  const openEditor = plan => {
    setEditor({plan});
    setName(plan ? plan.name : '');
    setRows(
      plan ? plan.installments.map(i => String(i.percentage)) : ['50', '50'],
    );
  };

  const save = () => {
    if (!name.trim()) {
      showToast('Please enter plan name', 'Error', 'OK');
      return;
    }
    const installments = rows.map(v => Number(v) || 0);
    if (installments.some(v => v <= 0)) {
      showToast('Every installment must be more than 0%.', 'Error', 'OK');
      return;
    }
    const sum = installments.reduce((s, v) => s + v, 0);
    if (Math.abs(sum - 100) > 0.01) {
      showToast(
        `Installments must add up to 100% (now ${Math.round(sum * 100) / 100}%).`,
        'Error',
        'OK',
      );
      return;
    }
    const body = {name: name.trim(), installments};
    setSaving(true);
    const done = res => {
      setSaving(false);
      if (res?.status) {
        setEditor(null);
        showToast(
          editor?.plan ? 'Payment plan updated' : 'Payment plan created',
          'Success',
          'OK',
        );
        load();
      } else {
        showToast(res?.message || 'Operation failed', 'Error', 'OK');
      }
    };
    if (editor?.plan) {
      API.putAuthAPI(body, `${ENDPOINT}/${editor.plan._id}`, token, null, done);
    } else {
      API.postAuthAPI(body, ENDPOINT, token, null, done);
    }
  };

  const toggleActive = plan =>
    API.putAuthAPI(
      {isActive: !plan.isActive},
      `${ENDPOINT}/${plan._id}`,
      token,
      null,
      res => {
        if (res?.status) {
          showToast(plan.isActive ? 'Plan turned off' : 'Plan turned on', 'Success', 'OK');
          load();
        } else {
          showToast(res?.message || 'Update failed', 'Error', 'OK');
        }
      },
    );

  // Same permission as web: Payment Plans settings are Super Admin only
  if (roleLoaded && !isSuperAdmin) {
    return (
      <MainContainer HaderName={'Payment Plans'} screenType={3} backgroundColor={COLORS.White}>
        <View style={styles.center}>
          <Text style={{color: COLORS.Black}}>{'You do not have permission for this.'}</Text>
        </View>
      </MainContainer>
    );
  }

  return (
    <MainContainer HaderName={'Payment Plans'} screenType={3} backgroundColor={COLORS.White}>
      <View style={{flex: 1, width: '100%', backgroundColor: COLORS.lightWhite}}>
        {loading ? (
          <ActivityIndicator style={{marginTop: 30}} color={COLORS.Blue} />
        ) : (
          <FlatList
            data={plans}
            keyExtractor={p => p._id}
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
                {'No payment plans'}
              </Text>
            }
            renderItem={({item}) => (
              <View style={styles.card}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                  <View style={{flex: 1}}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.sub}>
                      {`${planText(item)}  •  ${item.installments.length} installment${
                        item.installments.length > 1 ? 's' : ''
                      }`}
                    </Text>
                  </View>
                  <Text style={{fontSize: 11, color: item.isActive ? COLORS.Green : COLORS.Red}}>
                    {item.isActive ? 'On' : 'Off'}
                  </Text>
                  <Switch value={!!item.isActive} onValueChange={() => toggleActive(item)} />
                </View>
                <Pressable onPress={() => openEditor(item)} style={styles.editBtn}>
                  <Text style={{color: COLORS.Blue, fontWeight: '700', fontSize: 12}}>{'Edit'}</Text>
                </Pressable>
              </View>
            )}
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
              {editor?.plan ? 'Edit Payment Plan' : 'Add Payment Plan'}
            </Text>
            <Text style={styles.label}>{'Plan name'}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. 30:20:50"
              placeholderTextColor="#999"
              style={styles.input}
            />
            <Text style={styles.label}>{'Installments (%)'}</Text>
            <ScrollView style={{maxHeight: 260}} keyboardShouldPersistTaps="handled">
              {rows.map((v, i) => (
                <View key={i} style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8}}>
                  <Text style={{width: 90, color: COLORS.Black}}>{`Installment ${i + 1}`}</Text>
                  <TextInput
                    value={v}
                    onChangeText={t =>
                      setRows(prev => prev.map((x, j) => (j === i ? t.replace(/[^0-9.]/g, '') : x)))
                    }
                    keyboardType="decimal-pad"
                    style={[styles.input, {flex: 1}]}
                  />
                  <Text style={{color: COLORS.Black}}>{'%'}</Text>
                  {rows.length > 1 && (
                    <Pressable onPress={() => setRows(prev => prev.filter((_, j) => j !== i))}>
                      <Text style={{color: COLORS.Red, fontWeight: '700'}}>{'Remove'}</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </ScrollView>
            {rows.length < MAX_INSTALLMENTS && (
              <Pressable onPress={() => setRows(prev => [...prev, ''])}>
                <Text style={{color: COLORS.Blue, fontWeight: '700', marginTop: 4}}>{'+ Add installment'}</Text>
              </Pressable>
            )}
            <Text
              style={{
                marginTop: 10,
                fontWeight: '700',
                color: totalOk ? COLORS.Green : COLORS.Red,
              }}>
              {`Total: ${Math.round(total * 100) / 100}% (must be 100%)`}
            </Text>
            <View style={{flexDirection: 'row', gap: 10, marginTop: 16}}>
              <Pressable onPress={() => setEditor(null)} style={[styles.mBtn, {backgroundColor: '#E5E7EB'}]}>
                <Text style={{fontWeight: '700', color: COLORS.Black}}>{'Cancel'}</Text>
              </Pressable>
              <Pressable
                disabled={saving}
                onPress={save}
                style={[styles.mBtn, {backgroundColor: COLORS.Blue, opacity: saving ? 0.6 : 1}]}>
                <Text style={{fontWeight: '700', color: COLORS.White}}>{saving ? 'Saving...' : 'Save'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  card: {backgroundColor: COLORS.White, borderRadius: 10, padding: 12, marginBottom: 10, elevation: 1},
  name: {fontSize: 15, fontWeight: '700', color: COLORS.Black},
  sub: {fontSize: 12, color: '#555', marginTop: 2},
  editBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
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
  modalBg: {flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20},
  modalBox: {backgroundColor: COLORS.White, borderRadius: 12, padding: 16},
  label: {fontSize: 13, fontWeight: '600', color: COLORS.Black, marginTop: 14, marginBottom: 6},
  input: {
    height: 44,
    backgroundColor: '#F2F2F2',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
    color: COLORS.Black,
  },
  mBtn: {flex: 1, height: 42, borderRadius: 8, alignItems: 'center', justifyContent: 'center'},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
});

const mapStateToProps = state => ({
  user: state.userReducer,
  authData: state.AuthReducer,
});

export default connect(mapStateToProps, React.memo)(PaymentPlans);
