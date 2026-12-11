/* eslint-disable react-native/no-inline-styles */
import React, {useMemo, useRef, useState} from 'react';
import {View, Text, Pressable, ActivityIndicator, StyleSheet} from 'react-native';
import {Dropdown} from 'react-native-element-dropdown';
import {useNavigation} from '@react-navigation/native';
import {COLORS} from '../styles/themes';
import {API} from '../API';
import {END_POINT} from '../API/UrlProvider';
import {ScreenIdentifiers} from '../routes';

// Flatten the team hierarchy into a searchable list of employees
const collectEmployees = (nodes = [], result = [], seen = new Set()) => {
  nodes.forEach(node => {
    if (node?._id && !seen.has(node._id)) {
      seen.add(node._id);
      result.push({
        value: node._id,
        label: `${node.name}${node.role ? ` (${node.role})` : ''}`,
        name: node.name,
      });
    }
    if (node?.children?.length) {
      collectEmployees(node.children, result, seen);
    }
  });
  return result;
};

const StatBox = ({label, value}) => (
  <View style={styles.statBox}>
    <Text style={styles.statValue}>{value ?? 0}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

// One row of the team tree (expandable)
const TreeNode = ({node, depth}) => {
  const [open, setOpen] = useState(false);
  const hasChildren = node?.children?.length > 0;
  return (
    <View>
      <Pressable
        disabled={!hasChildren}
        onPress={() => setOpen(o => !o)}
        style={[styles.treeRow, {marginLeft: depth * 14}]}>
        <View style={{flex: 1}}>
          <Text style={styles.treeName}>
            {hasChildren ? (open ? '▾ ' : '▸ ') : '• '}
            {node.name}
            <Text style={styles.treeRole}>{`  ${node.role || ''}`}</Text>
          </Text>
          <Text style={styles.treeStats}>
            {`Assigned ${node.leadStats?.totalAssigned ?? 0} · Follow-up ${
              node.leadStats?.followUp ?? 0
            } · Closed ${node.leadStats?.closed ?? 0} · Lost ${
              node.leadStats?.lost ?? 0
            }`}
          </Text>
        </View>
        {hasChildren && (
          <Text style={styles.treeCount}>{node.totalSubordinates}</Text>
        )}
      </Pressable>
      {open &&
        node.children.map(child => (
          <TreeNode key={child._id} node={child} depth={depth + 1} />
        ))}
    </View>
  );
};

const EmployeeDashboardSection = ({authData, hierarchy, hierarchyLoading}) => {
  const navigation = useNavigation();
  const [selectedId, setSelectedId] = useState(null);
  const [employeeData, setEmployeeData] = useState(null);
  const [loading, setLoading] = useState(false);
  const latestRef = useRef(null);

  const options = useMemo(
    () =>
      collectEmployees(hierarchy?.hierarchy || []).sort((a, b) =>
        a.label.localeCompare(b.label),
      ),
    [hierarchy],
  );

  const fetchEmployee = employeeId => {
    latestRef.current = employeeId;
    setLoading(true);
    setEmployeeData(null);
    API.getAuthAPI(
      `${END_POINT.afterAuth.dashboard}?employeeId=${employeeId}`,
      authData?.sessionId,
      navigation,
      res => {
        // ignore late responses when another employee was picked meanwhile
        if (latestRef.current !== employeeId) {
          return;
        }
        setLoading(false);
        if (res?.status) {
          setEmployeeData(res?.data?.data || null);
        }
      },
    );
  };

  const onSelect = item => {
    setSelectedId(item.value);
    fetchEmployee(item.value);
  };

  const clearSelection = () => {
    latestRef.current = null;
    setSelectedId(null);
    setEmployeeData(null);
    setLoading(false);
  };

  const selected = options.find(o => o.value === selectedId);

  // `ts` makes every card tap a fresh request, so the filter is re-applied
  // even when the same employee/status is opened twice.
  const openLeads = (screen, extra = {}) => {
    const params = {
      assignedAgent: selectedId,
      assignedAgentName: selected?.name || null,
      headerTitle: null,
      ts: Date.now(),
      ...extra,
    };
    if (screen === ScreenIdentifiers.ImportedLead) {
      navigation.navigate(ScreenIdentifiers.ImportedLead, params);
    } else {
      navigation.navigate(ScreenIdentifiers.Dashboard, {screen, params});
    }
  };

  // Each top card opens the SAME list its number is counted from
  const onTopMetric = item => {
    const route = item?.webroute || '';
    if (route.includes('/leads/followup')) {
      openLeads(ScreenIdentifiers.FollowupScreen);
    } else if (route.includes('/leads/imported')) {
      openLeads(ScreenIdentifiers.ImportedLead);
    } else if (route.includes('/leads/outsourced')) {
      openLeads(ScreenIdentifiers.Outsourcedlead);
    } else {
      openLeads(ScreenIdentifiers.AllLeadsScreen);
    }
  };

  // Employees without a team have nobody to search
  if (!hierarchyLoading && options.length === 0) {
    return null;
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{'Employee Dashboard'}</Text>
      <Text style={styles.sub}>{'Search an employee to see their leads.'}</Text>

      <Dropdown
        style={styles.dropdown}
        placeholderStyle={styles.placeholder}
        selectedTextStyle={styles.selectedText}
        inputSearchStyle={styles.searchInput}
        data={options}
        search
        searchPlaceholder="Search employee by name..."
        maxHeight={300}
        labelField="label"
        valueField="value"
        placeholder={hierarchyLoading ? 'Loading team...' : 'Select employee'}
        value={selectedId}
        onChange={onSelect}
      />

      {selectedId && (
        <Pressable onPress={clearSelection}>
          <Text style={styles.clear}>{'Clear selection'}</Text>
        </Pressable>
      )}

      {loading && <ActivityIndicator style={{marginTop: 14}} color={COLORS.Blue} />}

      {!loading && employeeData && (
        <View style={{marginTop: 12}}>
          <Text style={styles.sub}>
            {`Showing leads of ${employeeData?.selectedEmployee?.name || ''} (${
              employeeData?.selectedEmployee?.role || ''
            }). Tap a box to open the leads.`}
          </Text>
          <View style={styles.wrap}>
            {(employeeData?.topMetrics || []).map((item, i) => (
              <Pressable
                key={item?.title || i}
                onPress={() => onTopMetric(item)}
                style={styles.metricBox}>
                <View
                  style={{
                    width: 36,
                    height: 5,
                    borderRadius: 3,
                    backgroundColor: item?.color || COLORS.Blue,
                    marginBottom: 6,
                  }}
                />
                <Text style={styles.metricValue}>{item?.value ?? 0}</Text>
                <Text style={styles.metricLabel}>{item?.title}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.wrap}>
            {(employeeData?.activityMetrics || []).map((item, i) => (
              <Pressable
                key={item?.title || i}
                onPress={() =>
                  openLeads(ScreenIdentifiers.AllLeadsScreen, {
                    leadStatus: item?.leadStatus,
                    headerTitle: item?.title || null,
                  })
                }
                style={styles.metricBox}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: item?.color || COLORS.Green,
                    }}
                  />
                  <Text style={styles.metricValue}>{item?.today ?? 0}</Text>
                </View>
                <Text style={styles.metricLabel}>{item?.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

export const SubordinateHierarchyCard = ({hierarchy, loading}) => {
  if (loading || !hierarchy || !(hierarchy?.totalSubordinates > 0)) {
    return null;
  }
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{'My Team'}</Text>
      <Text style={styles.sub}>
        {`${hierarchy.totalSubordinates} team members under you`}
      </Text>
      <View style={styles.wrap}>
        <StatBox label="Assigned" value={hierarchy?.leadStats?.totalAssigned} />
        <StatBox label="Follow-up" value={hierarchy?.leadStats?.followUp} />
        <StatBox label="Closed" value={hierarchy?.leadStats?.closed} />
        <StatBox label="Lost" value={hierarchy?.leadStats?.lost} />
      </View>
      <View style={styles.wrap}>
        {(hierarchy?.summaryByRole || []).map(r => (
          <Text key={r.role} style={styles.chip}>{`${r.role}: ${r.count}`}</Text>
        ))}
      </View>
      <View style={{marginTop: 8}}>
        {(hierarchy?.hierarchy || []).map(node => (
          <TreeNode key={node._id} node={node} depth={0} />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.White,
    marginHorizontal: 10,
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: {width: 0, height: 1},
  },
  title: {fontSize: 16, fontWeight: '800', color: COLORS.Black},
  sub: {fontSize: 12, color: '#6b7280', marginTop: 2, marginBottom: 8},
  dropdown: {
    height: 46,
    backgroundColor: '#F2F2F2',
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  placeholder: {fontSize: 14, color: COLORS.Black, opacity: 0.5},
  selectedText: {fontSize: 14, color: COLORS.Black, fontWeight: '600'},
  searchInput: {height: 40, fontSize: 14, color: COLORS.Black},
  clear: {color: COLORS.Blue, fontSize: 12, marginTop: 6},
  wrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8},
  metricBox: {
    width: '48%',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 10,
  },
  metricValue: {fontSize: 17, fontWeight: '800', color: COLORS.Black},
  metricLabel: {fontSize: 12, fontWeight: '600', color: COLORS.Black},
  statBox: {
    width: '23%',
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  statValue: {fontSize: 16, fontWeight: '800', color: COLORS.Black},
  statLabel: {fontSize: 10, color: '#6b7280'},
  chip: {
    fontSize: 11,
    color: '#1d4ed8',
    backgroundColor: '#dbeafe',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
  },
  treeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 0.5,
    borderBottomColor: '#e5e7eb',
  },
  treeName: {fontSize: 13, fontWeight: '700', color: COLORS.Black},
  treeRole: {fontSize: 11, fontWeight: '400', color: '#6b7280'},
  treeStats: {fontSize: 11, color: '#6b7280', marginTop: 1},
  treeCount: {
    fontSize: 11,
    color: '#fff',
    backgroundColor: COLORS.Blue,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
});

export default EmployeeDashboardSection;
