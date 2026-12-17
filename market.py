"""Yahoo Finance (yfinance) аркылуу АКШ акцияларынын маалыматы. Бардык функциялар синхрондуу —
боттон asyncio.to_thread() аркылуу чакырылат."""
from __future__ import annotations

import logging
import time
from datetime import date

import pandas as pd
import yfinance as yf

log = logging.getLogger(__name__)
_cache: dict[tuple, tuple[float, object]] = {}
TTL = 600  # 10 мүнөт


def _cached(key: tuple, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < TTL:
        return hit[1]
    val = fn()
    _cache[key] = (time.time(), val)
    return val


class NotFound(Exception):
    pass


def quote(ticker: str) -> dict:
    def load():
        t = yf.Ticker(ticker)
        hist = t.history(period="5d", auto_adjust=False)
        if hist.empty:
            raise NotFound(ticker)
        try:
            info = t.info or {}
        except Exception:
            info = {}
        fi = t.fast_info
        price = float(fi.get("lastPrice") or hist["Close"].iloc[-1])
        # fast_info["previousClose"] соодадан кийинки (after-hours) бааны берет — расмий жабылуу керек
        prev = (info.get("regularMarketPreviousClose") or fi.get("regularMarketPreviousClose")
                or (hist["Close"].iloc[-2] if len(hist) > 1 else price))
        return {
            "ticker": ticker,
            "name": info.get("longName") or info.get("shortName") or ticker,
            "price": price,
            "change_pct": (price / float(prev) - 1) * 100 if prev else 0.0,
            "sector": info.get("sector"),
            "industry": info.get("industry"),
            "market_cap": info.get("marketCap") or fi.get("marketCap"),
            "pe": info.get("trailingPE"),
            "low52": info.get("fiftyTwoWeekLow") or fi.get("yearLow"),
            "high52": info.get("fiftyTwoWeekHigh") or fi.get("yearHigh"),
            # dividendYield'дин форматы yfinance версиясына жараша өзгөрөт — өзүбүз эсептейбиз
            "dividend_yield": (info["dividendRate"] / price * 100) if info.get("dividendRate") else None,
            "exchange": info.get("exchange") or "",
            "quote_type": info.get("quoteType") or "",
        }
    return _cached(("quote", ticker), load)


def daily_closes(ticker: str, start: date) -> pd.Series:
    """Дивиденддер жана бөлүнүүлөр эске алынган (adjusted) күндүк жабылуу баалары."""
    def load():
        h = yf.Ticker(ticker).history(start=start.isoformat(), auto_adjust=True)
        if h.empty:
            raise NotFound(ticker)
        s = h["Close"].dropna()
        s.index = s.index.tz_localize(None).date
        return s
    return _cached(("closes", ticker, start), load)


def price_on_or_after(closes: pd.Series, d: date) -> tuple[date, float]:
    for idx, val in closes.items():
        if idx >= d:
            return idx, float(val)
    raise NotFound(f"{d} күнүнөн кийин баа жок")


def monthly_first_closes(closes: pd.Series) -> list[tuple[date, float]]:
    """Ар бир айдын биринчи соода күнүнүн баасы."""
    out: list[tuple[date, float]] = []
    seen = set()
    for idx, val in closes.items():
        key = (idx.year, idx.month)
        if key not in seen:
            seen.add(key)
            out.append((idx, float(val)))
    return out


def years_ago(n: int) -> date:
    today = date.today()
    try:
        return today.replace(year=today.year - n)
    except ValueError:  # 29-февраль
        return today.replace(year=today.year - n, day=28)


def tradingview_url(q: dict) -> str:
    ex = {"NMS": "NASDAQ", "NGM": "NASDAQ", "NCM": "NASDAQ", "NYQ": "NYSE", "ASE": "AMEX",
          "PCX": "AMEX", "BTS": "CBOE"}.get(q.get("exchange", ""), "")
    sym = q["ticker"].replace("-", ".")
    return f"https://www.tradingview.com/chart/?symbol={ex + ':' if ex else ''}{sym}"
