import re, urllib.request, time
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}
def get(url, t=120):
    for k in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=t) as r:
                b = r.read(); print("OK ", r.status, len(b), url); return b
        except Exception as e:
            print("ERR", url, e); time.sleep(5)
for u in ["https://alfred.stlouisfed.org/series?seid=PAYEMS",
          "https://alfred.stlouisfed.org/series/downloaddata?seid=PAYEMS",
          "https://fred.stlouisfed.org/releases/calendar?rid=50&y=2025",
          "https://alfred.stlouisfed.org/release/dates?rid=50"]:
    b = get(u)
    if b:
        s = b.decode("utf-8", "replace")
        ds = re.findall(r"(?:19|20)\d{2}-\d{2}-\d{2}", s)
        print(len(ds), ds[:10], ds[-10:])
        i = s.find("2025-09-05"); print(repr(s[max(0,i-300):i+300]))
