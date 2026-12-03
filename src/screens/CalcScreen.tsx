import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Field, H, Seg, Stat, Sub } from '../components/ui';
import { useStore } from '../lib/store';
import { C, fmtNum } from '../lib/theme';

const n = (s: string) => {
  const v = parseFloat(s.replace(/,/g, ''));
  return Number.isFinite(v) ? v : 0;
};

export default function CalcScreen() {
  const { settings, setSettings } = useStore();
  const [balance, setBalance] = useState('1000000');
  const [riskPct, setRiskPct] = useState('1');
  const [stopPips, setStopPips] = useState('5');
  const [pair, setPair] = useState<'cross' | 'straight'>('cross');
  const [usdjpy, setUsdjpy] = useState('150');
  const [limit, setLimit] = useState(settings.dailyLossLimit ? String(settings.dailyLossLimit) : '');

  const unit = settings.lotUnit;
  // 1ロットあたり1pipsの円価値
  const pipValue = pair === 'cross' ? unit * 0.01 : unit * 0.0001 * n(usdjpy);
  const riskYen = (n(balance) * n(riskPct)) / 100;
  const lots = n(stopPips) > 0 && pipValue > 0 ? riskYen / (n(stopPips) * pipValue) : 0;
  const lotsFloor = Math.floor(lots * 100) / 100;

  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Card>
        <H>ロット計算</H>
        <Seg
          value={pair}
          onChange={setPair}
          options={[
            { value: 'cross', label: 'クロス円（ドル円など）' },
            { value: 'straight', label: 'ドルストレート' },
          ]}
        />
        <Field label="口座残高" value={balance} onChange={setBalance} suffix="円" />
        <Field label="1回で失ってよい割合" value={riskPct} onChange={setRiskPct} suffix="%" />
        <Field label="損切り幅" value={stopPips} onChange={setStopPips} suffix="pips" />
        {pair === 'straight' && <Field label="ドル円レート" value={usdjpy} onChange={setUsdjpy} suffix="円" />}
        <View style={st.stats}>
          <Stat label="最大ロット" value={fmtNum(lotsFloor, 2)} color={C.accent} />
          <Stat label="最大損失額" value={`${Math.round(riskYen).toLocaleString()}円`} />
          <Stat label="1ロット1pips" value={`${Math.round(pipValue).toLocaleString()}円`} />
        </View>
        <Sub style={{ marginTop: 8 }}>
          {`損切り${n(stopPips)}pipsで${Math.round(riskYen).toLocaleString()}円以内に収めるには、${fmtNum(lotsFloor, 2)}ロット（${Math.round(lotsFloor * unit).toLocaleString()}通貨）までです。`}
        </Sub>
      </Card>

      <Card>
        <H>1ロットの通貨数</H>
        <Seg
          value={String(unit)}
          onChange={(v) => setSettings({ lotUnit: Number(v) })}
          options={[
            { value: '100000', label: '10万通貨' },
            { value: '10000', label: '1万通貨' },
            { value: '1000', label: '1千通貨' },
          ]}
        />
        <Sub>MT4/MT5は多くが10万通貨、国内業者の独自アプリは1万通貨が多いです。</Sub>
      </Card>

      <Card>
        <H>1日の損失上限</H>
        <Field
          label="この金額負けたら、その日はやめる"
          value={limit}
          onChange={(v) => {
            setLimit(v);
            setSettings({ dailyLossLimit: n(v) });
          }}
          suffix="円"
        />
        <Sub>「メンタル」タブの休憩ストッパーと「記録」タブで、今日の損益と上限までの残りを表示します。空欄で無効。</Sub>
      </Card>
      <Text style={st.foot}>計算は目安です。実際の証拠金・手数料は各FX業者の条件をご確認ください。</Text>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 40 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  foot: { color: C.sub, fontSize: 11, textAlign: 'center', marginTop: 8 },
});
