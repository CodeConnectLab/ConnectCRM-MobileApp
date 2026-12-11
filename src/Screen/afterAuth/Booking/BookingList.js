/* eslint-disable react-native/no-inline-styles */
/* eslint-disable react-hooks/exhaustive-deps */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {connect} from 'react-redux';
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import {Dropdown} from 'react-native-element-dropdown';
import {useNavigation} from '@react-navigation/native';
import MainContainer from '../../../components/MainContainer';
import {COLORS} from '../../../styles/themes';
import {API} from '../../../API';
import {END_POINT} from '../../../API/UrlProvider';
import {ScreenIdentifiers} from '../../../routes';
import {fmtINR, fmtDate, STATUS_COLORS, REFERENCE_FIELDS} from './bookingUtils';
import {showToast} from '../../../components/showToast';
import {useUserRole} from '../../../utils/useUserRole';
import {apiErrorMessage} from '../../../utils/apiError';

const LIMIT = 10;

// Same four lists as the web Booking menu
const TYPES = {
  all: {title: 'All Booking', endpoint: 'get-booking-list', canAdd: true},
  new: {title: 'New Booking', endpoint: 'new-booking', canAdd: false},
  cancelled: {
    title: 'Cancel Booking',
    endpoint: 'get-booking-list',
    extra: 'bookingStatus=cancelled',
    canAdd: false,
  },
  upcoming: {
    title: 'Upcoming Payments',
    endpoint: 'get-upcomming-booking',
    canAdd: true,
    filter: true,
  },
};

// roles the Upcoming Payments filter can narrow by (same as web)
const FILTER_KEYS = ['employee', 'tlcp', 'avp', 'vp', 'agm', 'gm', 'vertical'];

const Row = ({label, value}) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={styles.rowValue}>{value}</Text>
  </View>
);

const BookingList = ({user, authData, route}) => {
  const navigation = useNavigation();
  const type = route?.params?.type || 'all';
  const cfg = TYPES[type] || TYPES.all;
  const token = authData?.sessionId;
  // only the company owner can remove a booking (the server checks it too)
  const {isCompanyOwner} = useUserRole(user, authData);

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalDocs, setTotalDocs] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState({});
  const [users, setUsers] = useState([]);
  const latest = useRef(0);

  // debounce the search box
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);

  const buildUrl = pageNo => {
    const p = [`page=${pageNo}`, `limit=${LIMIT}`];
    if (type !== 'upcoming') {
      p.push('sortBy=createdAt', 'sortOrder=desc');
    }
    if (cfg.extra) {
      p.push(cfg.extra);
    }
    if (debounced) {
      p.push(`search=${encodeURIComponent(debounced)}`);
    }
    Object.keys(filters).forEach(k => {
      if (filters[k]) {
        p.push(`${k}=${filters[k]}`);
      }
    });
    return `${cfg.endpoint}?${p.join('&')}`;
  };

  const load = useCallback(
    (pageNo, mode) => {
      const requestId = ++latest.current;
      if (mode === 'first') {
        setLoading(true);
      }
      if (mode === 'more') {
        setLoadingMore(true);
      }
      API.getAuthAPI(buildUrl(pageNo), token, null, res => {
        // an older response must not overwrite the newest one
        if (requestId !== latest.current) {
          return;
        }
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
        const d = res?.status ? res?.data?.data : null;
        const docs = d?.docs || [];
        setItems(prev => (mode === 'more' ? [...prev, ...docs] : docs));
        setPage(pageNo);
        setTotalDocs(d?.totalDocs || 0);
        setHasNext(!!d?.hasNextPage);
      });
    },
    [type, debounced, filters, token],
  );

  useEffect(() => {
    load(1, 'first');
  }, [type, debounced, filters]);

  // refresh when coming back from Add / Edit
  useEffect(() => {
    const unsub = navigation.addListener('focus', () => load(1, 'refresh'));
    return unsub;
  }, [navigation, load]);

  useEffect(() => {
    if (cfg.filter) {
      API.getAuthAPI(END_POINT.afterAuth.users, token, null, res => {
        if (res?.status) {
          setUsers((res?.data?.data || []).filter(u => u.isActive));
        }
      });
    }
  }, [type]);

  const removeBooking = item =>
    Alert.alert(
      'Remove booking',
      `Remove the booking of "${item.customer}" (${fmtINR(
        item.TSP ?? item.BookingAmount,
      )})? It will disappear from all booking lists and totals.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            API.deleteAuthAPI(null, `delete-booking/${item._id}`, token, null, res => {
              if (res?.status) {
                showToast('Booking removed', 'Success', 'OK');
                load(1, 'refresh');
              } else {
                showToast(apiErrorMessage(res, 'Booking not removed'), 'Error', 'OK');
              }
            }),
        },
      ],
    );

  const openBooking = item =>
    navigation.navigate(ScreenIdentifiers.AddEditBooking, {bookingId: item._id});

  const renderItem = ({item}) => {
    const status = String(item.bookingStatus || '').toLowerCase();
    const sc = STATUS_COLORS[status] || STATUS_COLORS.cancelled;
    return (
      <Pressable onPress={() => openBooking(item)} style={styles.card}>
        <View style={{flexDirection: 'row', alignItems: 'center'}}>
          <Text style={styles.name} numberOfLines={1}>
            {item.customer || '--'}
          </Text>
          {type !== 'upcoming' && (
            <View style={[styles.tag, {backgroundColor: sc.bg}]}>
              <Text style={{color: sc.fg, fontSize: 11, fontWeight: '700'}}>
                {status ? status.charAt(0).toUpperCase() + status.slice(1) : '--'}
              </Text>
            </View>
          )}
          {type === 'upcoming' && item.isOverdue && (
            <View style={[styles.tag, {backgroundColor: '#FEE2E2'}]}>
              <Text style={{color: '#B91C1C', fontSize: 11, fontWeight: '700'}}>{'Overdue'}</Text>
            </View>
          )}
        </View>
        <Row label="Contact" value={item.contactName || '--'} />
        {type !== 'upcoming' && (
          <Row label="Total Unit Cost" value={fmtINR(item.TSP)} />
        )}
        {(type === 'new' || type === 'cancelled') && (
          <Row label="Email" value={item.email || '--'} />
        )}
        {type === 'upcoming' ? (
          <>
            <Row label="Booking Amount" value={fmtINR(item.BookingAmount)} />
            <Row label="Received Amount" value={fmtINR(item.receivedAmount)} />
            <Row label="Due Payment" value={fmtINR(item.DuePayement)} />
            <Row
              label="Next Due Amount"
              value={item.nextdueamount ? fmtINR(item.nextdueamount.amount) : 'N/A'}
            />
            <Row
              label="Next Due Date"
              value={item.nextdueamount ? fmtDate(item.nextdueamount.date) : 'N/A'}
            />
            <Row label="Booking Date" value={fmtDate(item.bookingDate) || '--'} />
          </>
        ) : (
          <>
            <Row
              label="Total Received"
              value={fmtINR(item.receivedAmount ?? item.totalReceived)}
            />
            <Row
              label="Remaining"
              value={fmtINR(
                item.remainingAmount ??
                  Math.max((item.TSP || 0) - (item.totalReceived || 0), 0),
              )}
            />
          </>
        )}
        {isCompanyOwner && (
          <Pressable onPress={() => removeBooking(item)} style={styles.removeBtn}>
            <Text style={{color: COLORS.Red, fontSize: 12, fontWeight: '700'}}>
              {'Remove'}
            </Text>
          </Pressable>
        )}
      </Pressable>
    );
  };

  const hasFilter = Object.keys(filters).some(k => filters[k]);
  const optionsFor = role =>
    users.filter(u => u.role === role).map(u => ({label: u.name, value: u._id}));

  return (
    <MainContainer HaderName={cfg.title} screenType={3} backgroundColor={COLORS.White}>
      <View style={{flex: 1, width: '100%', backgroundColor: COLORS.lightWhite}}>
        <View style={{flexDirection: 'row', gap: 8, padding: 12, alignItems: 'center'}}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name, email or number"
            placeholderTextColor="#999"
            style={styles.search}
          />
          {cfg.filter && (
            <Pressable
              onPress={() => {
                setDraft(filters);
                setFilterOpen(true);
              }}
              style={[styles.filterBtn, hasFilter && {backgroundColor: COLORS.Blue}]}>
              <Text style={{color: hasFilter ? COLORS.White : COLORS.Blue, fontWeight: '700', fontSize: 12}}>
                {'Filter'}
              </Text>
            </Pressable>
          )}
        </View>

        <Text style={styles.count}>
          {loading ? '...' : `Showing ${items.length} of ${totalDocs} bookings`}
          {hasFilter ? '  •  Filter applied' : ''}
        </Text>

        {loading ? (
          <ActivityIndicator style={{marginTop: 30}} color={COLORS.Blue} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(i, idx) => `${i._id}-${idx}`}
            renderItem={renderItem}
            contentContainerStyle={{padding: 12, paddingBottom: 100}}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  load(1, 'refresh');
                }}
              />
            }
            onEndReachedThreshold={0.4}
            onEndReached={() => {
              if (hasNext && !loadingMore && !loading) {
                load(page + 1, 'more');
              }
            }}
            ListFooterComponent={
              loadingMore ? <ActivityIndicator style={{margin: 12}} color={COLORS.Blue} /> : null
            }
            ListEmptyComponent={
              <Text style={{textAlign: 'center', marginTop: 40, color: '#777'}}>
                {'No bookings found'}
              </Text>
            }
          />
        )}

        {cfg.canAdd && (
          <Pressable
            onPress={() => navigation.navigate(ScreenIdentifiers.AddEditBooking, {})}
            style={styles.fab}>
            <Text style={{color: COLORS.White, fontSize: 26, marginTop: -2}}>{'+'}</Text>
          </Pressable>
        )}
      </View>

      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
        <View style={styles.modalBg}>
          <View style={styles.sheet}>
            <Text style={{fontSize: 16, fontWeight: '700', color: COLORS.Black}}>{'Advanced Filter'}</Text>
            <ScrollView style={{maxHeight: 420}} keyboardShouldPersistTaps="handled">
              {FILTER_KEYS.map(k => {
                const f = REFERENCE_FIELDS.find(r => r.key === k);
                return (
                  <View key={k}>
                    <Text style={styles.fLabel}>{f.label}</Text>
                    <Dropdown
                      style={styles.dd}
                      placeholderStyle={{fontSize: 14, color: '#999'}}
                      selectedTextStyle={{fontSize: 14, color: COLORS.Black}}
                      data={optionsFor(f.role)}
                      search
                      searchPlaceholder="Search..."
                      maxHeight={260}
                      labelField="label"
                      valueField="value"
                      placeholder={`Select ${f.label}`}
                      value={draft[k] || null}
                      onChange={it => setDraft(prev => ({...prev, [k]: it.value}))}
                    />
                  </View>
                );
              })}
            </ScrollView>
            <View style={{flexDirection: 'row', gap: 10, marginTop: 16}}>
              <Pressable
                onPress={() => {
                  setFilters({});
                  setDraft({});
                  setFilterOpen(false);
                }}
                style={[styles.mBtn, {backgroundColor: '#E5E7EB'}]}>
                <Text style={{fontWeight: '700', color: COLORS.Black}}>{'Reset'}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setFilters(draft);
                  setFilterOpen(false);
                }}
                style={[styles.mBtn, {backgroundColor: COLORS.Blue}]}>
                <Text style={{fontWeight: '700', color: COLORS.White}}>{'Apply Filters'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  removeBtn: {
    alignSelf: 'flex-end',
    marginTop: 8,
    borderWidth: 1,
    borderColor: COLORS.Red,
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  search: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.White,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.Black,
  },
  filterBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.Blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {fontSize: 12, color: '#555', paddingHorizontal: 14, marginBottom: 2},
  card: {backgroundColor: COLORS.White, borderRadius: 10, padding: 12, marginBottom: 10, elevation: 1},
  name: {flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.Black},
  tag: {paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10},
  row: {flexDirection: 'row', justifyContent: 'space-between', marginTop: 4},
  rowLabel: {fontSize: 12, color: '#6b7280'},
  rowValue: {fontSize: 13, color: COLORS.Black, fontWeight: '600', maxWidth: '60%', textAlign: 'right'},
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
  modalBg: {flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end'},
  sheet: {backgroundColor: COLORS.White, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16},
  fLabel: {fontSize: 13, fontWeight: '600', color: COLORS.Black, marginTop: 12, marginBottom: 6},
  dd: {height: 44, backgroundColor: '#F2F2F2', borderRadius: 8, paddingHorizontal: 12},
  mBtn: {flex: 1, height: 42, borderRadius: 8, alignItems: 'center', justifyContent: 'center'},
});

const mapStateToProps = state => ({
  user: state.userReducer,
  authData: state.AuthReducer,
});

export default connect(mapStateToProps, React.memo)(BookingList);
