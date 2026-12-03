import * as DocumentPicker from 'expo-document-picker';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Banner, Btn, Card, H, Seg, Sub } from '../components/ui';
import { todayProfit } from '../lib/stats';
import { useStore } from '../lib/store';
import { C, fmtDateTime, fmtSigned, fmtYen, nowJst } from '../lib/theme';
import { readPicked } from '../lib/readFile';
import { decodeReport, mergeTrades, parseReport, sampleTrades } from '../lib/trades';

export default function JournalScreen() {
  const { trades, setTrades, settings, setSettings, releaseTimes } = useStore();
  const [msg, setMsg] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  const pick = async () => {
    setMsg(null);
    const res = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: false });
    if (res.canceled || !res.assets?.length) return;
    try {
      const buf = await readPicked(res.assets[0]);
      const { trades: got, format } = parseReport(decodeReport(buf), settings.offsetHours);
      if (!got.length) {
        setMsg('取引が見つかりませんでした。MT4/MT5の「詳細レポート」か「口座履歴のレポート」をお試しください。');
        return;
      }
      const merged = mergeTrades(trades.filter((t) => !t.id.startsWith('s')), got);
      setTrades(merged);
      setMsg(`${format}から${got.length}件を読み込みました（合計${merged.length}件）。`);
    } catch (e) {
      setMsg(`読み込みに失敗しました：${String(e)}`);
    }
  };

  const loadSample = () => {
    setTrades(sampleTrades(nowJst(), releaseTimes));
    setMsg('お試し用のサンプル取引を入れました。「分析」タブを見てみてください。');
  };

  const today = todayProfit(trades, nowJst());
  const limit = settings.dailyLossLimit;
  const recent = [...trades].reverse().slice(0, 60);
  const isSample = trades.length > 0 && trades.every((t) => t.id.startsWith('s'));

  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Card>
        <H>取引履歴の読み込み</H>
        <Sub>MT4/MT5から保存したレポート（.htm / .html）か、CSVを選んでください。EA（自動売買ツール）を動かす必要はありません。</Sub>
        <View style={{ height: 10 }} />
        <Btn title="レポートファイルを選ぶ" onPress={pick} />
        <View style={{ height: 8 }} />
        <Btn title="サンプル取引でお試し" kind="ghost" onPress={loadSample} />
        <View style={{ height: 8 }} />
        <Btn title={showHelp ? 'やり方を閉じる' : 'レポートの保存方法'} kind="ghost" small onPress={() => setShowHelp(!showHelp)} />
        {showHelp && (
          <View style={{ marginTop: 10 }}>
            <Sub>
              【MT4（PC）】ターミナル下の「口座履歴」タブで右クリック →「期間のカスタム設定」で期間を選ぶ →「詳細レポートの保存」。{'\n'}
              【MT5（PC）】「履歴」タブで右クリック →「レポート」→「HTML」。{'\n'}
              保存したファイルをスマホに送り（メール・クラウドなど）、ここで選びます。
            </Sub>
          </View>
        )}
        {msg && <Text style={st.msg}>{msg}</Text>}
      </Card>

      <Card>
        <H>MTの時刻 → 日本時間</H>
        <Sub>多くのFX業者のMTは、冬は日本時間より7時間、夏は6時間遅れています。</Sub>
        <Seg
          value={String(settings.offsetHours)}
          onChange={(v) => setSettings({ offsetHours: Number(v) })}
          options={['0', '6', '7', '8', '9'].map((v) => ({ value: v, label: `+${v}時間` }))}
        />
        <Sub>※ 変更は、次に読み込むファイルから反映されます。</Sub>
      </Card>

      {limit > 0 && (
        <Banner
          color={today <= -limit ? C.down : C.sub}
          text={
            today <= -limit
              ? `今日の損益 ${fmtYen(today)}。1日の損失上限（${limit.toLocaleString()}円）に達しました。今日はここまでにしましょう。`
              : `今日の損益 ${fmtYen(today)}／損失上限まであと${Math.max(0, limit + today).toLocaleString()}円`
          }
        />
      )}

      <H>取引一覧（新しい順・{trades.length}件）</H>
      {isSample && <Banner text="いま表示しているのはサンプル取引です。" />}
      {trades.length === 0 && <Sub>まだ取引がありません。</Sub>}
      {recent.map((t) => {
        const sec = Math.round((t.close - t.open) / 1000);
        return (
          <View key={t.id} style={st.trade}>
            <View style={{ flex: 1 }}>
              <Text style={st.tTop}>
                <Text style={{ color: t.side === 'buy' ? C.up : C.down }}>{t.side === 'buy' ? '買い' : '売り'}</Text> {t.symbol} {t.lots}ロット
              </Text>
              <Text style={st.tSub}>
                {fmtDateTime(t.open)}　保有{sec < 60 ? `${sec}秒` : `${Math.floor(sec / 60)}分${sec % 60}秒`}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[st.tProfit, { color: t.profit >= 0 ? C.up : C.down }]}>{fmtYen(t.profit)}</Text>
              <Text style={st.tSub}>{fmtSigned(t.pips)}pips</Text>
            </View>
          </View>
        );
      })}
      {trades.length > 0 && (
        <View style={{ marginTop: 16 }}>
          <Btn title="取引をすべて消す" kind="ghost" small onPress={() => { setTrades([]); setMsg(null); }} />
        </View>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 40 },
  msg: { color: C.warn, marginTop: 10, fontSize: 13 },
  trade: { flexDirection: 'row', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  tTop: { color: C.text, fontSize: 14, fontWeight: '600' },
  tSub: { color: C.sub, fontSize: 11, marginTop: 2 },
  tProfit: { fontSize: 14, fontWeight: '700' },
});
