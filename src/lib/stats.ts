import type { Trade } from './trades';
import { weekdayName } from './theme';

export type Summary = {
  n: number;
  wins: number;
  winRate: number;
  profit: number;
  pips: number;
  avgWin: number;
  avgLoss: number;
  pf: number; // プロフィットファクター
  avgHoldSec: number;
  maxLosingStreak: number;
  maxDrawdown: number;
};

export function summarize(t: Trade[]): Summary {
  const wins = t.filter((x) => x.profit > 0);
  const losses = t.filter((x) => x.profit < 0);
  const gw = wins.reduce((a, x) => a + x.profit, 0);
  const gl = -losses.reduce((a, x) => a + x.profit, 0);
  let streak = 0;
  let maxStreak = 0;
  let eq = 0;
  let peak = 0;
  let dd = 0;
  for (const x of t) {
    streak = x.profit < 0 ? streak + 1 : 0;
    maxStreak = Math.max(maxStreak, streak);
    eq += x.profit;
    peak = Math.max(peak, eq);
    dd = Math.max(dd, peak - eq);
  }
  return {
    n: t.length,
    wins: wins.length,
    winRate: t.length ? wins.length / t.length : 0,
    profit: gw - gl,
    pips: t.reduce((a, x) => a + x.pips, 0),
    avgWin: wins.length ? gw / wins.length : 0,
    avgLoss: losses.length ? -gl / losses.length : 0,
    pf: gl > 0 ? gw / gl : gw > 0 ? Infinity : 0,
    avgHoldSec: t.length ? t.reduce((a, x) => a + (x.close - x.open) / 1000, 0) / t.length : 0,
    maxLosingStreak: maxStreak,
    maxDrawdown: dd,
  };
}

export type Group = { key: string; label: string; n: number; winRate: number; profit: number; pips: number };

function group(t: Trade[], keyOf: (x: Trade) => string, order: { key: string; label: string }[]): Group[] {
  return order
    .map(({ key, label }) => {
      const g = t.filter((x) => keyOf(x) === key);
      const s = summarize(g);
      return { key, label, n: s.n, winRate: s.winRate, profit: s.profit, pips: s.pips };
    })
    .filter((g) => g.n > 0);
}

const HOLD = [
  { key: 'a', label: '〜30秒', max: 30 },
  { key: 'b', label: '30秒〜1分', max: 60 },
  { key: 'c', label: '1〜3分', max: 180 },
  { key: 'd', label: '3〜10分', max: 600 },
  { key: 'e', label: '10分以上', max: Infinity },
];

export const byHold = (t: Trade[]) =>
  group(
    t,
    (x) => HOLD.find((h) => (x.close - x.open) / 1000 <= h.max)!.key,
    HOLD,
  );

export const byHour = (t: Trade[]) =>
  group(
    t,
    (x) => String(new Date(x.open).getUTCHours()),
    Array.from({ length: 24 }, (_, h) => ({ key: String(h), label: `${h}時台` })),
  );

export const byWeekday = (t: Trade[]) =>
  group(
    t,
    (x) => String(new Date(x.open).getUTCDay()),
    [1, 2, 3, 4, 5, 6, 0].map((d) => ({ key: String(d), label: `${weekdayName(d)}曜` })),
  );

export const bySymbol = (t: Trade[]) => {
  const syms = [...new Set(t.map((x) => x.symbol))];
  return group(t, (x) => x.symbol, syms.map((s) => ({ key: s, label: s }))).sort((a, b) => b.n - a.n);
};

export const bySide = (t: Trade[]) =>
  group(t, (x) => x.side, [
    { key: 'buy', label: '買い' },
    { key: 'sell', label: '売り' },
  ]);

/** 重要指標の発表前後15分以内に建てたトレードかどうか */
export const byRelease = (t: Trade[], releases: number[], minutes = 15) => {
  const w = minutes * 60000;
  const near = (x: Trade) => releases.some((r) => Math.abs(r - x.open) <= w);
  return group(t, (x) => (near(x) ? 'near' : 'far'), [
    { key: 'near', label: `指標の前後${minutes}分` },
    { key: 'far', label: 'それ以外' },
  ]);
};

/** 過去の成績から分かる事実だけを文章にする（売買の推奨はしない） */
export function insights(t: Trade[], releases: number[]): string[] {
  if (t.length < 20) return ['トレードが20件以上たまると、傾向をお知らせします。'];
  const out: string[] = [];
  const min = Math.max(5, Math.floor(t.length * 0.05));
  const pick = (g: Group[]) => g.filter((x) => x.n >= min).sort((a, b) => a.profit - b.profit);

  const h = pick(byHour(t));
  if (h.length >= 2) {
    const worst = h[0];
    const best = h[h.length - 1];
    if (worst.profit < 0)
      out.push(`${worst.label}の成績が一番悪く、${worst.n}回で${Math.round(worst.profit).toLocaleString()}円（勝率${Math.round(worst.winRate * 100)}%）でした。`);
    if (best.profit > 0)
      out.push(`${best.label}の成績が一番良く、${best.n}回で+${Math.round(best.profit).toLocaleString()}円でした。`);
  }
  const hold = pick(byHold(t));
  if (hold.length >= 2) {
    const best = hold[hold.length - 1];
    const worst = hold[0];
    out.push(`保有時間「${best.label}」の勝率は${Math.round(best.winRate * 100)}%、「${worst.label}」は${Math.round(worst.winRate * 100)}%でした。`);
  }
  const rel = byRelease(t, releases);
  const near = rel.find((x) => x.key === 'near');
  if (near && near.n >= 3)
    out.push(`重要指標の前後15分のトレードは${near.n}回で、合計${Math.round(near.profit).toLocaleString()}円でした。`);
  const s = summarize(t);
  if (s.maxLosingStreak >= 4) out.push(`最大${s.maxLosingStreak}連敗がありました。`);
  return out;
}

export function todayProfit(t: Trade[], nowJst: number) {
  const d = new Date(nowJst);
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return t.filter((x) => x.close >= start).reduce((a, x) => a + x.profit, 0);
}
