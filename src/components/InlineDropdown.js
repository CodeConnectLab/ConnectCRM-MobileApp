/* eslint-disable react-native/no-inline-styles */
import React, {useState} from 'react';
import {
  View,
  Text,
  Pressable,
  Image,
  TextInput,
  ScrollView,
  StyleSheet,
} from 'react-native';
import {COLORS} from '../styles/themes';
import {ImagerHanlde} from '../utils/ImageProvider';

// Dropdown whose list renders inline (no native Modal). Use this inside modals/bottom
// sheets: react-native-element-dropdown opens its list in a nested Modal, which freezes
// all touches on iOS when it is shown from inside another Modal.
const InlineDropdown = ({
  data,
  value,
  placeholder,
  onSelect,
  labelField = 'name',
  valueField = '_id',
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const list = data || [];
  const selected = list.find(i => i?.[valueField] === value);
  const q = search.trim().toLowerCase();
  const items = list.filter(
    i => !q || String(i?.[labelField] || '').toLowerCase().includes(q),
  );

  return (
    <View style={{flex: 1, minWidth: 0}}>
      <Pressable
        style={[styles.box, open && {borderColor: 'gray'}]}
        onPress={() => {
          setSearch('');
          setOpen(o => !o);
        }}>
        <Text
          numberOfLines={1}
          style={[selected ? styles.selected : styles.placeholder, {flex: 1}]}>
          {selected ? selected?.[labelField] : placeholder}
        </Text>
        <Image
          source={ImagerHanlde.caret_down}
          resizeMode="contain"
          style={styles.icon}
        />
      </Pressable>
      {open && (
        <View style={styles.list}>
          <TextInput
            placeholder="Search..."
            placeholderTextColor={COLORS.DarkGray}
            value={search}
            onChangeText={setSearch}
            style={styles.search}
          />
          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            style={{maxHeight: 220}}>
            {items.map((item, idx) => (
              <Pressable
                key={String(item?.[valueField] ?? idx)}
                style={{padding: 10}}
                onPress={() => {
                  onSelect(item);
                  setOpen(false);
                  setSearch('');
                }}>
                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: '600',
                    lineHeight: 19.5,
                    color:
                      value === item?.[valueField] ? COLORS.Blue : COLORS.Black,
                  }}>
                  {item?.[labelField] || ''}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    height: 50,
    width: '100%',
    backgroundColor: '#F2F2F2',
    borderColor: 'gray',
    borderWidth: 0,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  placeholder: {
    fontSize: 16,
    lineHeight: 19.5,
    fontWeight: '600',
    marginLeft: 20,
    color: COLORS.Black,
    opacity: 0.5,
  },
  selected: {
    fontSize: 16,
    lineHeight: 19.5,
    fontWeight: '600',
    marginLeft: 20,
    color: COLORS.Black,
  },
  icon: {width: 12, height: 16, marginRight: 20, opacity: 0.7},
  list: {
    marginTop: 6,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DDD',
    overflow: 'hidden',
  },
  search: {
    height: 40,
    fontSize: 16,
    color: '#000',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
  },
});

export default InlineDropdown;
