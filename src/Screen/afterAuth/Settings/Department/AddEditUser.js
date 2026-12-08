/* eslint-disable react-native/no-inline-styles */
/* eslint-disable react-hooks/exhaustive-deps */
import React, {useEffect, useMemo, useState} from 'react';
import {connect} from 'react-redux';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import {Dropdown} from 'react-native-element-dropdown';
import {useNavigation} from '@react-navigation/native';
import MainContainer from '../../../../components/MainContainer';
import {COLORS} from '../../../../styles/themes';
import {API} from '../../../../API';
import {END_POINT} from '../../../../API/UrlProvider';
import {showToast} from '../../../../components/showToast';
import {useUserRole} from '../../../../utils/useUserRole';

// Same hierarchy as the web Department settings
const ROLE_OPTIONS = [
  {value: 'Vertical', label: 'Vertical'},
  {value: 'AD', label: 'AD'},
  {value: 'VP', label: 'VP'},
  {value: 'AVP', label: 'AVP'},
  {value: 'GM', label: 'GM'},
  {value: 'AGM', label: 'AGM'},
  {value: 'TL', label: 'Team Leader'},
  {value: 'Sr. Portfolio Manager', label: 'Sr. Portfolio Manager'},
  {value: 'Portfolio Manager', label: 'Portfolio Manager'},
  {value: 'As. Portfolio Manager', label: 'As. Portfolio Manager'},
  {value: 'Sr. BDE', label: 'Sr. BDE'},
  {value: 'BDE', label: 'BDE'},
  {value: 'Employee', label: 'Employee'},
  // separate role: view-only access to the leads of the roles chosen below
  {value: 'Sales Coordinator', label: 'Sales Coordinator'},
];

// roles whose leads a Sales Coordinator can be allowed to view
const LEAD_VIEW_ROLES = [
  {value: 'Vertical', label: 'Vertical'},
  {value: 'AD', label: 'AD'},
  {value: 'VP', label: 'VP'},
  {value: 'AVP', label: 'AVP'},
  {value: 'GM', label: 'GM'},
  {value: 'AGM', label: 'AGM'},
  {value: 'Team Leader', label: 'Team Leader'},
  {value: 'Sr. Portfolio Manager', label: 'Sr. Portfolio Manager'},
  {value: 'Portfolio Manager', label: 'Portfolio Manager'},
  {value: 'As. Portfolio Manager', label: 'As. Portfolio Manager'},
  {value: 'Sr. BDE', label: 'Sr. BDE'},
  {value: 'BDE', label: 'BDE'},
  {value: 'Employee', label: 'Employee'},
];

// role -> the role that is its direct superior
const SUPERIOR_ROLE = {
  Employee: 'BDE',
  BDE: 'Sr. BDE',
  'Sr. BDE': 'As. Portfolio Manager',
  'As. Portfolio Manager': 'Portfolio Manager',
  'Portfolio Manager': 'Sr. Portfolio Manager',
  'Sr. Portfolio Manager': 'TL',
  TL: 'AGM',
  AGM: 'GM',
  GM: 'AVP',
  AVP: 'VP',
  VP: 'AD',
  AD: 'Vertical',
};

// role -> suffix of the `assigned<...>` field that stores its superior
const SUPERIOR_FIELD = {
  Employee: 'BDE',
  BDE: 'SRBDE',
  'Sr. BDE': 'ASPORTFOLIOMANAGER',
  'As. Portfolio Manager': 'PORTFOLIOMANAGER',
  'Portfolio Manager': 'SRPORTFOLIOMANAGER',
  'Sr. Portfolio Manager': 'TL',
  TL: 'AGM',
  AGM: 'GM',
  GM: 'AVP',
  AVP: 'VP',
  VP: 'AD',
  AD: 'Vertical',
};

// API role name <-> form role value (web uses "TL" for "Team Leader")
const toFormRole = r => (r === 'Team Leader' ? 'TL' : r);
const toApiRole = r => (r === 'TL' ? 'Team Leader' : r);

const AddEditUser = ({user, authData, route}) => {
  const navigation = useNavigation();
  const editUser = route?.params?.item || null;
  const {isSuperAdmin, roleLoaded} = useUserRole(user, authData);

  const [users, setUsers] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: editUser?.name || '',
    email: editUser?.email || '',
    phone: editUser?.phone || '',
    password: '',
    isActive: editUser ? !!editUser.isActive : true,
    role: editUser ? toFormRole(editUser.role) : '',
    superior: '',
    leadViewRoles: editUser?.leadViewRoles || [],
  });

  const setField = (k, v) => setForm(prev => ({...prev, [k]: v}));

  useEffect(() => {
    API.getAuthAPI(END_POINT.afterAuth.users, authData?.sessionId, null, res => {
      if (res?.status) {
        setUsers(res?.data?.data || []);
      }
    });
  }, []);

  // pre-fill the current superior when editing
  useEffect(() => {
    if (editUser && form.role && SUPERIOR_FIELD[form.role]) {
      setField('superior', editUser[`assigned${SUPERIOR_FIELD[form.role]}`] || '');
    }
  }, []);

  const superiorRole = SUPERIOR_ROLE[form.role] || null;
  const superiorOptions = useMemo(() => {
    if (!superiorRole) {
      return [];
    }
    return users
      .filter(u => u.isActive && toFormRole(u.role) === superiorRole)
      .map(u => ({value: u._id, label: u.name}));
  }, [users, superiorRole]);

  const validate = () => {
    if (!form.name.trim()) {
      return 'Please enter name';
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      return 'Please enter a valid email';
    }
    // a Sales Coordinator can have no mobile number
    const phoneOptional = form.role === 'Sales Coordinator';
    if (!(phoneOptional && !form.phone.trim()) && !/^\d{10}$/.test(form.phone.trim())) {
      return 'Please enter a 10 digit mobile number';
    }
    if (!editUser && form.password.length < 6) {
      return 'Password must be at least 6 characters';
    }
    if (!form.role) {
      return 'Please select a role';
    }
    return null;
  };

  const handleSave = () => {
    const err = validate();
    if (err) {
      showToast(err, 'Error', 'OK');
      return;
    }
    const field = SUPERIOR_FIELD[form.role]
      ? `assigned${SUPERIOR_FIELD[form.role]}`
      : null;
    const base = {
      name: form.name.trim(),
      email: form.email.trim(),
      // edit: an empty mobile is simply not sent
      ...(form.phone.trim() && {phone: form.phone.trim()}),
      isActive: form.isActive,
      ...(field && {[field]: form.superior || null}),
      ...(form.role === 'Sales Coordinator' && {leadViewRoles: form.leadViewRoles}),
    };
    setSaving(true);
    const done = res => {
      setSaving(false);
      if (res?.status) {
        showToast(editUser ? 'User updated' : 'User created', 'Success', 'OK');
        navigation.goBack();
      } else {
        showToast(res?.message || 'Operation failed', 'Error', 'OK');
      }
    };
    if (editUser) {
      const roleChanged = toFormRole(editUser.role) !== form.role;
      API.putAuthAPI(
        {
          ...base,
          ...(form.password && {password: form.password}),
          ...(roleChanged && {role: toApiRole(form.role)}),
        },
        END_POINT.afterAuth.updateDepartment + editUser._id,
        authData?.sessionId,
        null,
        done,
      );
    } else {
      API.postAuthAPI(
        {
          ...base,
          // create: the API wants an explicit null when there is no mobile
          phone: form.phone.trim() || null,
          password: form.password,
          role: toApiRole(form.role),
        },
        END_POINT.afterAuth.userRegister,
        authData?.sessionId,
        null,
        done,
      );
    }
  };

  const renderDropdown = (data, value, placeholder, onChange, disabled) => (
    <Dropdown
      style={[styles.input, disabled && {opacity: 0.5}]}
      placeholderStyle={styles.placeholder}
      selectedTextStyle={styles.selectedText}
      data={data}
      search
      searchPlaceholder="Search..."
      maxHeight={300}
      labelField="label"
      valueField="value"
      placeholder={placeholder}
      value={value}
      disable={disabled}
      onChange={item => onChange(item.value)}
    />
  );

  // Same permission as web: only a Super Admin can manage users
  if (roleLoaded && !isSuperAdmin) {
    return (
      <MainContainer HaderName={'User'} screenType={3} backgroundColor={COLORS.White}>
        <View style={styles.center}>
          <Text style={styles.msg}>{'You do not have permission for this.'}</Text>
        </View>
      </MainContainer>
    );
  }

  return (
    <MainContainer
      HaderName={editUser ? 'Edit User' : 'Add User'}
      screenType={3}
      backgroundColor={COLORS.White}>
      <ScrollView
        style={{flex: 1, width: '100%', backgroundColor: COLORS.lightWhite}}
        contentContainerStyle={{padding: 16, paddingBottom: 60}}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>{'User Name'}</Text>
        <TextInput
          style={styles.input}
          value={form.name}
          onChangeText={v => setField('name', v)}
          placeholder="Enter name"
          placeholderTextColor="#999"
        />

        <Text style={styles.label}>{'Email'}</Text>
        <TextInput
          style={styles.input}
          value={form.email}
          onChangeText={v => setField('email', v)}
          placeholder="Enter email"
          placeholderTextColor="#999"
          keyboardType="email-address"
          autoCapitalize="none"
        />

        <Text style={styles.label}>{'Mobile'}</Text>
        <TextInput
          style={styles.input}
          value={form.phone}
          onChangeText={v => setField('phone', v.replace(/[^0-9]/g, ''))}
          placeholder="10 digit mobile number"
          placeholderTextColor="#999"
          keyboardType="number-pad"
          maxLength={10}
        />

        <Text style={styles.label}>
          {editUser ? 'New Password (leave empty to keep same)' : 'Password'}
        </Text>
        <TextInput
          style={styles.input}
          value={form.password}
          onChangeText={v => setField('password', v)}
          placeholder={editUser ? 'Optional' : 'Enter password'}
          placeholderTextColor="#999"
          secureTextEntry
          autoCapitalize="none"
        />

        {!(editUser && editUser.role === 'Super Admin') && (
          <>
            <Text style={styles.label}>
              {editUser ? 'Role / Designation' : 'Role'}
            </Text>
            {renderDropdown(ROLE_OPTIONS, form.role, 'Select role', v => {
              setForm(prev => ({...prev, role: v, superior: ''}));
            })}
          </>
        )}

        {superiorRole && (
          <>
            <Text style={styles.label}>{`Assign ${superiorRole}`}</Text>
            {renderDropdown(
              superiorOptions,
              form.superior,
              `Select ${superiorRole}`,
              v => setField('superior', v),
            )}
          </>
        )}

        {form.role === 'Sales Coordinator' && (
          <>
            <Text style={styles.label}>{'Can view leads of (roles)'}</Text>
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
              {LEAD_VIEW_ROLES.map(r => {
                const on = form.leadViewRoles.includes(r.value);
                return (
                  <Pressable
                    key={r.value}
                    onPress={() =>
                      setField(
                        'leadViewRoles',
                        on
                          ? form.leadViewRoles.filter(x => x !== r.value)
                          : [...form.leadViewRoles, r.value],
                      )
                    }
                    style={[styles.chip, on && {backgroundColor: COLORS.Blue}]}>
                    <Text style={{color: on ? COLORS.White : COLORS.Black, fontWeight: '600', fontSize: 12}}>
                      {r.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{fontSize: 11, color: '#6b7280', marginTop: 6}}>
              {'View-only. Mobile numbers show only the last 4 digits. Roles not selected stay hidden.'}
            </Text>
          </>
        )}

        <Text style={styles.label}>{'Status'}</Text>
        <View style={{flexDirection: 'row', gap: 10}}>
          {[
            {v: true, t: 'Active'},
            {v: false, t: 'Inactive'},
          ].map(o => (
            <Pressable
              key={o.t}
              onPress={() => setField('isActive', o.v)}
              style={[
                styles.chip,
                form.isActive === o.v && {backgroundColor: COLORS.Blue},
              ]}>
              <Text
                style={{
                  color: form.isActive === o.v ? COLORS.White : COLORS.Black,
                  fontWeight: '600',
                }}>
                {o.t}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={[styles.saveBtn, saving && {opacity: 0.6}]}>
          {saving ? (
            <ActivityIndicator color={COLORS.White} />
          ) : (
            <Text style={styles.saveText}>
              {editUser ? 'Update User' : 'Create User'}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.Black,
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    height: 48,
    backgroundColor: '#F2F2F2',
    borderRadius: 8,
    paddingHorizontal: 14,
    fontSize: 15,
    color: COLORS.Black,
  },
  placeholder: {fontSize: 15, color: '#999'},
  selectedText: {fontSize: 15, color: COLORS.Black, fontWeight: '600'},
  chip: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#E5E7EB',
  },
  saveBtn: {
    marginTop: 28,
    height: 48,
    borderRadius: 10,
    backgroundColor: COLORS.Blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {color: COLORS.White, fontSize: 16, fontWeight: '700'},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  msg: {fontSize: 15, color: COLORS.Black},
});

const mapStateToProps = state => ({
  user: state.userReducer,
  authData: state.AuthReducer,
});

export default connect(mapStateToProps, React.memo)(AddEditUser);
