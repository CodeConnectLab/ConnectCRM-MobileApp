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
  Alert,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {Dropdown} from 'react-native-element-dropdown';
import DatePicker from 'react-native-date-picker';
import {useNavigation} from '@react-navigation/native';
import MainContainer from '../../../components/MainContainer';
import {COLORS} from '../../../styles/themes';
import {API} from '../../../API';
import {END_POINT} from '../../../API/UrlProvider';
import {showToast} from '../../../components/showToast';
import {
  fmtINR,
  toYMD,
  REFERENCE_FIELDS,
  ROLE_TO_FIELD,
} from './bookingUtils';

const EMPTY_RECEIVED = () => ({amount: '', date: '', status: 'paid', mode: 'cash'});
const EMPTY_NEXT = () => ({amount: '', date: '', status: 'unpaid', mode: 'cheque'});

const num = v => Number(v) || 0;
const isFuture = d => {
  if (!d) {
    return false;
  }
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return new Date(`${d}T00:00:00`) > end;
};
const isEmptyRow = p => !num(p.amount) && !p.date;

const Field = ({label, children}) => (
  <View style={{marginTop: 12}}>
    <Text style={styles.label}>{label}</Text>
    {children}
  </View>
);

const AddEditBooking = ({authData, route}) => {
  const navigation = useNavigation();
  const bookingId = route?.params?.bookingId || null;
  const isEdit = !!bookingId;
  const token = authData?.sessionId;

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [datePicker, setDatePicker] = useState(null); // {target, index}

  const [f, setF] = useState({
    customer: '',
    projectName: '',
    product: '',
    email: '',
    rm: '',
    contactName: '',
    unit: '',
    bookingDate: '',
    size: '',
    paymentplan: '',
    bsp1: '',
    schem: '',
    bsp: '',
    gstPct: '10',
    otherCharges: '',
    otherPct: '10',
    positioningCharges: '',
    positioningPct: '10',
    plc: '',
    plcPct: '10',
    grossRevenue: '',
    cpRevenue: '',
    discount: '',
    bookingStatus: 'confirmed',
    remark: '',
  });
  const [refs, setRefs] = useState({}); // reference field -> user id
  const [received, setReceived] = useState([EMPTY_RECEIVED()]);
  const [next, setNext] = useState([EMPTY_NEXT()]);
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [plans, setPlans] = useState([]);
  const [treeLoading, setTreeLoading] = useState(false);

  const set = (k, v) => setF(prev => ({...prev, [k]: v}));
  const numeric = t => t.replace(/[^0-9.]/g, '');

  // ---- price calculation (same formulas as the web form) ----
  const calc = useMemo(() => {
    const row = (base, pct) => {
      const gst = (num(base) * num(pct)) / 100;
      return {gst, total: num(base) + gst};
    };
    const bsp = row(f.bsp, f.gstPct);
    const other = row(f.otherCharges, f.otherPct);
    const pos = row(f.positioningCharges, f.positioningPct);
    const plc = row(f.plc, f.plcPct);
    const tsp = bsp.total + other.total + pos.total + plc.total;
    const netRevenue = num(f.grossRevenue) - num(f.cpRevenue) - num(f.discount);
    return {bsp, other, pos, plc, tsp, netRevenue};
  }, [f]);

  // ---- load lookups ----
  useEffect(() => {
    API.getAuthAPI(END_POINT.afterAuth.users, token, null, res => {
      if (res?.status) {
        setUsers((res?.data?.data || []).filter(u => u.isActive));
      }
    });
    API.getAuthAPI(END_POINT.afterAuth.productService, token, null, res => {
      if (res?.status) {
        setProjects(
          (res?.data?.data || [])
            .filter(p => p.isActive !== false)
            .map(p => ({label: p.name, value: p._id})),
        );
      }
    });
    API.getAuthAPI('payment-plans', token, null, res => {
      if (res?.status) {
        setPlans(res?.data?.data || []);
      }
    });
  }, []);

  // ---- edit mode: load the booking ----
  useEffect(() => {
    if (!isEdit) {
      return;
    }
    API.getAuthAPI(`get-booking-details/${bookingId}`, token, null, res => {
      setLoading(false);
      const d = res?.status ? res?.data?.data : null;
      if (!d) {
        showToast(res?.message || 'Failed to fetch booking details', 'Error', 'OK');
        return;
      }
      const pct = (value, base) =>
        num(base) > 0 ? String(Math.round((num(value) / num(base)) * 10000) / 100) : '10';
      const s = v => (v === undefined || v === null ? '' : String(v));
      setF({
        customer: d.customer || '',
        projectName: d.projectName?._id || d.projectName || '',
        product: d.product || '',
        email: d.email || '',
        rm: d.RM || '',
        contactName: d.contactName || '',
        unit: d.unit || '',
        bookingDate: d.bookingDate ? toYMD(d.bookingDate) : '',
        size: d.size || '',
        paymentplan: d.paymentplan || '',
        bsp1: d.bsp1 || '',
        schem: d.schem || '',
        bsp: s(d.BSP),
        gstPct: pct(d.GST, d.BSP),
        otherCharges: s(d.OtherCharges),
        otherPct: pct(d.OtherGST, d.OtherCharges),
        positioningCharges: s(d.positioningCharges ?? d.PositioningCharges),
        positioningPct: pct(d.positioningGST ?? d.PositioningGST, d.positioningCharges ?? d.PositioningCharges),
        plc: s(d.PLC),
        plcPct: pct(d.PLCGST, d.PLC),
        grossRevenue: s(d.GrossRevenue),
        // the backend field is CpRevenue
        cpRevenue: s(d.CpRevenue ?? d.CPRevenue),
        discount: s(d.Discount),
        bookingStatus: d.bookingStatus || 'confirmed',
        remark: d.remark || '',
      });
      const r = {};
      REFERENCE_FIELDS.forEach(rf => {
        const v = d.reference?.[rf.key];
        if (v) {
          r[rf.key] = v._id || v;
        }
      });
      setRefs(r);
      const toRow = p => ({
        amount: s(p.amount),
        date: p.date ? toYMD(p.date) : '',
        status: p.status,
        mode: p.mode,
        transactionNo: p.transactionNo || '',
        chequeNumber: p.chequeNumber || '',
      });
      const pd = d.paymentDetails || [];
      const rec = pd.filter(p => p.status === 'paid').map(toRow);
      const nxt = pd.filter(p => p.status === 'unpaid').map(toRow);
      setReceived(rec.length ? rec : [EMPTY_RECEIVED()]);
      setNext(nxt.length ? nxt : [EMPTY_NEXT()]);
    });
  }, [bookingId]);

  // ---- references: picking a person fills their superiors (same as web) ----
  const optionsFor = role =>
    users.filter(u => u.role === role).map(u => ({label: u.name, value: u._id}));

  const pickReference = (rf, userId) => {
    setRefs(prev => ({...prev, [rf.key]: userId}));
    if (!userId) {
      return;
    }
    setTreeLoading(true);
    API.getAuthAPI(`get-user-tree/${userId}`, token, null, res => {
      setTreeLoading(false);
      if (!res?.status) {
        showToast('Failed to fetch user hierarchy', 'Error', 'OK');
        return;
      }
      const tree = res?.data?.data || {};
      setRefs(prev => {
        const upd = {...prev};
        Object.entries(tree).forEach(([role, u]) => {
          const key = ROLE_TO_FIELD[role];
          // only fill what is still empty
          if (key && u?.id && !upd[key]) {
            upd[key] = u.id;
          }
        });
        return upd;
      });
    });
  };

  // ---- payment plan: split TSP into rows ----
  const applyPlan = planName => {
    set('paymentplan', planName);
    const plan = plans.find(p => p.name === planName);
    if (!plan || !plan.installments?.length) {
      return;
    }
    const tsp = calc.tsp;
    if (tsp <= 0) {
      showToast(
        'Please fill the price details first (Total), then select the plan again to split payments.',
        'Info',
        'OK',
      );
      return;
    }
    const amounts = plan.installments.map(i => Math.round((tsp * i.percentage) / 100));
    amounts[amounts.length - 1] += tsp - amounts.reduce((s, a) => s + a, 0);
    const build = () => {
      const [first, ...rest] = amounts;
      setReceived([{...EMPTY_RECEIVED(), amount: String(first)}]);
      setNext(
        rest.length
          ? rest.map(a => ({...EMPTY_NEXT(), amount: String(a)}))
          : [EMPTY_NEXT()],
      );
      showToast(`Payments split as per ${plan.name}. Please enter the payment dates.`, 'Success', 'OK');
    };
    const hasRows = [...received, ...next].some(p => !isEmptyRow(p));
    if (hasRows) {
      Alert.alert(
        'Replace payment rows?',
        `Current received and next payments will be replaced as per plan ${plan.name}.`,
        [
          {text: 'Keep current', style: 'cancel'},
          {text: 'Replace', onPress: build},
        ],
      );
    } else {
      build();
    }
  };

  // ---- payment rows ----
  const updateRow = (list, setList, i, patch) => {
    const copy = [...list];
    let p = {...copy[i], ...patch};
    if (patch.status === 'paid' && isFuture(p.date)) {
      p = {...p, date: ''};
      showToast('Paid payment date cannot be in the future. Please select the date again.', 'Warning', 'OK');
    }
    copy[i] = p;
    setList(copy);
  };

  const renderRows = (title, list, setList, isReceived) => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {list.map((p, i) => (
        <View key={i} style={styles.payBox}>
          <View style={{flexDirection: 'row', gap: 8}}>
            <View style={{flex: 1}}>
              <Text style={styles.label}>{'Amount'}</Text>
              <TextInput
                style={styles.input}
                value={String(p.amount)}
                keyboardType="decimal-pad"
                placeholder="Enter amount"
                placeholderTextColor="#999"
                onChangeText={t => updateRow(list, setList, i, {amount: numeric(t)})}
              />
            </View>
            <View style={{flex: 1}}>
              <Text style={styles.label}>{'Date'}</Text>
              <Pressable
                style={[styles.input, {justifyContent: 'center'}]}
                onPress={() => setDatePicker({target: isReceived ? 'received' : 'next', index: i})}>
                <Text style={{color: p.date ? COLORS.Black : '#999', fontSize: 15}}>
                  {p.date || 'Select date'}
                </Text>
              </Pressable>
            </View>
          </View>
          <View style={{flexDirection: 'row', gap: 8, marginTop: 8}}>
            {['paid', 'unpaid'].map(st => (
              <Pressable
                key={st}
                onPress={() => updateRow(list, setList, i, {status: st})}
                style={[styles.chip, p.status === st && {backgroundColor: COLORS.Blue}]}>
                <Text style={{color: p.status === st ? COLORS.White : COLORS.Black, fontSize: 12, fontWeight: '700'}}>
                  {st === 'paid' ? 'Paid' : 'Unpaid'}
                </Text>
              </Pressable>
            ))}
            <View style={{width: 8}} />
            {['cash', 'cheque', 'online'].map(m => (
              <Pressable
                key={m}
                onPress={() => updateRow(list, setList, i, {mode: m})}
                style={[styles.chip, p.mode === m && {backgroundColor: COLORS.Green}]}>
                <Text style={{color: p.mode === m ? COLORS.White : COLORS.Black, fontSize: 12, fontWeight: '700'}}>
                  {m.charAt(0).toUpperCase() + m.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>
          {p.mode === 'cheque' && (
            <TextInput
              style={[styles.input, {marginTop: 8}]}
              value={p.chequeNumber || ''}
              placeholder="Cheque number"
              placeholderTextColor="#999"
              onChangeText={t => updateRow(list, setList, i, {chequeNumber: t})}
            />
          )}
          {p.mode === 'online' && (
            <TextInput
              style={[styles.input, {marginTop: 8}]}
              value={p.transactionNo || ''}
              placeholder="Transaction number"
              placeholderTextColor="#999"
              onChangeText={t => updateRow(list, setList, i, {transactionNo: t})}
            />
          )}
          {list.length > 1 && (
            <Pressable onPress={() => setList(list.filter((_, j) => j !== i))} style={{marginTop: 8}}>
              <Text style={{color: COLORS.Red, fontWeight: '700', fontSize: 12}}>{'Remove'}</Text>
            </Pressable>
          )}
        </View>
      ))}
      <Pressable onPress={() => setList([...list, isReceived ? EMPTY_RECEIVED() : EMPTY_NEXT()])}>
        <Text style={{color: COLORS.Blue, fontWeight: '700', marginTop: 4}}>
          {isReceived ? '+ Add received payment' : '+ Add next payment'}
        </Text>
      </Pressable>
    </View>
  );

  // ---- save ----
  const validate = () => {
    if (!f.customer.trim()) {
      return 'Please enter name';
    }
    if (!f.projectName) {
      return 'Please select a project';
    }
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) {
      return 'Please enter a valid email';
    }
    if (!f.contactName.trim()) {
      return 'Please enter contact number';
    }
    if (!f.bookingDate) {
      return 'Please select a booking date';
    }
    if (!f.unit.trim()) {
      return 'Please enter unit';
    }
    if (!f.size.trim()) {
      return 'Please enter size';
    }
    if (!f.paymentplan) {
      return 'Please select payment plan';
    }
    if (calc.tsp <= 0) {
      return 'Please enter the price details (Total cannot be 0)';
    }
    return null;
  };

  const submit = () => {
    const err = validate();
    if (err) {
      showToast(err, 'Error', 'OK');
      return;
    }
    const rec = received.filter(p => !isEmptyRow(p));
    const nxt = next.filter(p => !isEmptyRow(p));
    const all = [...rec, ...nxt];
    if (all.find(p => !(num(p.amount) > 0) || !p.date)) {
      showToast('Please enter amount and date for every payment.', 'Error', 'OK');
      return;
    }
    if (all.find(p => p.status === 'paid' && isFuture(p.date))) {
      showToast('Paid payment date cannot be in the future.', 'Error', 'OK');
      return;
    }
    const paymentsTotal = all.reduce((s, p) => s + num(p.amount), 0);
    if (all.length > 0 && calc.tsp > 0 && Math.abs(paymentsTotal - calc.tsp) >= 1) {
      Alert.alert(
        'Payment total does not match Total (TSP)',
        `Payments total ${fmtINR(paymentsTotal)} but Total (TSP) is ${fmtINR(calc.tsp)}. Do you still want to save?`,
        [
          {text: 'Go back', style: 'cancel'},
          {text: 'Save anyway', onPress: () => send(all)},
        ],
      );
      return;
    }
    send(all);
  };

  const send = all => {
    const reference = {};
    REFERENCE_FIELDS.forEach(rf => {
      reference[rf.key] = refs[rf.key] || null;
    });
    const body = {
      customer: f.customer.trim(),
      leadId: '',
      projectName: f.projectName,
      email: f.email.trim(),
      contactName: f.contactName.trim(),
      bookingDate: f.bookingDate,
      RM: f.rm,
      unit: f.unit,
      size: f.size,
      product: f.product,
      paymentplan: f.paymentplan,
      bsp1: f.bsp1,
      schem: f.schem,
      reference,
      paymentDetails: all.map(p => ({
        amount: num(p.amount),
        date: p.date,
        status: p.status,
        mode: p.mode,
        ...(p.mode === 'online' && {transactionNo: p.transactionNo}),
        ...(p.mode === 'cheque' && {chequeNumber: p.chequeNumber}),
      })),
      BSP: num(f.bsp),
      GST: calc.bsp.gst,
      GSTPercentage: num(f.gstPct),
      OtherCharges: num(f.otherCharges),
      OtherGST: calc.other.gst,
      OtherGSTPercentage: num(f.otherPct),
      positioningCharges: num(f.positioningCharges),
      positioningGST: calc.pos.gst,
      positioningGSTPercentage: num(f.positioningPct),
      positioningGstTotal: calc.pos.total,
      PLC: num(f.plc),
      PLCGST: calc.plc.gst,
      PLCGSTPercentage: num(f.plcPct),
      TSP: calc.tsp,
      totalReceived: all.filter(p => p.status === 'paid').reduce((s, p) => s + num(p.amount), 0),
      GrossRevenue: num(f.grossRevenue),
      CpRevenue: num(f.cpRevenue),
      Discount: num(f.discount),
      netRevenue: calc.netRevenue,
      remark: f.remark,
      bookingStatus: f.bookingStatus,
    };
    setSaving(true);
    const done = res => {
      setSaving(false);
      if (res?.status) {
        showToast(isEdit ? 'Booking updated successfully!' : 'Booking added successfully!', 'Success', 'OK');
        if (!isEdit) {
          navigation.goBack();
        }
      } else {
        showToast(res?.message || (isEdit ? 'Failed to update booking' : 'Failed to add booking'), 'Error', 'OK');
      }
    };
    if (isEdit) {
      API.putAuthAPI(body, `update-booking/${bookingId}`, token, null, done);
    } else {
      API.postAuthAPI(body, 'add-booking', token, null, done);
    }
  };

  const text = (key, label, props = {}) => (
    <Field label={label}>
      <TextInput
        style={styles.input}
        value={String(f[key])}
        placeholder={props.placeholder || label}
        placeholderTextColor="#999"
        onChangeText={t => set(key, props.numeric ? numeric(t) : t)}
        keyboardType={props.keyboardType || (props.numeric ? 'decimal-pad' : 'default')}
        autoCapitalize={props.autoCapitalize}
      />
    </Field>
  );

  // money line: amount + gst% + gst value + total
  const priceBlock = (title, kAmt, kPct, rowCalc) => (
    <View style={styles.priceBox}>
      <Text style={styles.priceTitle}>{title}</Text>
      <View style={{flexDirection: 'row', gap: 8}}>
        <View style={{flex: 1.4}}>
          <Text style={styles.label}>{'Amount'}</Text>
          <TextInput
            style={styles.input}
            value={String(f[kAmt])}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor="#999"
            onChangeText={t => set(kAmt, numeric(t))}
          />
        </View>
        <View style={{flex: 1}}>
          <Text style={styles.label}>{'GST %'}</Text>
          <TextInput
            style={styles.input}
            value={String(f[kPct])}
            keyboardType="decimal-pad"
            onChangeText={t => set(kPct, numeric(t))}
          />
        </View>
      </View>
      <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 8}}>
        <Text style={styles.calcText}>{`GST Value: ${fmtINR(rowCalc.gst)}`}</Text>
        <Text style={[styles.calcText, {fontWeight: '800'}]}>{`Total: ${fmtINR(rowCalc.total)}`}</Text>
      </View>
    </View>
  );

  const dateValue = () => {
    if (!datePicker) {
      return new Date();
    }
    const cur =
      datePicker.target === 'booking'
        ? f.bookingDate
        : (datePicker.target === 'received' ? received : next)[datePicker.index]?.date;
    return cur ? new Date(`${cur}T00:00:00`) : new Date();
  };

  const onDatePicked = d => {
    const ymd = toYMD(d);
    const tgt = datePicker;
    setDatePicker(null);
    if (tgt.target === 'booking') {
      set('bookingDate', ymd);
      return;
    }
    const isRec = tgt.target === 'received';
    const list = isRec ? received : next;
    const row = list[tgt.index];
    if (row.status === 'paid' && isFuture(ymd)) {
      showToast('Paid payment date cannot be in the future.', 'Error', 'OK');
      return;
    }
    updateRow(list, isRec ? setReceived : setNext, tgt.index, {date: ymd});
  };

  const planOptions = plans.map(p => ({
    label: `${p.name} (${p.installments.map(i => `${i.percentage}%`).join(' : ')})`,
    value: p.name,
  }));

  if (loading) {
    return (
      <MainContainer HaderName={'Edit Booking'} screenType={3} backgroundColor={COLORS.White}>
        <ActivityIndicator style={{marginTop: 40}} color={COLORS.Blue} />
      </MainContainer>
    );
  }

  return (
    <MainContainer
      HaderName={isEdit ? 'Edit Booking' : 'Add Booking'}
      screenType={3}
      backgroundColor={COLORS.White}>
      <KeyboardAvoidingView
        style={{flex: 1, width: '100%'}}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={{flex: 1, backgroundColor: COLORS.lightWhite}}
          contentContainerStyle={{padding: 12, paddingBottom: 80}}
          keyboardShouldPersistTaps="handled">
          {/* Basic detail */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{isEdit ? 'Edit Booking' : 'Basic Detail'}</Text>
            {text('customer', 'Customer *', {placeholder: 'Enter name'})}
            <Field label="Project Name *">
              <Dropdown
                style={styles.input}
                placeholderStyle={styles.ph}
                selectedTextStyle={styles.sel}
                data={projects}
                search
                searchPlaceholder="Search..."
                maxHeight={280}
                labelField="label"
                valueField="value"
                placeholder="Select Project"
                value={f.projectName}
                onChange={it => set('projectName', it.value)}
              />
            </Field>
            {text('product', 'Product', {placeholder: 'Enter product'})}
            {text('email', 'Email *', {keyboardType: 'email-address', autoCapitalize: 'none'})}
            {text('rm', 'R.M.', {placeholder: 'Enter RM'})}
            {text('contactName', 'Contact Number *', {placeholder: 'Enter contact number', keyboardType: 'phone-pad'})}
            {text('unit', 'Unit *')}
            <Field label="Booking Date *">
              <Pressable
                style={[styles.input, {justifyContent: 'center'}]}
                onPress={() => setDatePicker({target: 'booking'})}>
                <Text style={{color: f.bookingDate ? COLORS.Black : '#999', fontSize: 15}}>
                  {f.bookingDate || 'Select date'}
                </Text>
              </Pressable>
            </Field>
            {text('size', 'Size *')}
            <Field label="Payment Plan *">
              <Dropdown
                style={styles.input}
                placeholderStyle={styles.ph}
                selectedTextStyle={styles.sel}
                data={planOptions}
                search
                searchPlaceholder="Search..."
                maxHeight={280}
                labelField="label"
                valueField="value"
                placeholder="Select Payment Plan"
                value={f.paymentplan}
                onChange={it => applyPlan(it.value)}
              />
            </Field>
            {text('bsp1', 'BSP (rate)', {placeholder: 'e.g. 10,000/-sqft'})}
            {text('schem', 'Scheme')}
          </View>

          {/* References */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{'Reference'}</Text>
            {treeLoading && <ActivityIndicator color={COLORS.Blue} style={{marginBottom: 6}} />}
            {REFERENCE_FIELDS.map(rf => (
              <Field key={rf.key} label={rf.label}>
                <Dropdown
                  style={styles.input}
                  placeholderStyle={styles.ph}
                  selectedTextStyle={styles.sel}
                  data={optionsFor(rf.role)}
                  search
                  searchPlaceholder="Search..."
                  maxHeight={260}
                  labelField="label"
                  valueField="value"
                  placeholder={`Select ${rf.label}`}
                  value={refs[rf.key] || null}
                  onChange={it => pickReference(rf, it.value)}
                />
                {!!refs[rf.key] && (
                  <Pressable onPress={() => setRefs(prev => ({...prev, [rf.key]: null}))}>
                    <Text style={{color: COLORS.Red, fontSize: 11, marginTop: 2}}>{'Clear'}</Text>
                  </Pressable>
                )}
              </Field>
            ))}
          </View>

          {/* Price detail */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{'Price Detail'}</Text>
            {priceBlock('BSP', 'bsp', 'gstPct', calc.bsp)}
            {priceBlock('Other charges', 'otherCharges', 'otherPct', calc.other)}
            {priceBlock('Possession charges', 'positioningCharges', 'positioningPct', calc.pos)}
            {priceBlock('PLC', 'plc', 'plcPct', calc.plc)}
            <View style={styles.totalBox}>
              <Text style={{fontSize: 14, fontWeight: '700', color: COLORS.Black}}>{'Total (TSP)'}</Text>
              <Text style={{fontSize: 20, fontWeight: '800', color: COLORS.Blue}}>{fmtINR(calc.tsp)}</Text>
            </View>
          </View>

          {renderRows('Received Payment', received, setReceived, true)}

          {/* Revenue */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{'Revenue'}</Text>
            {text('grossRevenue', 'Gross Revenue', {numeric: true})}
            {text('cpRevenue', '- CP Revenue', {numeric: true})}
            {text('discount', '- Discount', {numeric: true})}
            <View style={styles.totalBox}>
              <Text style={{fontSize: 14, fontWeight: '700', color: COLORS.Black}}>{'Net Revenue'}</Text>
              <Text style={{fontSize: 18, fontWeight: '800', color: COLORS.Green}}>{fmtINR(calc.netRevenue)}</Text>
            </View>
          </View>

          {renderRows('Next Payment', next, setNext, false)}

          {/* Remark */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{'Remark'}</Text>
            <Field label="Booking Status">
              <View style={{flexDirection: 'row', gap: 8}}>
                {['confirmed', 'pending', 'cancelled'].map(st => (
                  <Pressable
                    key={st}
                    onPress={() => set('bookingStatus', st)}
                    style={[styles.chip, f.bookingStatus === st && {backgroundColor: COLORS.Blue}]}>
                    <Text
                      style={{
                        color: f.bookingStatus === st ? COLORS.White : COLORS.Black,
                        fontSize: 12,
                        fontWeight: '700',
                      }}>
                      {st.charAt(0).toUpperCase() + st.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Field>
            <Field label="Remark">
              <TextInput
                style={[styles.input, {height: 90, textAlignVertical: 'top', paddingTop: 10}]}
                value={f.remark}
                multiline
                placeholder="Enter any remarks here"
                placeholderTextColor="#999"
                onChangeText={t => set('remark', t)}
              />
            </Field>
          </View>

          <Pressable onPress={submit} disabled={saving} style={[styles.saveBtn, saving && {opacity: 0.6}]}>
            {saving ? (
              <ActivityIndicator color={COLORS.White} />
            ) : (
              <Text style={styles.saveText}>{isEdit ? 'Update Booking' : 'Save Booking'}</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <DatePicker
        modal
        open={!!datePicker}
        date={dateValue()}
        mode="date"
        onConfirm={onDatePicked}
        onCancel={() => setDatePicker(null)}
      />
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  section: {backgroundColor: COLORS.White, borderRadius: 10, padding: 12, marginBottom: 12, elevation: 1},
  sectionTitle: {fontSize: 16, fontWeight: '800', color: COLORS.Black},
  label: {fontSize: 12, fontWeight: '600', color: '#444', marginBottom: 4},
  input: {
    height: 44,
    backgroundColor: '#F2F2F2',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
    color: COLORS.Black,
  },
  ph: {fontSize: 15, color: '#999'},
  sel: {fontSize: 15, color: COLORS.Black},
  priceBox: {marginTop: 12, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#E5E7EB'},
  priceTitle: {fontSize: 14, fontWeight: '700', color: COLORS.Black, marginBottom: 6},
  calcText: {fontSize: 12, color: '#444'},
  totalBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  payBox: {marginTop: 10, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#E5E7EB'},
  chip: {paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: '#E5E7EB'},
  saveBtn: {
    height: 48,
    borderRadius: 10,
    backgroundColor: COLORS.Blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveText: {color: COLORS.White, fontSize: 16, fontWeight: '700'},
});

const mapStateToProps = state => ({authData: state.AuthReducer});

export default connect(mapStateToProps, React.memo)(AddEditBooking);
