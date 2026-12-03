export const C = {
  bg: '#0E1420',
  card: '#172033',
  card2: '#1F2A40',
  line: '#2A3650',
  text: '#E8EDF6',
  sub: '#93A0B8',
  accent: '#4F8CFF',
  up: '#2FBF71',
  down: '#F0525A',
  warn: '#F5B642',
  pro: '#C9A3FF',
};

export const fmtNum = (n: number, d = 1) =>
  (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('ja-JP', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });

export const fmtYen = (n: number) =>
  `${n < 0 ? '-' : n > 0 ? '+' : ''}${Math.abs(Math.round(n)).toLocaleString('ja-JP')}円`;

export const fmtSigned = (n: number, d = 1) => `${n > 0 ? '+' : ''}${fmtNum(n, d)}`;

const WD = ['日', '月', '火', '水', '木', '金', '土'];
export const pad = (n: number) => String(n).padStart(2, '0');

/** All times in the app are stored as JST wall-clock expressed in UTC fields (ms). */
export const fmtDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]})`;
};
export const fmtTime = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};
export const fmtDateTime = (ms: number) => `${fmtDate(ms)} ${fmtTime(ms)}`;
export const weekdayName = (i: number) => WD[i];

/** Current time as JST wall-clock ms */
export const nowJst = () => Date.now() + 9 * 3600 * 1000;
