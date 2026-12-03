"""データ取得元の調査（一時的）"""
import gzip, lzma, re, struct, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}
def get(url, t=60):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=t) as r:
            b = r.read(); print("OK ", r.status, len(b), url); return b
    except Exception as e:
        print("ERR", url, e); return None
b = get("https://datafeed.dukascopy.com/datafeed/USDJPY/2025/08/05/BID_candles_min_1.bi5", 90)
if b:
    raw = lzma.decompress(b); print([struct.unpack(">5if", raw[i*24:(i+1)*24]) for i in (749, 750, 751)])
b = get("https://candledata.fxcorporate.com/m1/USDJPY/2025/36.csv.gz")
if b: print(gzip.decompress(b)[:400])
b = get("https://query1.finance.yahoo.com/v8/finance/chart/JPY=X?interval=1m&range=5d")
if b: print(b[:300])
b = get("https://alfred.stlouisfed.org/series?seid=PAYEMS")
if b:
    s = b.decode("utf-8", "replace")
    i = s.lower().find("vintage"); print(s[i-200:i+1500])
    print(re.findall(r"\d{4}-\d{2}-\d{2}", s)[:40])
b = get("https://www.bls.gov/schedule/news_release/empsit.htm")
if b:
    s = b.decode("utf-8", "replace"); i = s.find("<table"); print(s[i:i+1500])
b = get("https://www.bls.gov/schedule/news_release/cpi.htm")
