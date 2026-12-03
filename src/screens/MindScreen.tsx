import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Banner, BarRow, Btn, Card, Field, H, pct, Seg, Stat, Sub } from '../components/ui';
import { dayKey, moodScore, moodVsResult, sampleMind, useMind, weeklyCompliance } from '../lib/mind';
import { useStore } from '../lib/store';
import { C, fmtYen, nowJst } from '../lib/theme';

type Tab = 'today' | 'check' | 'rules' | 'stats';

export default function MindScreen() {
  const [tab, setTab] = useState<Tab>('today');
  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Seg
        value={tab}
        onChange={setTab}
        options={[
          { value: 'today', label: '今日' },
          { value: 'check', label: '入る前' },
          { value: 'rules', label: 'ルール' },
          { value: 'stats', label: '振り返り' },
        ]}
      />
      {tab === 'today' && <Today />}
      {tab === 'check' && <EntryCheck />}
      {tab === 'rules' && <Rules />}
      {tab === 'stats' && <Stats />}
    </ScrollView>
  );
}

// ---------------- 今日：朝のメンタル点数・休憩ストッパー ----------------
function Scale({ label, value, onChange, low, high }: { label: string; value: number; onChange: (v: number) => void; low: string; high: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={st.scaleLabel}>{label}</Text>
      <View style={st.scaleRow}>
        {[1, 2, 3, 4, 5].map((v) => (
          <Pressable key={v} onPress={() => onChange(v)} style={[st.dot, value === v && st.dotOn]}>
            <Text style={[st.dotText, value === v && { color: '#fff' }]}>{v}</Text>
          </Pressable>
        ))}
      </View>
      <View style={st.scaleEnds}>
        <Text style={st.endText}>{low}</Text>
        <Text style={st.endText}>{high}</Text>
      </View>
    </View>
  );
}

function useNow(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return Date.now();
}

function Today() {
  const { mind, update } = useMind();
  const { settings } = useStore();
  const today = dayKey(nowJst());
  const saved = mind.moods.find((m) => m.date === today);
  const [m, setM] = useState(saved ?? { date: today, sleep: 3, body: 3, calm: 3 });
  const [amount, setAmount] = useState('');
  const now = useNow();

  const saveMood = () => update((p) => ({ moods: [...p.moods.filter((x) => x.date !== today), m] }));
  const score = moodScore(m);

  // 今日のクイック記録
  const todays = mind.quick.filter((q) => dayKey(q.time + 9 * 3600000) === today);
  let streak = 0;
  for (let i = todays.length - 1; i >= 0 && !todays[i].win; i--) streak++;
  const pl = todays.reduce((a, q) => a + (q.win ? q.amount : -q.amount), 0);
  const onBreak = mind.breakUntil > now;
  const overLimit = settings.dailyLossLimit > 0 && -pl >= settings.dailyLossLimit;

  const log = (win: boolean) => {
    const amt = Math.abs(parseFloat(amount) || 0);
    update((p) => {
      const quick = [...p.quick, { time: Date.now(), win, amount: amt }];
      const t = quick.filter((q) => dayKey(q.time + 9 * 3600000) === today);
      let s = 0;
      for (let i = t.length - 1; i >= 0 && !t[i].win; i--) s++;
      return { quick, breakUntil: !win && s >= p.maxStreak ? Date.now() + p.breakMin * 60000 : p.breakUntil };
    });
    setAmount('');
  };

  const left = Math.max(0, Math.ceil((mind.breakUntil - now) / 1000));

  return (
    <>
      {(onBreak || overLimit) && (
        <Card style={{ backgroundColor: '#3A1820', borderWidth: 1, borderColor: C.down }}>
          <Text style={st.stopTitle}>✋ ストップ</Text>
          {onBreak && (
            <Text style={st.stopText}>
              {mind.maxStreak}連敗しました。{Math.floor(left / 60)}分{String(left % 60).padStart(2, '0')}秒、チャートから離れましょう。
            </Text>
          )}
          {overLimit && <Text style={st.stopText}>今日の損失が上限（{settings.dailyLossLimit.toLocaleString()}円）に達しました。今日はここまでにしましょう。</Text>}
          {onBreak && (
            <View style={{ marginTop: 10 }}>
              <Btn title="休憩を終える" kind="ghost" small onPress={() => update({ breakUntil: 0 })} />
            </View>
          )}
        </Card>
      )}

      <Card>
        <H>朝のメンタルチェック</H>
        <Scale label="睡眠" value={m.sleep} onChange={(v) => setM({ ...m, sleep: v })} low="寝不足" high="よく眠れた" />
        <Scale label="体調" value={m.body} onChange={(v) => setM({ ...m, body: v })} low="だるい" high="元気" />
        <Scale label="気持ちの落ち着き" value={m.calm} onChange={(v) => setM({ ...m, calm: v })} low="イライラ・焦り" high="落ち着いている" />
        <View style={st.scoreRow}>
          <Text style={st.score}>{score}</Text>
          <Text style={st.scoreMax}>/15点</Text>
        </View>
        {score <= 8 && <Banner text="今日は点数が低めです。ロットを小さくするか、取引回数を減らす日にしてもいいかもしれません。" />}
        <Btn title={saved ? '更新する' : '記録する'} onPress={saveMood} />
      </Card>

      <Card>
        <H>休憩ストッパー（その場で記録）</H>
        <Sub>決済するたびに「勝ち」「負け」を押すと、{mind.maxStreak}連敗で{mind.breakMin}分の休憩を促します。金額は空欄でもOKです。</Sub>
        <View style={st.stats}>
          <Stat label="今日の回数" value={`${todays.length}回`} />
          <Stat label="いまの連敗" value={`${streak}回`} color={streak ? C.down : C.text} />
          <Stat label="今日の損益" value={fmtYen(pl)} color={pl >= 0 ? C.up : C.down} />
        </View>
        <Field label="金額（任意）" value={amount} onChange={setAmount} suffix="円" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Pressable style={[st.big, { backgroundColor: C.up }]} onPress={() => log(true)}>
              <Text style={st.bigText}>勝ち</Text>
            </Pressable>
          </View>
          <View style={{ flex: 1 }}>
            <Pressable style={[st.big, { backgroundColor: C.down }]} onPress={() => log(false)}>
              <Text style={st.bigText}>負け</Text>
            </Pressable>
          </View>
        </View>
        <Text style={st.setLabel}>何連敗で止める？</Text>
        <Seg value={String(mind.maxStreak)} onChange={(v) => update({ maxStreak: Number(v) })} options={['2', '3', '4', '5'].map((v) => ({ value: v, label: `${v}連敗` }))} />
        <Text style={st.setLabel}>休憩時間</Text>
        <Seg value={String(mind.breakMin)} onChange={(v) => update({ breakMin: Number(v) })} options={['5', '15', '30', '60'].map((v) => ({ value: v, label: `${v}分` }))} />
        <Sub>1日の損失上限は「計算」タブで設定できます。</Sub>
      </Card>
    </>
  );
}

// ---------------- エントリー前チェック ----------------
function EntryCheck() {
  const { mind, update } = useMind();
  const [answers, setAnswers] = useState<(boolean | null)[]>(mind.rules.map(() => null));
  const done = answers.every((a) => a !== null);
  const ok = answers.every((a) => a === true);
  const [saved, setSaved] = useState(false);

  const reset = () => {
    setAnswers(mind.rules.map(() => null));
    setSaved(false);
  };
  const finish = () => {
    update((p) => ({ checks: [...p.checks, { time: Date.now(), ok }] }));
    setSaved(true);
  };

  const week = mind.checks.filter((c) => c.time > Date.now() - 7 * 86400000);
  return (
    <>
      <Card>
        <H>エントリー前チェック</H>
        <Sub>入る前に、自分のルールを守れているか確認します。（ルールは「ルール」タブで変えられます）</Sub>
        {mind.rules.map((r, i) => (
          <View key={i} style={st.qRow}>
            <Text style={st.qText}>{r}</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {[true, false].map((v) => (
                <Pressable
                  key={String(v)}
                  onPress={() => setAnswers(answers.map((a, j) => (j === i ? v : a)))}
                  style={[st.yn, answers[i] === v && { backgroundColor: v ? C.up : C.down, borderColor: 'transparent' }]}
                >
                  <Text style={[st.ynText, answers[i] === v && { color: '#fff' }]}>{v ? 'はい' : 'いいえ'}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        {done && !saved && (
          <View style={{ marginTop: 12 }}>
            {ok ? (
              <Banner color={C.up} text="すべてのルールを満たしています。" />
            ) : (
              <Banner color={C.warn} text="満たしていないルールがあります。今回は見送るのも選択肢です。" />
            )}
            <Btn title="チェックを記録" onPress={finish} />
          </View>
        )}
        {saved && (
          <View style={{ marginTop: 12 }}>
            <Banner color={C.sub} text="記録しました。" />
            <Btn title="もう一度チェック" kind="ghost" onPress={reset} />
          </View>
        )}
      </Card>
      <Card>
        <H>直近7日のチェック</H>
        <View style={st.stats}>
          <Stat label="チェック回数" value={`${week.length}回`} />
          <Stat label="全部「はい」" value={week.length ? pct(week.filter((c) => c.ok).length / week.length) : '-'} />
        </View>
      </Card>
    </>
  );
}

// ---------------- ルール帳・遵守率 ----------------
function Rules() {
  const { mind, update } = useMind();
  const today = dayKey(nowJst());
  const log = mind.ruleLogs.find((l) => l.date === today);
  const kept = mind.rules.map((_, i) => log?.kept[i] ?? false);
  const [draft, setDraft] = useState('');
  const weeks = weeklyCompliance(mind.ruleLogs, nowJst());
  const thisWeek = weeks[0].rate;

  const setKept = (i: number, v: boolean) =>
    update((p) => ({
      ruleLogs: [...p.ruleLogs.filter((l) => l.date !== today), { date: today, kept: kept.map((k, j) => (j === i ? v : k)) }],
    }));
  const remove = (i: number) =>
    update((p) => ({
      rules: p.rules.filter((_, j) => j !== i),
      ruleLogs: p.ruleLogs.map((l) => ({ ...l, kept: l.kept.filter((_, j) => j !== i) })),
    }));
  const add = () => {
    if (!draft.trim()) return;
    update((p) => ({ rules: [...p.rules, draft.trim()] }));
    setDraft('');
  };

  return (
    <>
      <Card>
        <H>今週のルール遵守率</H>
        <View style={st.scoreRow}>
          <Text style={[st.score, { color: thisWeek === null ? C.sub : thisWeek >= 0.8 ? C.up : thisWeek >= 0.6 ? C.warn : C.down }]}>
            {thisWeek === null ? '-' : Math.round(thisWeek * 100)}
          </Text>
          <Text style={st.scoreMax}>%</Text>
        </View>
        {weeks.map((w) => (
          <BarRow key={w.label} label={w.label} sub={`${w.days}日記録`} value={w.rate ?? 0} max={1} right={w.rate === null ? '-' : pct(w.rate)} />
        ))}
      </Card>
      <Card>
        <H>今日の振り返り（守れたルールにチェック）</H>
        {mind.rules.map((r, i) => (
          <View key={i} style={st.ruleRow}>
            <Pressable style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }} onPress={() => setKept(i, !kept[i])}>
              <Text style={[st.box, kept[i] && { backgroundColor: C.up, borderColor: C.up }]}>{kept[i] ? '✓' : ''}</Text>
              <Text style={st.ruleText}>{r}</Text>
            </Pressable>
            <Pressable onPress={() => remove(i)}>
              <Text style={st.del}>削除</Text>
            </Pressable>
          </View>
        ))}
        <View style={st.addRow}>
          <TextInput value={draft} onChangeText={setDraft} placeholder="自分のルールを追加" placeholderTextColor={C.sub} style={st.addInput} />
          <Btn title="追加" small onPress={add} />
        </View>
      </Card>
    </>
  );
}

// ---------------- メンタルと成績 ----------------
function Stats() {
  const { mind, update } = useMind();
  const { trades } = useStore();
  const rows = moodVsResult(mind.moods, trades);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.profit)));
  const hasData = rows.some((r) => r.n > 0);
  return (
    <>
      <Card>
        <H>メンタル点数と成績</H>
        <Sub>朝のメンタル点数と、その日の取引（「記録」タブで読み込んだもの）を合わせて集計します。</Sub>
        <View style={{ height: 10 }} />
        {hasData ? (
          rows.map((r) => (
            <BarRow key={r.key} label={r.label} sub={`${r.days}日・${r.n}回・勝率${pct(r.winRate)}`} value={r.profit} max={max} right={fmtYen(r.profit)} />
          ))
        ) : (
          <Sub>まだデータがありません。毎朝の点数と取引履歴がたまると表示されます。</Sub>
        )}
      </Card>
      {trades.length > 0 && (
        <Btn
          title="お試し：取引日に合わせたサンプルのメンタル記録を入れる"
          kind="ghost"
          small
          onPress={() => update(sampleMind(trades, mind.rules.length))}
        />
      )}
    </>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 40 },
  scaleLabel: { color: C.text, fontSize: 13, marginBottom: 6 },
  scaleRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dot: { width: 48, height: 40, borderRadius: 10, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: C.accent },
  dotText: { color: C.sub, fontWeight: '700' },
  scaleEnds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  endText: { color: C.sub, fontSize: 10 },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', marginVertical: 8 },
  score: { color: C.text, fontSize: 40, fontWeight: '800' },
  scoreMax: { color: C.sub, fontSize: 14, marginLeft: 4, marginBottom: 8 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  big: { borderRadius: 12, paddingVertical: 18, alignItems: 'center' },
  bigText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  setLabel: { color: C.sub, fontSize: 12, marginTop: 14, marginBottom: 6 },
  stopTitle: { color: C.down, fontSize: 22, fontWeight: '800', marginBottom: 6 },
  stopText: { color: C.text, fontSize: 14, lineHeight: 21 },
  qRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, gap: 8 },
  qText: { color: C.text, fontSize: 13, flex: 1 },
  yn: { borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  ynText: { color: C.sub, fontSize: 12, fontWeight: '600' },
  ruleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: C.line, color: '#fff', textAlign: 'center', lineHeight: 20, marginRight: 10, overflow: 'hidden' },
  ruleText: { color: C.text, fontSize: 13, flex: 1 },
  del: { color: C.sub, fontSize: 11, paddingHorizontal: 6 },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  addInput: { flex: 1, backgroundColor: C.card2, color: C.text, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9 },
});
