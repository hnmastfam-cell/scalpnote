/**
 * トレード履歴の読み込み（MT4/MT5のレポートHTML、CSV）と、サンプルデータ作成。
 * 時刻は「日本時間の壁時計」をUTCフィールドに入れたミリ秒。
 */

export type Trade = {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  lots: number;
  open: number; // JST ms
  close: number; // JST ms
  openPrice: number;
  closePrice: number;
  profit: number; // 手数料・スワップ込みの損益（口座通貨）
  pips: number;
};

export const pipSize = (symbol: string) => {
  const s = symbol.toUpperCase();
  if (s.includes('XAU') || s.includes('GOLD')) return 0.1;
  if (s.includes('JPY')) return 0.01;
  return 0.0001;
};

const calcPips = (symbol: string, side: 'buy' | 'sell', o: number, c: number) =>
  Math.round(((c - o) / pipSize(symbol)) * (side === 'buy' ? 1 : -1) * 10) / 10;

// ---------- 文字コード ----------
export function decodeReport(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  // MT5のレポートはUTF-16LE（先頭 FF FE）
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  // BOMなしUTF-16LE（2バイト目が0だらけ）
  let zeros = 0;
  for (let i = 1; i < Math.min(b.length, 400); i += 2) if (b[i] === 0) zeros++;
  if (zeros > 100) return new TextDecoder('utf-16le').decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    try {
      return new TextDecoder('shift_jis').decode(b);
    } catch {
      return new TextDecoder('utf-8').decode(b);
    }
  }
}

// ---------- 共通 ----------
const DT = /^(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/;
function parseDT(s: string): number | null {
  const m = s.trim().match(DT);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], m[6] ? +m[6] : 0);
}
function num(s: string): number | null {
  const t = s.replace(/[\s ,]/g, '').replace(/^−/, '-');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return parseFloat(t);
}
const isSide = (s: string) => /^(buy|sell)$/i.test(s.trim());
const isSymbol = (s: string) => /^[A-Za-z][A-Za-z0-9._#\-]{2,}$/.test(s.trim()) && !isSide(s);

function stripTags(h: string) {
  return h
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

/** HTMLの表の行をセル文字列の配列にする */
function htmlRows(html: string): string[][] {
  const rows: string[][] = [];
  const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let m: RegExpExecArray | null;
  while ((m = trRe.exec(html))) {
    const cells: string[] = [];
    const tdRe = /<t[dh]([^>]*)>([\s\S]*?)<\/t[dh]>/gi;
    let c: RegExpExecArray | null;
    while ((c = tdRe.exec(m[1]))) {
      const span = c[1].match(/colspan\s*=\s*"?(\d+)/i);
      cells.push(stripTags(c[2]));
      // colspan分は空セルで埋める（列位置を保つ）
      if (span) for (let i = 1; i < +span[1]; i++) cells.push('');
    }
    rows.push(cells);
  }
  return rows;
}

/**
 * 決済済みポジション1行を読む。
 * MT4: Ticket, OpenTime, Type, Size, Item, Price, S/L, T/P, CloseTime, Price, Commission, Taxes, Swap, Profit
 * MT5: OpenTime, Position, Symbol, Type, Volume, Price, S/L, T/P, CloseTime, Price, Commission, Swap, Profit
 */
function rowToTrade(cells: string[], offsetHours: number, idx: number): Trade | null {
  const c = cells.filter((x) => x !== '');
  const dtIdx = c.map((x, i) => (parseDT(x) !== null ? i : -1)).filter((i) => i >= 0);
  if (dtIdx.length < 2) return null;
  const sideIdx = c.findIndex(isSide);
  if (sideIdx < 0) return null;
  const [i1, i2] = [dtIdx[0], dtIdx[dtIdx.length - 1]];
  if (!(i1 < sideIdx && sideIdx < i2)) return null;
  const closePrice = num(c[i2 + 1] ?? '');
  if (closePrice === null) return null; // MT5の「注文」表などを除外
  const symbol = c.slice(i1 + 1, i2).find(isSymbol);
  if (!symbol) return null;
  // 種別の後ろの最初の数値＝ロット
  const after = c.slice(sideIdx + 1, i2);
  const nums = after.map(num).filter((x): x is number => x !== null);
  if (nums.length < 2) return null;
  const lots = nums[0];
  const openPrice = nums[1];
  const tail = c.slice(i2 + 2).map(num).filter((x): x is number => x !== null);
  if (!tail.length) return null;
  const profit = tail.reduce((a, b) => a + b, 0); // 手数料・税・スワップ・損益の合計
  const side = c[sideIdx].trim().toLowerCase() as 'buy' | 'sell';
  const off = offsetHours * 3600000;
  const open = parseDT(c[i1])! + off;
  const close = parseDT(c[i2])! + off;
  return {
    id: `${open}-${idx}`,
    symbol: symbol.toUpperCase(),
    side,
    lots,
    open,
    close,
    openPrice,
    closePrice,
    profit: Math.round(profit * 100) / 100,
    pips: calcPips(symbol, side, openPrice, closePrice),
  };
}

/** CSV: open_time,close_time,symbol,type,lots,open_price,close_price,profit（見出し行あり） */
function parseCsv(text: string, offsetHours: number): Trade[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const out: Trade[] = [];
  lines.forEach((l, i) => {
    const cells = l.split(/[,\t;]/).map((x) => x.replace(/^"|"$/g, ''));
    const t = rowToTrade(cells, offsetHours, i);
    if (t) out.push(t);
  });
  return out;
}

export type ImportResult = { trades: Trade[]; format: string };

export function parseReport(text: string, offsetHours: number): ImportResult {
  if (/<t[dr][\s>]/i.test(text)) {
    const rows = htmlRows(text);
    const trades = rows
      .map((r, i) => rowToTrade(r, offsetHours, i))
      .filter((t): t is Trade => !!t);
    const format = /MetaTrader\s*5|Positions|ポジション/i.test(text) ? 'MT5レポート' : 'MT4レポート';
    return { trades: dedupe(trades), format };
  }
  return { trades: dedupe(parseCsv(text, offsetHours)), format: 'CSV' };
}

function dedupe(t: Trade[]) {
  const seen = new Set<string>();
  return t
    .filter((x) => {
      const k = `${x.open}|${x.close}|${x.symbol}|${x.side}|${x.lots}|${x.openPrice}|${x.closePrice}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.open - b.open);
}

export function mergeTrades(a: Trade[], b: Trade[]) {
  return dedupe([...a, ...b]);
}

// ---------- サンプル（試作のお試し用） ----------
export function sampleTrades(now: number, releases: number[]): Trade[] {
  let s = 42;
  const r = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const out: Trade[] = [];
  const DAY = 86400000;
  const start = now - 45 * DAY;
  let price = 152.4;
  for (let day = 0; day < 45; day++) {
    const d0 = start + day * DAY;
    const d = new Date(d0);
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const count = 4 + Math.floor(r() * 9);
    for (let k = 0; k < count; k++) {
      // 朝・夕方・夜に集中
      const slot = r();
      const hour = slot < 0.3 ? 9 + Math.floor(r() * 2) : slot < 0.55 ? 16 + Math.floor(r() * 2) : 21 + Math.floor(r() * 3);
      const open = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour, Math.floor(r() * 60), Math.floor(r() * 60));
      const holdSec = Math.floor(r() < 0.55 ? 8 + r() * 50 : 60 + r() * r() * 900);
      const close = open + holdSec * 1000;
      const nearRelease = releases.some((t) => Math.abs(t - open) < 15 * 60000);
      // 傾向: 短い保有ほど勝ちやすい、朝は負けやすい、指標直後は荒れる
      let edge = holdSec < 60 ? 0.6 : holdSec < 180 ? 0.15 : -0.6;
      if (hour < 11) edge -= 0.7;
      if (hour >= 21) edge += 0.2;
      if (nearRelease) edge -= 1.0;
      const pipsAbs = 1 + r() * (holdSec < 60 ? 4 : 9) + (nearRelease ? r() * 12 : 0);
      const win = r() < 0.5 + edge * 0.15;
      const pips = Math.round((win ? pipsAbs * 0.9 : -pipsAbs) * 10) / 10;
      const side: 'buy' | 'sell' = r() < 0.5 ? 'buy' : 'sell';
      const lots = [1, 2, 3, 5][Math.floor(r() * 4)];
      const openPrice = Math.round(price * 1000) / 1000;
      const closePrice = Math.round((openPrice + (side === 'buy' ? 1 : -1) * pips * 0.01) * 1000) / 1000;
      price += (r() - 0.5) * 0.08;
      out.push({
        id: `s${open}`,
        symbol: r() < 0.85 ? 'USDJPY' : 'EURJPY',
        side,
        lots,
        open,
        close,
        openPrice,
        closePrice,
        profit: Math.round(pips * lots * 1000), // 1ロット=10万通貨, 1pips=1,000円
        pips,
      });
    }
  }
  return out.sort((a, b) => a.open - b.open);
}
