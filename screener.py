"""Халал скринер: S&P 500 компанияларын AAOIFI эрежеси менен текшерип, docs/data.json'го жазат.

Иштетүү:  python screener.py           (бардыгы, ~3-5 мүнөт)
          python screener.py AAPL MSFT (бир нечеси, текшерүү үчүн → data/screener_test.json)
Күн сайын GitHub Actions иштетет (.github/workflows/screener.yml).
"""
from __future__ import annotations

import csv
import io
import json
import logging
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

import halal

log = logging.getLogger(__name__)

HERE = Path(__file__).parent
OUT = HERE / "docs" / "data.json"
MIN_OK_SHARE = 0.8      # мындан аз компания текшерилсе — эски data.json калат (Yahoo бөгөттөсө бош файл жазылбайт)
LIST_CACHE = HERE / "data" / "sp500.csv"
LIST_URL = "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv"
MAX_AGE_H = 20          # data.json мындан эски болсо — кайра эсептелет
WORKERS = 4             # Yahoo суроо-талаптарды чектебеши үчүн аз
STATUS = {halal.HALAL: "halal", halal.DOUBTFUL: "doubt", halal.NOT_HALAL: "haram"}


def load_list() -> list[dict]:
    """S&P 500 тизмеси (Symbol, Security, GICS Sector). Тармак жок болсо — мурунку көчүрмө."""
    try:
        raw = urllib.request.urlopen(urllib.request.Request(LIST_URL, headers={"User-Agent": "Mozilla/5.0"}),
                                     timeout=30).read().decode("utf-8")
        LIST_CACHE.parent.mkdir(exist_ok=True)
        LIST_CACHE.write_text(raw, "utf-8")
    except Exception:
        log.warning("S&P 500 тизмесин жүктөй албадым, мурунку көчүрмө колдонулат")
        raw = LIST_CACHE.read_text("utf-8")
    return [{"t": r["Symbol"].strip().replace(".", "-"), "name": r["Security"].strip(), "sector": r["GICS Sector"].strip()}
            for r in csv.DictReader(io.StringIO(raw))]


def _num(v, nd=2):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return None if f != f else round(f, nd)  # NaN → None


def to_item(row: dict, res: halal.HalalResult, info: dict) -> dict:
    """Ботко окшош акция карточкасы + халал эсеби. Баалар — скринер иштеген учурдагы (күнүнө бир жолу)."""
    price = _num(info.get("currentPrice") or info.get("regularMarketPrice"))
    prev = _num(info.get("regularMarketPreviousClose"))  # расмий жабылуу (after-hours эмес)
    div_rate = _num(info.get("dividendRate"), 4)
    from market import tradingview_url
    return {
        "t": row["t"],
        "name": info.get("longName") or row["name"],
        "sector": row["sector"],
        "status": STATUS.get(res.status, "doubt"),
        "mcap": info.get("marketCap"),
        "price": price,
        "chg": _num((price / prev - 1) * 100) if price and prev else None,
        "pe": _num(info.get("trailingPE"), 1) if (_num(info.get("trailingPE")) or 0) > 0 else None,
        "low52": _num(info.get("fiftyTwoWeekLow")),
        "high52": _num(info.get("fiftyTwoWeekHigh")),
        "div": _num(div_rate / price * 100) if div_rate and price else None,
        "tv": tradingview_url({"ticker": row["t"], "exchange": info.get("exchange", "")}),
        "industry": res.industry,
        "note": res.industry_note,
        "ratios": [{"name": r.name, "value": None if r.value is None else round(r.value, 2), "limit": r.limit}
                   for r in res.ratios],
        "reasons": res.reasons,
    }


def check_one(row: dict) -> dict | None:
    for attempt in range(3):
        try:
            res, info = halal.fetch_with_info(row["t"])
            return to_item(row, res, info)
        except Exception as e:
            log.info("%s: %s (аракет %d)", row["t"], type(e).__name__, attempt + 1)
            time.sleep(3 * (attempt + 1))
    return None


def run(tickers: list[str] | None = None, out: Path = OUT) -> dict:
    rows = load_list()
    if tickers:
        want = {t.upper() for t in tickers}
        rows = [r for r in rows if r["t"] in want] or [{"t": t, "name": t, "sector": "Unknown"} for t in want]
    started = time.time()
    items, failed_rows = [], []
    # Жылытуу: Yahoo сессиясы (cookie/crumb) бир агымда түзүлсүн — болбосо башкы ~30 тикер бош кайтат
    if rows:
        first = check_one(rows[0])
        (items.append(first) if first else failed_rows.append(rows[0]))
    with ThreadPoolExecutor(WORKERS) as ex:
        futs = {ex.submit(check_one, r): r for r in rows[1:]}
        for i, f in enumerate(as_completed(futs), 2):
            item = f.result()
            (items.append(item) if item else failed_rows.append(futs[f]))
            if i % 50 == 0:
                log.info("Скринер: %d / %d", i, len(rows))
    # Экинчи айлампа: ката болгондорду бирден, акырындап кайра текшерүү
    failed = []
    for r in failed_rows:
        time.sleep(2)
        item = check_one(r)
        (items.append(item) if item else failed.append(r["t"]))
    if failed_rows:
        log.info("Экинчи айлампа: %d / %d калыбына келди", len(failed_rows) - len(failed), len(failed_rows))
    if not tickers and len(items) < MIN_OK_SHARE * len(rows):
        raise RuntimeError(f"Өтө көп ката: {len(items)} / {len(rows)} гана текшерилди — data.json өзгөртүлгөн жок")
    items.sort(key=lambda x: (x["sector"], -(x["mcap"] or 0)))
    data = {
        "updated": datetime.now(timezone.utc).isoformat(timespec="minutes"),
        "method": "AAOIFI №21: карыз < 30%, накталай акча + салымдар < 30% (рыноктук баадан), "
                  "пайыздык киреше < 5% (жалпы кирешеден), тыюу салынган тармак жок. Маалымат: Yahoo Finance.",
        "count": len(items),
        "failed": failed,
        "items": items,
    }
    out.parent.mkdir(exist_ok=True)
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
    tmp.replace(out)  # жарым-жартылай жазылган файл эч качан көрүнбөйт
    log.info("Скринер бүттү: %d компания, %d ката, %.0f сек.", len(items), len(failed), time.time() - started)
    return data


def is_stale(out: Path = OUT) -> bool:
    return not out.exists() or time.time() - out.stat().st_mtime > MAX_AGE_H * 3600


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("yfinance").setLevel(logging.CRITICAL)
    args = sys.argv[1:]
    try:
        d = run(args or None, out=OUT if not args else HERE / "data" / "screener_test.json")
    except RuntimeError as e:
        log.error("%s", e)
        sys.exit(1)
    c = {s: sum(1 for x in d["items"] if x["status"] == s) for s in ("halal", "doubt", "haram")}
    print(f"{d['count']} компания: {c}, ката: {d['failed']}")
