"""データ取得元に GitHub Actions から届くか確かめる（一時的な調査用）"""
import lzma, struct, urllib.request

UA = {"User-Agent": "Mozilla/5.0 (scalpnote data bot)"}

def get(url):
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=30) as r:
            b = r.read()
            print("OK ", r.status, len(b), url)
            return b
    except Exception as e:
        print("ERR", url, e)
        return None

b = get("https://datafeed.dukascopy.com/datafeed/USDJPY/2025/08/05/BID_candles_min_1.bi5")  # 2025-09-05 (NFP, 12:30 UTC)
if b:
    raw = lzma.decompress(b)
    print("records", len(raw) // 24)
    for i in range(12 * 60 + 28, 12 * 60 + 33):
        print(struct.unpack(">5if", raw[i * 24:(i + 1) * 24]))
for u in [
    "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
    "https://nfs.faireconomy.media/ff_calendar_nextweek.json",
    "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
    "https://alfred.stlouisfed.org/series?seid=PAYEMS",
    "https://fred.stlouisfed.org/graph/fredgraph.csv?id=PAYEMS",
    "https://www.bls.gov/schedule/news_release/empsit.htm",
    "https://www.boj.or.jp/mopo/mpmsche_minu/index.htm",
]:
    b = get(u)
    if b:
        print(b[:300])
