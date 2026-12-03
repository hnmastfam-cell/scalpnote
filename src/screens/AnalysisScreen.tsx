import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BarRow, Card, H, pct, Seg, Stat, Sub } from '../components/ui';
import { byHold, byHour, byRelease, bySide, bySymbol, byWeekday, Group, insights, summarize } from '../lib/stats';
import { useStore } from '../lib/store';
import { C, fmtNum, fmtYen } from '../lib/theme';

type Axis = 'hold' | 'hour' | 'release' | 'weekday' | 'symbol' | 'side';
type Period = 'all' | '30' | '7';

export default function AnalysisScreen() {
  const { trades, releaseTimes } = useStore();
  const [axis, setAxis] = useState<Axis>('hold');
  const [period, setPeriod] = useState<Period>('all');

  const t = useMemo(() => {
    if (period === 'all' || !trades.length) return trades;
    const last = trades[trades.length - 1].close;
    return trades.filter((x) => x.close >= last - Number(period) * 86400000);
  }, [trades, period]);

  const s = summarize(t);
  const groups: Group[] = useMemo(() => {
    switch (axis) {
      case 'hold': return byHold(t);
      case 'hour': return byHour(t);
      case 'release': return byRelease(t, releaseTimes);
      case 'weekday': return byWeekday(t);
      case 'symbol': return bySymbol(t);
      case 'side': return bySide(t);
    }
  }, [axis, t, releaseTimes]);
  const max = Math.max(1, ...groups.map((g) => Math.abs(g.profit)));
  const notes = useMemo(() => insights(t, releaseTimes), [t, releaseTimes]);

  if (!trades.length)
    return (
      <View style={st.wrap}>
        <Card>
          <H>まだ取引がありません</H>
          <Sub>「記録」タブでMT4/MT5のレポートを読み込むか、サンプル取引でお試しください。</Sub>
        </Card>
      </View>
    );

  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Seg
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'all', label: '全期間' },
          { value: '30', label: '直近30日' },
          { value: '7', label: '直近7日' },
        ]}
      />
      <Card>
        <View style={st.stats}>
          <Stat label="損益" value={fmtYen(s.profit)} color={s.profit >= 0 ? C.up : C.down} />
          <Stat label="勝率" value={pct(s.winRate)} />
          <Stat label="取引数" value={`${s.n}回`} />
          <Stat label="合計pips" value={fmtNum(s.pips, 1)} color={s.pips >= 0 ? C.up : C.down} />
          <Stat label="PF" value={Number.isFinite(s.pf) ? fmtNum(s.pf, 2) : '-'} />
          <Stat label="平均保有" value={s.avgHoldSec < 60 ? `${Math.round(s.avgHoldSec)}秒` : `${fmtNum(s.avgHoldSec / 60, 1)}分`} />
          <Stat label="平均勝ち" value={fmtYen(s.avgWin)} color={C.up} />
          <Stat label="平均負け" value={fmtYen(s.avgLoss)} color={C.down} />
          <Stat label="最大連敗" value={`${s.maxLosingStreak}回`} />
        </View>
      </Card>

      <Card>
        <H>あなたの傾向（過去の成績から）</H>
        {notes.map((n, i) => (
          <Text key={i} style={st.note}>・{n}</Text>
        ))}
      </Card>

      <Card>
        <H>条件ごとの損益</H>
        <View style={st.axisWrap}>
          {(
            [
              ['hold', '保有時間'],
              ['hour', '時間帯'],
              ['release', '指標の前後'],
              ['weekday', '曜日'],
              ['symbol', '通貨ペア'],
              ['side', '買い/売り'],
            ] as [Axis, string][]
          ).map(([k, l]) => (
            <Text key={k} onPress={() => setAxis(k)} style={[st.chip, axis === k && st.chipOn]}>
              {l}
            </Text>
          ))}
        </View>
        {groups.map((g) => (
          <BarRow key={g.key} label={g.label} sub={`${g.n}回・勝率${pct(g.winRate)}`} value={g.profit} max={max} right={fmtYen(g.profit)} />
        ))}
        {axis === 'release' && <Sub style={{ marginTop: 6 }}>重要度★2以上の指標の発表前後15分に建てた取引を集計しています。</Sub>}
      </Card>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 40 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { color: C.text, fontSize: 13, lineHeight: 20, marginBottom: 4 },
  axisWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip: { color: C.sub, backgroundColor: C.card2, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, fontSize: 12, overflow: 'hidden' },
  chipOn: { color: '#fff', backgroundColor: C.accent },
});
