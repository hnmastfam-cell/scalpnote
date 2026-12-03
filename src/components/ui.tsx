import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import { C, fmtNum } from '../lib/theme';

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function H({ children }: { children: React.ReactNode }) {
  return <Text style={s.h}>{children}</Text>;
}

export function Sub({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[s.sub, style]}>{children}</Text>;
}

export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

export function Btn({
  title,
  onPress,
  kind = 'primary',
  small,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost' | 'pro';
  small?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        kind === 'ghost' && s.btnGhost,
        kind === 'pro' && s.btnPro,
        small && s.btnSmall,
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={[s.btnText, kind === 'ghost' && { color: C.accent }, kind === 'pro' && { color: '#1B1030' }]}>{title}</Text>
    </Pressable>
  );
}

export function Seg<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.seg}>
      {options.map((o) => (
        <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.segItem, value === o.value && s.segOn]}>
          <Text style={[s.segText, value === o.value && { color: C.text }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** 横棒グラフ（プラスは緑、マイナスは赤） */
export function BarRow({ label, value, max, right, sub }: { label: string; value: number; max: number; right: string; sub?: string }) {
  const w = max > 0 ? Math.min(1, Math.abs(value) / max) : 0;
  return (
    <View style={s.barRow}>
      <View style={{ width: 108 }}>
        <Text style={s.barLabel}>{label}</Text>
        {sub ? <Text style={s.barSub}>{sub}</Text> : null}
      </View>
      <View style={s.barTrack}>
        <View style={[s.barFill, { width: `${w * 100}%`, backgroundColor: value >= 0 ? C.up : C.down }]} />
      </View>
      <Text style={[s.barRight, { color: value >= 0 ? C.up : C.down }]}>{right}</Text>
    </View>
  );
}

export function Field({
  label,
  value,
  onChange,
  suffix,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
}) {
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <View style={s.fieldRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          style={s.input}
          placeholderTextColor={C.sub}
        />
        {suffix ? <Text style={s.suffix}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

export function Banner({ text, color = C.warn }: { text: string; color?: string }) {
  return (
    <View style={[s.banner, { borderColor: color }]}>
      <Text style={[s.bannerText, { color }]}>{text}</Text>
    </View>
  );
}

export function ProBadge() {
  return (
    <View style={s.pro}>
      <Text style={s.proText}>PRO</Text>
    </View>
  );
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const pipsStr = (x: number) => `${fmtNum(x, 1)}pips`;

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginBottom: 12 },
  h: { color: C.text, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  sub: { color: C.sub, fontSize: 12, lineHeight: 18 },
  stat: { flexBasis: '31%', flexGrow: 1, backgroundColor: C.card2, borderRadius: 10, padding: 10 },
  statLabel: { color: C.sub, fontSize: 11 },
  statValue: { color: C.text, fontSize: 17, fontWeight: '700', marginTop: 2 },
  btn: { backgroundColor: C.accent, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.accent },
  btnPro: { backgroundColor: C.pro },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  seg: { flexDirection: 'row', backgroundColor: C.card2, borderRadius: 10, padding: 3, marginBottom: 10 },
  segItem: { flex: 1, paddingVertical: 7, alignItems: 'center', borderRadius: 8 },
  segOn: { backgroundColor: C.line },
  segText: { color: C.sub, fontSize: 12, fontWeight: '600' },
  barRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 4 },
  barLabel: { color: C.text, fontSize: 12 },
  barSub: { color: C.sub, fontSize: 10 },
  barTrack: { flex: 1, height: 10, backgroundColor: C.card2, borderRadius: 5, overflow: 'hidden', marginHorizontal: 8 },
  barFill: { height: 10, borderRadius: 5 },
  barRight: { width: 84, textAlign: 'right', fontSize: 12, fontWeight: '600' },
  field: { marginBottom: 10 },
  fieldLabel: { color: C.sub, fontSize: 12, marginBottom: 4 },
  fieldRow: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, backgroundColor: C.card2, color: C.text, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  suffix: { color: C.sub, marginLeft: 8, width: 44 },
  banner: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  bannerText: { fontSize: 12, lineHeight: 18 },
  pro: { backgroundColor: C.pro, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, marginLeft: 6 },
  proText: { color: '#1B1030', fontSize: 10, fontWeight: '800' },
});
