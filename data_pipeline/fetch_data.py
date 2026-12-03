"""
経済指標の発表日と、発表直後のドル円1分足の値動き(pips)を集めて data/indicators.json を作る。
GitHub Actions で毎日実行する。取得できなかった指標は載せない（間違った数字を出さないため）。

時刻の扱い: アプリ側は「日本時間の壁時計」をUTCフィールドに入れたミリ秒で扱う。
"""
from __future__ import annotations

import datetime as dt
import json
import lzma
import os
import re
import struct
import sys
import time
import urllib.request
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
JST = ZoneInfo("Asia/Tokyo")
UTC = dt.timezone.utc
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}
YEARS_BACK = 2
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "indicators.json")


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def get(url: str, timeout: int = 60, tries: int = 4) -> bytes | None:
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            log("retry", k + 1, url, e)
            time.sleep(5 + 10 * k)
    return None


# ---------------- ドル円1分足（Dukascopy） ----------------
_day_cache: dict[dt.date, list[tuple] | None] = {}


def candles(day: dt.date):
    """その日(UTC)の1分足 [(秒, open, close, low, high)]。URLの月は0始まり。"""
    if day in _day_cache:
        return _day_cache[day]
    url = f"https://datafeed.dukascopy.com/datafeed/USDJPY/{day.year}/{day.month - 1:02d}/{day.day:02d}/BID_candles_min_1.bi5"
    b = get(url)
    rows = None
    if b:
        try:
            raw = lzma.decompress(b)
            rows = [struct.unpack(">5if", raw[i * 24:(i + 1) * 24])[:5] for i in range(len(raw) // 24)]
        except Exception as e:  # noqa: BLE001
            log("decode fail", day, e)
    _day_cache[day] = rows
    return rows


def prefetch(days: list[dt.date], workers: int = 3):
    """必要な日の1分足をまとめて並列に取ってくる"""
    from concurrent.futures import ThreadPoolExecutor
    todo = sorted({d for d in days if d not in _day_cache})
    log("prefetch days", len(todo))
    with ThreadPoolExecutor(workers) as ex:
        list(ex.map(candles, todo))


def price_at(t: dt.datetime, field: str):
    """t(UTC, 分の頭)の1分足の open/close/low/high"""
    rows = candles(t.date())
    if not rows:
        return None
    sec = t.hour * 3600 + t.minute * 60
    idx = {"open": 1, "close": 2, "low": 3, "high": 4}[field]
    for r in rows:
        if r[0] == sec:
            return r[idx] / 1000.0
    return None


def moves(t: dt.datetime):
    """発表時刻t(UTC)の直前値から、1分後・5分後・15分後の変動pips"""
    base = price_at(t, "open")
    if base is None:
        return None
    out = []
    for m in (1, 5, 15):
        c = price_at(t + dt.timedelta(minutes=m - 1), "close")
        if c is None:
            return None
        out.append(round((c - base) * 100, 1))
    return out


def biggest_minute(day_jst: dt.date, start_h: float, end_h: float):
    """日本時間の時間帯の中で、1分間の値幅が最大の分（日銀の発表時刻探し用）"""
    s = dt.datetime.combine(day_jst, dt.time(0), JST) + dt.timedelta(hours=start_h)
    e = dt.datetime.combine(day_jst, dt.time(0), JST) + dt.timedelta(hours=end_h)
    best, bt = 0.0, None
    t = s
    while t < e:
        u = t.astimezone(UTC)
        hi, lo = price_at(u, "high"), price_at(u, "low")
        if hi is not None and lo is not None and hi - lo > best:
            best, bt = hi - lo, u
        t += dt.timedelta(minutes=1)
    return bt if best >= 0.08 else None  # 8pips未満なら発表の反応とみなさない


# ---------------- 発表日の取得 ----------------
def et_time(d: dt.date, hh: int, mm: int) -> dt.datetime:
    return dt.datetime(d.year, d.month, d.day, hh, mm, tzinfo=ET).astimezone(UTC)


CACHE_FILE = os.path.join(os.path.dirname(__file__), "..", "data", "moves_cache.json")
DATES_FILE = os.path.join(os.path.dirname(__file__), "..", "data", "release_dates.json")


def load_dates() -> dict:
    with open(DATES_FILE, encoding="utf-8") as f:
        return json.load(f)


def file_dates(store: dict, iid: str) -> list[dt.date]:
    return sorted({dt.date.fromisoformat(x) for x in store["dates"].get(iid, [])})


MONTHS = {m: i for i, m in enumerate(
    ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], 1)}


def fomc_dates() -> list[dt.date]:
    b = get("https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm")
    if not b:
        return []
    s = b.decode("utf-8", "replace")
    out: list[dt.date] = []
    for m in re.finditer(r"(\d{4}) FOMC Meetings(.*?)(?=\d{4} FOMC Meetings|$)", s, re.S):
        year, body = int(m.group(1)), m.group(2)
        months = re.findall(r'fomc-meeting__month[^>]*>\s*(?:<strong>)?\s*([A-Za-z/]+)', body)
        days = re.findall(r'fomc-meeting__date[^>]*>\s*([0-9]{1,2}(?:-[0-9]{1,2})?)\*?', body)
        for mon, day in zip(months, days):
            mon = mon.split("/")[-1]
            if mon not in MONTHS:
                continue
            last = int(day.split("-")[-1])
            try:
                out.append(dt.date(year, MONTHS[mon], last))
            except ValueError:
                pass
    return sorted(set(out))


def boj_dates() -> list[dt.date]:
    """日銀 金融政策決定会合の最終日（公表日）。今年・来年のページと過去のページから読む"""
    out: list[dt.date] = []
    for p in ["https://www.boj.or.jp/mopo/mpmsche_minu/index.htm", "https://www.boj.or.jp/mopo/mpmsche_minu/past.htm"]:
        b = get(p)
        if not b:
            continue
        s = b.decode("utf-8", "replace")
        for sec in re.finditer(r"表[\s\u3000]*(\d{4})年(.*?)(?=表[\s\u3000]*\d{4}年|$)", s, re.S):
            year = int(sec.group(1))
            if year < dt.date.today().year - YEARS_BACK - 1:
                continue
            for m in re.finditer(r"<tr>\s*<td>(?:<a[^>]*>)?\s*(\d{1,2})月\s*(\d{1,2})日[（(].[）)](?:・(?:(\d{1,2})月\s*)?(\d{1,2})日)?", sec.group(2)):
                mo, d1, mo2, d2 = m.groups()
                try:
                    out.append(dt.date(year, int(mo2 or mo), int(d2 or d1)))
                except ValueError:
                    pass
    return sorted(set(out))


US_HOLIDAYS_FIXED = {(1, 1), (7, 4), (12, 25)}


def ism_dates(start: dt.date, end: dt.date) -> list[dt.date]:
    out = []
    y, m = start.year, start.month
    while dt.date(y, m, 1) <= end:
        d = dt.date(y, m, 1)
        while d.weekday() >= 5 or (d.month, d.day) in US_HOLIDAYS_FIXED or (d.month == 9 and d.weekday() == 0 and d.day <= 7):
            d += dt.timedelta(days=1)
        if start <= d <= end:
            out.append(d)
        m += 1
        if m > 12:
            y, m = y + 1, 1
    return out


# ---------------- 今週の予定（ForexFactoryの週間カレンダー） ----------------
FF_MAP = {
    "nfp": ("USD", ["Non-Farm Employment Change"]),
    "cpi": ("USD", ["CPI y/y"]),
    "fomc": ("USD", ["Federal Funds Rate"]),
    "boj": ("JPY", ["BOJ Policy Rate"]),
    "retail": ("USD", ["Retail Sales m/m"]),
    "ism": ("USD", ["ISM Manufacturing PMI"]),
    "gdp": ("USD", ["Advance GDP q/q"]),
    "claims": ("USD", ["Unemployment Claims"]),
}


def ff_week():
    b = get("https://nfs.faireconomy.media/ff_calendar_thisweek.json")
    if not b:
        return []
    try:
        return json.loads(b)
    except Exception:  # noqa: BLE001
        return []


# ---------------- 組み立て ----------------
DEFS = [
    # id, name, country, importance, unit, how
    ("nfp", "米雇用統計（非農業部門雇用者数）", "US", 3, "", ("file", None, (8, 30))),
    ("cpi", "米消費者物価指数（CPI）", "US", 3, "", ("file", None, (8, 30))),
    ("fomc", "FOMC 政策金利発表", "US", 3, "", ("fomc", None, (14, 0))),
    ("boj", "日銀 金融政策決定会合", "JP", 3, "", ("boj", None, None)),
    ("retail", "米小売売上高", "US", 2, "", ("file", None, (8, 30))),
    ("ism", "米ISM製造業景況指数", "US", 2, "", ("ism", None, (10, 0))),
    ("gdp", "米GDP（速報値・改定値）", "US", 2, "", ("file", None, (8, 30))),
    ("claims", "米新規失業保険申請件数", "US", 1, "", ("file", None, (8, 30))),
]


def jst_ms(t: dt.datetime) -> int:
    """UTC時刻 → 日本時間の壁時計をUTCとして表したミリ秒"""
    j = t.astimezone(JST).replace(tzinfo=UTC)
    return int(j.timestamp() * 1000)


def main():
    now = dt.datetime.now(UTC)
    start = (now - dt.timedelta(days=365 * YEARS_BACK)).date()
    end = (now - dt.timedelta(hours=1)).date()
    week = ff_week()
    log("ff events", len(week))
    store = load_dates()
    cache = {}
    if os.path.exists(CACHE_FILE):
        with open(CACHE_FILE, encoding="utf-8") as f:
            cache = {k: v for k, v in json.load(f).items() if v is not None}
    # 今週すでに発表された指標の日付を記録に追加（来月以降も自動で増えていく）
    changed = False
    for iid, (cur, titles) in FF_MAP.items():
        if iid not in store["dates"]:
            continue
        for e in week:
            if e.get("country") == cur and e.get("title") in titles:
                t = dt.datetime.fromisoformat(e["date"]).astimezone(UTC)
                ds = t.astimezone(ET).date().isoformat()
                if t < now and ds not in store["dates"][iid]:
                    store["dates"][iid] = sorted(store["dates"][iid] + [ds])
                    changed = True
    if changed:
        with open(DATES_FILE, "w", encoding="utf-8") as f:
            json.dump(store, f, indent=1)
        log("release_dates.json updated")
    fomc_all = fomc_dates()
    boj_all = boj_dates()
    log("fomc", len(fomc_all), fomc_all[-6:], "boj", len(boj_all), boj_all[-6:])

    result = []
    for iid, name, country, imp, unit, (how, arg, hm) in DEFS:
        if how == "file":
            days = [d for d in file_dates(store, iid) if start <= d <= end]
            if iid == "claims":
                days = days[-30:]
        elif how == "fomc":
            days = [d for d in fomc_all if start <= d <= end]
        elif how == "boj":
            days = [d for d in boj_all if start <= d <= end]
        else:
            days = ism_dates(start, end)
        log(iid, "dates", len(days), days[-3:])

        need = []
        for d in days:
            if f"{iid}|{d.isoformat()}" in cache:
                continue
            if how == "boj":
                need.append((dt.datetime.combine(d, dt.time(11, 30), JST).astimezone(UTC)).date())
            else:
                u = et_time(d, *hm)
                need += [u.date(), (u + dt.timedelta(minutes=15)).date()]
        prefetch(need)

        hist = []
        for d in days:
            key = f"{iid}|{d.isoformat()}"
            if key in cache:
                c = cache[key]
                if c:
                    hist.append(c)
                continue
            if how == "boj":
                t = biggest_minute(d, 11.5, 14.0)
            else:
                t = et_time(d, *hm)
            mv = moves(t) if t else None
            if mv is None:
                # 1分足は取れたのに発表時刻の足が無い日（祝日など）だけ「なし」と記録する。通信エラーは次回やり直す
                fetched = t is not None and _day_cache.get(t.date()) is not None
                if fetched and (now.date() - d).days > 7:
                    cache[key] = None
                continue
            h = {"time": jst_ms(t), "move1": mv[0], "move5": mv[1], "move15": mv[2]}
            cache[key] = h
            hist.append(h)

        # 改定値の公表などで近い日付が重なったら、一番大きく動いた日だけを残す
        hist.sort(key=lambda h: h["time"])
        kept = []
        for h in hist:
            if kept and h["time"] - kept[-1]["time"] < 12 * 86400000 and iid != "claims":
                if abs(h["move5"]) > abs(kept[-1]["move5"]):
                    kept[-1] = h
                continue
            kept.append(h)
        hist = kept

        # 今後の予定
        nxt = []
        cur, titles = FF_MAP[iid]
        for e in week:
            if e.get("country") == cur and e.get("title") in titles:
                t = dt.datetime.fromisoformat(e["date"]).astimezone(UTC)
                if t > now:
                    nxt.append(jst_ms(t))
        if iid == "fomc":
            nxt += [jst_ms(et_time(d, 14, 0)) for d in fomc_all if d > now.date()][:3]
        if iid == "boj":
            nxt += [jst_ms(dt.datetime.combine(d, dt.time(12, 0), JST).astimezone(UTC)) for d in boj_all if d > now.astimezone(JST).date()][:3]
        nxt = sorted(set(nxt))[:4]

        log(iid, "history", len(hist), "next", len(nxt))
        with open(CACHE_FILE, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False, indent=0, sort_keys=True)
        if len(hist) >= 6:
            result.append({"id": iid, "name": name, "country": country, "importance": imp, "unit": unit,
                           "history": hist, "next": nxt, "approxTime": how == "boj"})

    with open(CACHE_FILE, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False, indent=0, sort_keys=True)
    if len(result) < 3:
        log("too few indicators, not writing", len(result))
        sys.exit(1)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"updated": now.astimezone(JST).isoformat(), "indicators": result}, f, ensure_ascii=False)
    log("wrote", OUT, [r["id"] for r in result])


if __name__ == "__main__":
    main()
