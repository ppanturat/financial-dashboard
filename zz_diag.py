import json, traceback
import yfinance as yf
from fastapi.testclient import TestClient
from api.index import app
from backend import quant
c = TestClient(app)
for t in ["AAPL", "NVDA", "MSFT", "KO", "TSLA"]:
    print("=====", t)
    d = c.get(f"/api/data/{t}?timeframe=1M").json()
    print("metrics?", d.get("metrics") is not None, "chart", len(d.get("chart", [])), "desc", d.get("description", "")[:40])
    for k in ["altman_inputs", "piotroski_inputs", "beneish_inputs"]:
        print(k, json.dumps(d.get(k))[:300])
    tech = c.get(f"/api/technicals/{t}").json()
    print("tech rows", len(tech["dates"]), tech["dates"][-3:], tech["closes"][-3:], tech["volumes"][-3:])
    try:
        s = yf.Ticker(t)
        for name in ["balance_sheet", "financials", "cashflow"]:
            df = getattr(s, name)
            print(name, None if df is None else df.shape, list(df.columns)[:5] if df is not None else None)
            if df is not None and not df.empty:
                print("  rows:", sorted(df.index.tolist())[:200])
                print("  head:\n", df.iloc[:, :3].head(3).to_string())
    except Exception:
        traceback.print_exc()
