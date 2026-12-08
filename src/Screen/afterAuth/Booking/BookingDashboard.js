/* eslint-disable react-native/no-inline-styles */
/* eslint-disable react-hooks/exhaustive-deps */
import React, {useCallback, useEffect, useState} from 'react';
import {connect} from 'react-redux';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import MainContainer from '../../../components/MainContainer';
import {COLORS} from '../../../styles/themes';
import {API} from '../../../API';
import {showToast} from '../../../components/showToast';
import {fmtINR} from './bookingUtils';

// keys the backend returns in performanceOverview -> table title (same as web)
const PERFORMANCE_TITLES = [
  ['vertical', 'Vertical'],
  ['ad', 'AD'],
  ['vp', 'VP'],
  ['avp', 'AVP'],
  ['gm', 'GM'],
  ['agm', 'AGM'],
  ['tlcp', 'TL/CP'],
  ['srportfoliomanager', 'Sr. Portfolio Manager'],
  ['portfoliomanager', 'Portfolio Manager'],
  ['as', 'AS'],
  ['asportfoliomanager', 'As. Portfolio Manager'],
  ['srbde', 'Sr. BDE'],
  ['bde', 'BDE'],
  ['employee', 'Employee'],
];

const SummaryCard = ({title, value, count, color}) => (
  <View style={[styles.card, {borderLeftColor: color}]}>
    <Text style={styles.cardTitle}>{title}</Text>
    <Text style={styles.cardValue}>{value}</Text>
    {count !== null && <Text style={styles.cardCount}>{`${count} bookings`}</Text>}
  </View>
);

const PerformanceTable = ({title, data}) => (
  <View style={styles.table}>
    <Text style={styles.tableTitle}>{title}</Text>
    <View style={[styles.tr, {backgroundColor: '#F3F4F6'}]}>
      <Text style={[styles.th, {flex: 1.4}]}>{'Name'}</Text>
      <Text style={[styles.th, {flex: 1, textAlign: 'right'}]}>{'This Month'}</Text>
      <Text style={[styles.th, {flex: 1, textAlign: 'right'}]}>{'This Year'}</Text>
    </View>
    {data.length === 0 ? (
      <Text style={{padding: 10, color: '#888', fontSize: 12}}>{'No data'}</Text>
    ) : (
      data.map((r, i) => (
        <View key={`${r._id || i}`} style={styles.tr}>
          <Text style={[styles.td, {flex: 1.4}]} numberOfLines={1}>
            {r.name || '--'}
          </Text>
          <Text style={[styles.td, {flex: 1, textAlign: 'right'}]}>{fmtINR(r.thisMonth)}</Text>
          <Text style={[styles.td, {flex: 1, textAlign: 'right'}]}>{fmtINR(r.thisYear)}</Text>
        </View>
      ))
    )}
  </View>
);

const BookingDashboard = ({authData}) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    API.getAuthAPI('booking-overview', authData?.sessionId, null, res => {
      setLoading(false);
      setRefreshing(false);
      if (res?.status) {
        setData(res?.data?.data || null);
      } else {
        // the web falls back to fake numbers here; the app never shows made-up data
        setData(null);
        showToast(res?.message || 'Failed to fetch booking metrics', 'Error', 'OK');
      }
    });
  }, [authData?.sessionId]);

  useEffect(() => {
    load();
  }, []);

  const d = data;
  return (
    <MainContainer HaderName={'Booking Overview'} screenType={3} backgroundColor={COLORS.White}>
      {loading ? (
        <ActivityIndicator style={{marginTop: 40}} color={COLORS.Blue} />
      ) : !d ? (
        <Text style={{textAlign: 'center', marginTop: 40, color: '#777'}}>{'No data found'}</Text>
      ) : (
        <ScrollView
          style={{flex: 1, width: '100%', backgroundColor: COLORS.lightWhite}}
          contentContainerStyle={{padding: 12, paddingBottom: 60}}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }>
          <SummaryCard
            title="Total Booking"
            value={fmtINR(d.total?.totalBookingAmount)}
            count={d.total?.totalBookings || 0}
            color="#4318FF"
          />
          <SummaryCard
            title="Booking This Year"
            value={fmtINR(d.thisYear?.bookingsThisYearAmount)}
            count={d.thisYear?.bookingsThisYear || 0}
            color="#05CD99"
          />
          <SummaryCard
            title="Booking this Month"
            value={fmtINR(d.thisMonth?.bookingsThisMonthAmount)}
            count={d.thisMonth?.bookingsThisMonth || 0}
            color="#FFB547"
          />
          <SummaryCard
            title="Cancel Booking"
            value={fmtINR(d.cancelBookings?.cancelBookingAmount)}
            count={d.cancelBookings?.cancelBookings || 0}
            color="#EE5D50"
          />
          <SummaryCard
            title="Pending Amount"
            value={fmtINR(d.pendingAmount)}
            count={null}
            color="#3E82F7"
          />
          <SummaryCard
            title="Current Month Pending"
            value={fmtINR(d.pendingThisMonth)}
            count={null}
            color="#6C5DD3"
          />

          <Text style={styles.heading}>{'Performance Overview'}</Text>
          {PERFORMANCE_TITLES.filter(([k]) => d.performanceOverview?.[k] !== undefined).map(
            ([k, title]) => (
              <PerformanceTable key={k} title={title} data={d.performanceOverview[k] || []} />
            ),
          )}
        </ScrollView>
      )}
    </MainContainer>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.White,
    borderRadius: 10,
    borderLeftWidth: 5,
    padding: 14,
    marginBottom: 10,
    elevation: 1,
  },
  cardTitle: {fontSize: 13, color: '#6b7280', fontWeight: '600'},
  cardValue: {fontSize: 22, fontWeight: '800', color: COLORS.Black, marginTop: 4},
  cardCount: {fontSize: 12, color: '#6b7280', marginTop: 2},
  heading: {fontSize: 17, fontWeight: '800', color: COLORS.Black, marginTop: 14, marginBottom: 8},
  table: {backgroundColor: COLORS.White, borderRadius: 10, marginBottom: 12, overflow: 'hidden', elevation: 1},
  tableTitle: {fontSize: 14, fontWeight: '700', color: COLORS.Black, padding: 10},
  tr: {flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: 0.5, borderTopColor: '#E5E7EB'},
  th: {fontSize: 11, fontWeight: '700', color: '#555'},
  td: {fontSize: 12, color: COLORS.Black},
});

const mapStateToProps = state => ({authData: state.AuthReducer});

export default connect(mapStateToProps, React.memo)(BookingDashboard);
