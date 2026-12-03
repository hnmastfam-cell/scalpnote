/**
 * 経済指標データ（試作版はサンプル）。
 * 本番では、サーバーで定期的に指標結果とドル円1分足を取得して同じ形のJSONを配信する。
 * 時刻はすべて「日本時間の壁時計」をUTCフィールドに入れたミリ秒で扱う。
 */

export type Release = {
  time: number; // JST wall-clock ms
  forecast?: number;
  actual?: number;
  /** 予想との差を標準化した値（+は米ドル高要因） */
  surprise?: number;
  move1: number; // 発表1分後のドル円変動 pips（+は上昇）
  move5: number;
  move15: number;
};

export type Indicator = {
  id: string;
  name: string;
  country: 'US' | 'JP';
  importance: 1 | 2 | 3;
  unit: string;
  history: Release[]; // 古い順
  next: number[]; // 今後の発表予定 JST ms
  /** 発表時刻が決まっていない指標（日銀など）は、値動きが最大の分を発表時刻とみなしている */
  approxTime?: boolean;
};

export type DataInfo = { sample: boolean; updated: string | null };

/**
 * 公開サーバーの data/indicators.json を読む（毎日自動更新）。無ければサンプルを使う。
 * 形式: { updated: ISO文字列, indicators: Indicator[] }（時刻はJST壁時計ms）
 */
export async function fetchRealIndicators(): Promise<{ indicators: Indicator[]; updated: string } | null> {
  try {
    if (typeof window === 'undefined' || !/^https?:/.test(window.location?.protocol ?? '')) return null;
    const res = await fetch('./data/indicators.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    const j = await res.json();
    if (!Array.isArray(j?.indicators) || !j.indicators.length) return null;
    return { indicators: j.indicators, updated: j.updated ?? null };
  } catch {
    return null;
  }
}

// ---- 乱数（毎回同じ結果になる） ----
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r: () => number) {
  const u = Math.max(r(), 1e-9);
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ---- 日付ルール ----
const DAY = 86400000;
const utc = (y: number, m: number, d: number, h = 0, mi = 0) => Date.UTC(y, m, d, h, mi);

/** 米国夏時間か（3月第2日曜〜11月第1日曜） */
function usDst(y: number, m: number, d: number) {
  const secondSunMar = nthWeekday(y, 2, 0, 2);
  const firstSunNov = nthWeekday(y, 10, 0, 1);
  const t = utc(y, m, d);
  return t >= utc(y, 2, secondSunMar) && t < utc(y, 10, firstSunNov);
}
function nthWeekday(y: number, m: number, wd: number, n: number) {
  const first = new Date(utc(y, m, 1)).getUTCDay();
  return 1 + ((wd - first + 7) % 7) + (n - 1) * 7;
}
function lastWeekday(y: number, m: number, wd: number) {
  const last = new Date(utc(y, m + 1, 0)).getUTCDate();
  const lwd = new Date(utc(y, m, last)).getUTCDay();
  return last - ((lwd - wd + 7) % 7);
}
function firstBusinessDay(y: number, m: number) {
  for (let d = 1; d <= 7; d++) {
    const wd = new Date(utc(y, m, d)).getUTCDay();
    if (wd !== 0 && wd !== 6) return d;
  }
  return 1;
}
/** 米国東部8:30発表 → 日本時間 */
const us830 = (y: number, m: number, d: number) =>
  utc(y, m, d, usDst(y, m, d) ? 21 : 22, 30);
/** 米国東部10:00発表 → 日本時間（翌日0時/23時） */
const us1000 = (y: number, m: number, d: number) =>
  utc(y, m, d, usDst(y, m, d) ? 23 : 24, 0);
/** 米国東部14:00発表 → 日本時間 */
const us1400 = (y: number, m: number, d: number) =>
  utc(y, m, d, usDst(y, m, d) ? 27 : 28, 0);

type MonthRule = (y: number, m: number) => number | null;

const RULES: Record<string, MonthRule> = {
  nfp: (y, m) => us830(y, m, nthWeekday(y, m, 5, 1)),
  cpi: (y, m) => us830(y, m, nthWeekday(y, m, 3, 2)),
  retail: (y, m) => us830(y, m, nthWeekday(y, m, 2, 3)),
  ism: (y, m) => us1000(y, m, firstBusinessDay(y, m)),
  gdp: (y, m) => ([0, 3, 6, 9].includes(m) ? us830(y, m, lastWeekday(y, m, 4)) : null),
  fomc: (y, m) => ([0, 2, 3, 5, 6, 8, 9, 11].includes(m) ? us1400(y, m, nthWeekday(y, m, 3, 3)) : null),
  boj: (y, m) => ([0, 2, 3, 5, 6, 8, 9, 11].includes(m) ? utc(y, m, nthWeekday(y, m, 5, 3), 12, 0) : null),
};

type Def = {
  id: string;
  name: string;
  country: 'US' | 'JP';
  importance: 1 | 2 | 3;
  unit: string;
  base: number; // 予想値の中心
  sd: number; // 予想とのずれの大きさ
  vol: number; // 1分後の平均的な値動き pips
  sign: 1 | -1; // 結果が予想より大きいときドル円が上がるなら1
  weekly?: boolean;
};

const DEFS: Def[] = [
  { id: 'nfp', name: '米雇用統計（非農業部門雇用者数）', country: 'US', importance: 3, unit: '万人', base: 15, sd: 6, vol: 28, sign: 1 },
  { id: 'cpi', name: '米消費者物価指数（CPI・前年比）', country: 'US', importance: 3, unit: '%', base: 2.8, sd: 0.15, vol: 24, sign: 1 },
  { id: 'fomc', name: 'FOMC 政策金利発表', country: 'US', importance: 3, unit: '%', base: 3.75, sd: 0.08, vol: 22, sign: 1 },
  { id: 'boj', name: '日銀 金融政策決定会合', country: 'JP', importance: 3, unit: '%', base: 0.75, sd: 0.06, vol: 18, sign: -1 },
  { id: 'retail', name: '米小売売上高（前月比）', country: 'US', importance: 2, unit: '%', base: 0.3, sd: 0.4, vol: 14, sign: 1 },
  { id: 'ism', name: '米ISM製造業景況指数', country: 'US', importance: 2, unit: '', base: 49.5, sd: 1.2, vol: 12, sign: 1 },
  { id: 'gdp', name: '米GDP速報値（前期比年率）', country: 'US', importance: 2, unit: '%', base: 2.0, sd: 0.6, vol: 15, sign: 1 },
  { id: 'claims', name: '米新規失業保険申請件数', country: 'US', importance: 1, unit: '万件', base: 22.5, sd: 1.2, vol: 6, sign: -1, weekly: true },
];

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

function datesFor(def: Def, from: number, to: number): number[] {
  const out: number[] = [];
  if (def.weekly) {
    // 毎週木曜 8:30 ET
    let t = from - (from % DAY);
    while (t <= to) {
      const d = new Date(t);
      if (d.getUTCDay() === 4) {
        const v = us830(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
        if (v >= from && v <= to) out.push(v);
      }
      t += DAY;
    }
    return out;
  }
  const s = new Date(from);
  let y = s.getUTCFullYear();
  let m = s.getUTCMonth();
  while (utc(y, m, 1) <= to) {
    const v = RULES[def.id](y, m);
    if (v !== null && v >= from && v <= to) out.push(v);
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }
  return out;
}

function makeIndicator(def: Def, now: number, idx: number): Indicator {
  const r = rng(1234 + idx * 97);
  const span = def.weekly ? 26 * 7 * DAY : 3 * 365 * DAY;
  const past = datesFor(def, now - span, now).slice(def.weekly ? -26 : -24);
  const history: Release[] = past.map((time) => {
    const forecast = round(def.base + gauss(r) * def.sd * 0.6, 2);
    const z = gauss(r);
    const actual = round(forecast + z * def.sd, 2);
    const surprise = z * def.sign;
    // 85%は「サプライズの方向」に動く
    const dir = r() < 0.85 ? Math.sign(surprise || 1) : -Math.sign(surprise || 1);
    const m1 = dir * def.vol * (0.35 + 0.65 * Math.abs(surprise)) * (0.6 + 0.8 * r());
    const m5 = m1 * (1 + gauss(r) * 0.45) + dir * def.vol * 0.25 * r();
    const m15 = m5 * (1 + gauss(r) * 0.5);
    return {
      time,
      forecast,
      actual,
      surprise: round(surprise, 2),
      move1: round(m1, 1),
      move5: round(m5, 1),
      move15: round(m15, 1),
    };
  });
  const next = datesFor(def, now, now + 70 * DAY).slice(0, def.weekly ? 4 : 3);
  return { id: def.id, name: def.name, country: def.country, importance: def.importance, unit: def.unit, history, next };
}

export function loadIndicators(now: number): Indicator[] {
  return DEFS.map((d, i) => makeIndicator(d, now, i));
}

export type IndicatorStats = {
  n: number;
  avgAbs1: number;
  avgAbs5: number;
  avgAbs15: number;
  max1: number;
  upRate: number; // 1分後に上昇した割合
  over20: number; // 1分で20pips以上動いた割合
  followRate: number | null; // サプライズの方向に動いた割合（1分後）。予想データがなければnull
};

export function statsOf(ind: Indicator): IndicatorStats {
  const h = ind.history;
  const n = h.length || 1;
  const avg = (f: (x: Release) => number) => h.reduce((a, x) => a + Math.abs(f(x)), 0) / n;
  const withSurprise = h.filter((x) => x.surprise !== undefined && Math.abs(x.surprise) > 0.2);
  return {
    n: h.length,
    avgAbs1: avg((x) => x.move1),
    avgAbs5: avg((x) => x.move5),
    avgAbs15: avg((x) => x.move15),
    max1: Math.max(0, ...h.map((x) => Math.abs(x.move1))),
    upRate: h.filter((x) => x.move1 > 0).length / n,
    over20: h.filter((x) => Math.abs(x.move1) >= 20).length / n,
    followRate: withSurprise.length
      ? withSurprise.filter((x) => Math.sign(x.move1) === Math.sign(x.surprise!)).length / withSurprise.length
      : null,
  };
}

/** 全指標の発表時刻（JST ms）と指標名。トレード分析の「指標の前後」判定に使う */
export function allReleaseTimes(list: Indicator[], minImportance = 2) {
  return list
    .filter((i) => i.importance >= minImportance)
    .flatMap((i) => [...i.history.map((h) => h.time), ...i.next].map((t) => ({ t, name: i.name })))
    .sort((a, b) => a.t - b.t);
}
