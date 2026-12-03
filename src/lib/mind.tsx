import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { pad } from './theme';
import type { Trade } from './trades';

export type Mood = { date: string; sleep: number; body: number; calm: number };
export type RuleLog = { date: string; kept: boolean[] };
export type Check = { time: number; ok: boolean };
export type Quick = { time: number; win: boolean; amount: number };

export type MindState = {
  rules: string[];
  moods: Mood[];
  ruleLogs: RuleLog[];
  checks: Check[];
  quick: Quick[];
  maxStreak: number;
  breakMin: number;
  breakUntil: number; // 実時間 ms
};

export const DEFAULT_RULES = [
  'エントリーの根拠を一言で言える',
  '損切りの位置を先に決めている',
  '負けを取り返すためのエントリーではない',
  '重要指標の発表前後5分は避けている',
  '決めたロット以上は張っていない',
];

const DEFAULTS: MindState = {
  rules: DEFAULT_RULES,
  moods: [],
  ruleLogs: [],
  checks: [],
  quick: [],
  maxStreak: 3,
  breakMin: 15,
  breakUntil: 0,
};

/** JST ms → 'YYYY-MM-DD' */
export const dayKey = (jstMs: number) => {
  const d = new Date(jstMs);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export const moodScore = (m: Mood) => m.sleep + m.body + m.calm; // 3〜15

type Ctx = { mind: MindState; update: (p: Partial<MindState> | ((m: MindState) => Partial<MindState>)) => void };
const C = createContext<Ctx | null>(null);
const KEY = 'scalpnote.mind.v1';

export function MindProvider({ children }: { children: React.ReactNode }) {
  const [mind, setMind] = useState<MindState>(DEFAULTS);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => v && setMind({ ...DEFAULTS, ...JSON.parse(v) }))
      .catch(() => {});
  }, []);
  const update: Ctx['update'] = (p) =>
    setMind((prev) => {
      const next = { ...prev, ...(typeof p === 'function' ? p(prev) : p) };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  return <C.Provider value={{ mind, update }}>{children}</C.Provider>;
}

export const useMind = () => {
  const v = useContext(C);
  if (!v) throw new Error('MindProvider missing');
  return v;
};

/** メンタル点数帯ごとの成績 */
export function moodVsResult(moods: Mood[], trades: Trade[]) {
  const byDay = new Map<string, Trade[]>();
  for (const t of trades) {
    const k = dayKey(t.open);
    byDay.set(k, [...(byDay.get(k) ?? []), t]);
  }
  const bands = [
    { key: 'low', label: '低い（3〜8点）', test: (s: number) => s <= 8 },
    { key: 'mid', label: 'ふつう（9〜11点）', test: (s: number) => s >= 9 && s <= 11 },
    { key: 'high', label: '高い（12〜15点）', test: (s: number) => s >= 12 },
  ];
  return bands.map((b) => {
    const days = moods.filter((m) => b.test(moodScore(m)) && byDay.has(m.date));
    const ts = days.flatMap((m) => byDay.get(m.date)!);
    const wins = ts.filter((t) => t.profit > 0).length;
    return {
      key: b.key,
      label: b.label,
      days: days.length,
      n: ts.length,
      winRate: ts.length ? wins / ts.length : 0,
      profit: ts.reduce((a, t) => a + t.profit, 0),
    };
  });
}

/** 直近の週ごとのルール遵守率（今日を含む7日単位） */
export function weeklyCompliance(logs: RuleLog[], todayJst: number, weeks = 4) {
  const DAY = 86400000;
  return Array.from({ length: weeks }, (_, w) => {
    const end = todayJst - w * 7 * DAY;
    const start = end - 6 * DAY;
    const ks = new Set(Array.from({ length: 7 }, (_, i) => dayKey(start + i * DAY)));
    const ls = logs.filter((l) => ks.has(l.date));
    const total = ls.reduce((a, l) => a + l.kept.length, 0);
    const kept = ls.reduce((a, l) => a + l.kept.filter(Boolean).length, 0);
    return { label: w === 0 ? '今週' : `${w}週前`, days: ls.length, rate: total ? kept / total : null };
  });
}

/** お試し用：取引日に合わせたメンタル記録とルール記録を作る（成績の良い日ほど点数が高い傾向） */
export function sampleMind(trades: Trade[], rulesCount: number): Pick<MindState, 'moods' | 'ruleLogs'> {
  const byDay = new Map<string, number>();
  for (const t of trades) byDay.set(dayKey(t.open), (byDay.get(dayKey(t.open)) ?? 0) + t.profit);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const moods: Mood[] = [];
  const ruleLogs: RuleLog[] = [];
  for (const [date, p] of byDay) {
    const base = p > 0 ? 3.8 : 2.6;
    const v = () => Math.max(1, Math.min(5, Math.round(base + (r() - 0.5) * 2.4)));
    moods.push({ date, sleep: v(), body: v(), calm: v() });
    ruleLogs.push({ date, kept: Array.from({ length: rulesCount }, () => r() < (p > 0 ? 0.85 : 0.6)) });
  }
  return { moods, ruleLogs };
}
