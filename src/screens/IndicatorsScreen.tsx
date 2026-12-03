import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { BarRow, Banner, Btn, Card, H, pct, pipsStr, Seg, Stat, Sub } from '../components/ui';
import { Indicator, statsOf } from '../lib/indicators';
import { useStore } from '../lib/store';
import { C, fmtDate, fmtDateTime, fmtSigned, fmtTime, nowJst } from '../lib/theme';

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
const flag = (c: string) => (c === 'US' ? '🇺🇸' : '🇯🇵');

function untilText(t: number) {
  const m = Math.round((t - nowJst()) / 60000);
  if (m < 60) return `あと${m}分`;
  if (m < 60 * 24) return `あと${Math.floor(m / 60)}時間`;
  return `あと${Math.floor(m / 1440)}日`;
}

export default function IndicatorsScreen() {
  const { indicators, dataInfo } = useStore();
  const [sel, setSel] = useState<Indicator | null>(null);
  if (sel) return <Detail ind={sel} onBack={() => setSel(null)} />;

  const upcoming = indicators
    .flatMap((i) => i.next.map((t) => ({ t, ind: i })))
    .sort((a, b) => a.t - b.t)
    .slice(0, 12);

  return (
    <ScrollView contentContainerStyle={st.wrap}>
      {dataInfo.sample ? (
        <Banner text="試作版：日程・結果・pipsはすべて仮のサンプル数字です。実際のデータではありません。" />
      ) : (
        <Sub style={{ marginBottom: 8 }}>データ更新：{dataInfo.updated?.slice(0, 10) ?? '-'}</Sub>
      )}
      <H>これからの重要指標（ドル円）</H>
      {upcoming.map(({ t, ind }) => {
        const s = statsOf(ind);
        return (
          <Pressable key={`${ind.id}${t}`} onPress={() => setSel(ind)}>
            <Card style={st.row}>
              <View style={{ width: 62 }}>
                <Text style={st.date}>{fmtDate(t)}</Text>
                <Text style={st.time}>{fmtTime(t)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={st.name} numberOfLines={2}>
                  {flag(ind.country)} {ind.name}
                </Text>
                <Text style={st.meta}>
                  <Text style={{ color: C.warn }}>{stars(ind.importance)}</Text>　{untilText(t)}
                </Text>
              </View>
              <View style={st.avgBox}>
                <Text style={st.avgLabel}>1分後の平均</Text>
                <Text style={st.avg}>{Math.round(s.avgAbs1)}</Text>
                <Text style={st.avgLabel}>pips</Text>
              </View>
            </Card>
          </Pressable>
        );
      })}
      {upcoming.length === 0 && <Sub>今週の重要指標の予定はありません。</Sub>}
      <View style={{ height: 8 }} />
      <H>指標ごとの過去の値動き</H>
      {indicators.map((ind) => {
        const s = statsOf(ind);
        return (
          <Pressable key={ind.id} onPress={() => setSel(ind)}>
            <Card style={st.row}>
              <View style={{ flex: 1 }}>
                <Text style={st.name} numberOfLines={2}>
                  {flag(ind.country)} {ind.name}
                </Text>
                <Text style={st.meta}>
                  <Text style={{ color: C.warn }}>{stars(ind.importance)}</Text>　過去{s.n}回・最大{Math.round(s.max1)}pips
                </Text>
              </View>
              <View style={st.avgBox}>
                <Text style={st.avgLabel}>1分後の平均</Text>
                <Text style={st.avg}>{Math.round(s.avgAbs1)}</Text>
                <Text style={st.avgLabel}>pips</Text>
              </View>
            </Card>
          </Pressable>
        );
      })}
      <Sub>タップすると、過去の発表で何pips動いたかの統計が見られます。表示は過去の事実のみで、今後の値動きを予想・推奨するものではありません。</Sub>
    </ScrollView>
  );
}

function Detail({ ind, onBack }: { ind: Indicator; onBack: () => void }) {
  const { settings, setSettings, dataInfo } = useStore();
  const [span, setSpan] = useState<'move1' | 'move5' | 'move15'>('move1');
  const s = useMemo(() => statsOf(ind), [ind]);
  const hist = [...ind.history].reverse();
  const max = Math.max(1, ...hist.map((h) => Math.abs(h[span])));
  const on = settings.notify.includes(ind.id);
  const toggle = (v: boolean) =>
    setSettings({ notify: v ? [...settings.notify, ind.id] : settings.notify.filter((x) => x !== ind.id) });

  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Btn title="← 一覧に戻る" kind="ghost" small onPress={onBack} />
      <View style={{ height: 12 }} />
      {dataInfo.sample && <Banner text="試作版：下の数字はすべて仮のサンプルです。" />}
      <H>
        {flag(ind.country)} {ind.name}
      </H>
      <Sub>
        重要度 {stars(ind.importance)}　次回 {ind.next[0] ? fmtDateTime(ind.next[0]) : '今週の予定なし'}
      </Sub>

      <Card style={{ marginTop: 12 }}>
        <Text style={st.cardTitle}>過去{s.n}回の発表後のドル円</Text>
        <View style={st.stats}>
          <Stat label="1分後の平均幅" value={pipsStr(s.avgAbs1)} />
          <Stat label="5分後の平均幅" value={pipsStr(s.avgAbs5)} />
          <Stat label="15分後の平均幅" value={pipsStr(s.avgAbs15)} />
          <Stat label="1分後の最大" value={pipsStr(s.max1)} />
          <Stat label="20pips超え" value={pct(s.over20)} />
          <Stat label="上昇した回" value={pct(s.upRate)} />
        </View>
        {s.followRate !== null && (
          <Sub style={{ marginTop: 8 }}>
            結果が予想からずれたとき、そのずれの方向（米ドル高要因なら上）に1分で動いた割合：{pct(s.followRate)}
          </Sub>
        )}
        <Sub style={{ marginTop: 8 }}>
          {ind.approxTime
            ? '※発表時刻が決まっていないため、発表日の11:30〜14:00で一番大きく動いた1分を発表時刻とみなしています。'
            : '※発表直前の値から、1分後・5分後・15分後の終値までの変動です（Bid）。'}
        </Sub>
      </Card>

      <Card>
        <View style={st.notifyRow}>
          <View style={{ flex: 1 }}>
            <Text style={st.cardTitle}>発表30分前に通知</Text>
            <Sub>{Platform.OS === 'web' ? 'ブラウザ版では通知は届きません（アプリ版で対応）' : '過去の平均値動きと一緒にお知らせします'}</Sub>
          </View>
          <Switch value={on} onValueChange={toggle} />
        </View>
      </Card>

      <Card>
        <Text style={st.cardTitle}>発表ごとの値動き</Text>
        <Seg
          value={span}
          onChange={setSpan}
          options={[
            { value: 'move1', label: '1分後' },
            { value: 'move5', label: '5分後' },
            { value: 'move15', label: '15分後' },
          ]}
        />
        {hist.map((h) => (
          <BarRow
            key={h.time}
            label={fmtDate(h.time)}
            sub={h.forecast !== undefined ? `予想${h.forecast}${ind.unit} → ${h.actual}${ind.unit}` : fmtTime(h.time)}
            value={h[span]}
            max={max}
            right={`${fmtSigned(h[span])}pips`}
          />
        ))}
      </Card>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 40 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  date: { color: C.sub, fontSize: 12 },
  time: { color: C.text, fontSize: 18, fontWeight: '700' },
  name: { color: C.text, fontSize: 14, fontWeight: '600' },
  meta: { color: C.sub, fontSize: 12, marginTop: 4 },
  avgBox: { alignItems: 'center', width: 64 },
  avgLabel: { color: C.sub, fontSize: 9 },
  avg: { color: C.accent, fontSize: 22, fontWeight: '800' },
  cardTitle: { color: C.text, fontSize: 14, fontWeight: '700', marginBottom: 8 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  notifyRow: { flexDirection: 'row', alignItems: 'center' },
});
