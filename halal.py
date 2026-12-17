"""☪️ Халал текшерүү — AAOIFI №21 шариат стандартынын финансылык чектери, Yahoo Finance маалыматы менен.

Эрежелер:
  1. Тармак: тыюу салынган иш (пайыздуу банк/камсыздандыруу, алкоголь, тамеки, кумар, ж.б.) — жок
  2. Карыз / рыноктук баа < 30%
  3. (Накталай акча + кыска мөөнөттүү салымдар) / рыноктук баа < 30%
  4. Пайыздык киреше / жалпы киреше < 5%  (халал эмес кирешенин эң чоң бөлүгү)

Бул автоматтык эсеп — фатва эмес. Рыноктук баа бүгүнкү, отчеттор акыркы жылдык.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

DEBT_MAX = 30.0
CASH_MAX = 30.0
INCOME_MAX = 5.0

# Yahoo'нун "industry" аталыштары (кичине тамга менен салыштырылат)
HARAM_INDUSTRIES = {
    "banks - diversified": "пайыздуу банк иши",
    "banks - regional": "пайыздуу банк иши",
    "credit services": "пайыздуу насыя",
    "mortgage finance": "ипотекалык насыя (пайыз)",
    "insurance - life": "кадимки камсыздандыруу",
    "insurance - property & casualty": "кадимки камсыздандыруу",
    "insurance - diversified": "кадимки камсыздандыруу",
    "insurance - reinsurance": "кадимки камсыздандыруу",
    "insurance - specialty": "кадимки камсыздандыруу",
    "insurance brokers": "кадимки камсыздандыруу",
    "financial conglomerates": "пайыздуу каржы иши",
    "reit - mortgage": "ипотекалык насыя (пайыз)",
    "beverages - brewers": "алкоголь",
    "beverages - wineries & distilleries": "алкоголь",
    "tobacco": "тамеки",
    "gambling": "кумар оюндары",
    "resorts & casinos": "казино",
}
DOUBTFUL_INDUSTRIES = {
    "aerospace & defense": "курал-жарак өндүрүшү болушу мүмкүн",
    "capital markets": "пайыздуу каржы кызматы болушу мүмкүн",
    "asset management": "пайыздуу каржы кызматы болушу мүмкүн",
    "financial data & stock exchanges": "каржы кызматы",
    "entertainment": "мазмунуна жараша",
    "restaurants": "менюсуна жараша (чочко эти, алкоголь)",
    "lodging": "алкоголь сатылышы мүмкүн",
}
# Шариат стандартына ылайык чыгарылган фонддор (ETF)
HALAL_ETFS = {"SPUS", "HLAL", "SPSK", "SPRE", "SPTE", "SPWO", "UMMA", "ISDU", "ISUS", "ISWD"}

HALAL, NOT_HALAL, DOUBTFUL, ETF_HALAL, ETF_UNKNOWN = "halal", "not_halal", "doubtful", "etf_halal", "etf_unknown"


@dataclass
class Ratio:
    name: str
    value: float | None  # пайыз
    limit: float

    @property
    def ok(self) -> bool | None:
        return None if self.value is None else self.value < self.limit


@dataclass
class HalalResult:
    ticker: str
    status: str
    industry: str | None = None
    industry_note: str | None = None
    ratios: list[Ratio] = field(default_factory=list)
    reasons: list[str] = field(default_factory=list)


def _pct(num, den) -> float | None:
    try:
        num, den = float(num), float(den)
    except (TypeError, ValueError):
        return None
    if math.isnan(num) or math.isnan(den) or den <= 0:
        return None
    return abs(num) / den * 100


def evaluate(ticker: str, quote_type: str | None, industry: str | None, market_cap: float | None,
             total_debt: float | None, total_cash: float | None, interest_income: float | None,
             revenue: float | None) -> HalalResult:
    t = ticker.upper()
    if (quote_type or "").upper() == "ETF":
        return HalalResult(t, ETF_HALAL if t in HALAL_ETFS else ETF_UNKNOWN)

    ind = (industry or "").strip().lower()
    res = HalalResult(t, HALAL, industry=industry)
    res.ratios = [
        Ratio("Карыз / рыноктук баа", _pct(total_debt, market_cap), DEBT_MAX),
        Ratio("Накталай акча + салымдар / рыноктук баа", _pct(total_cash, market_cap), CASH_MAX),
        Ratio("Пайыздык киреше / жалпы киреше", _pct(interest_income, revenue), INCOME_MAX),
    ]
    if ind in HARAM_INDUSTRIES:
        res.industry_note = HARAM_INDUSTRIES[ind]
        res.status = NOT_HALAL
        res.reasons.append(f"Негизги иши: {res.industry_note}")
    elif ind in DOUBTFUL_INDUSTRIES:
        res.industry_note = DOUBTFUL_INDUSTRIES[ind]
        res.status = DOUBTFUL
        res.reasons.append(f"Тармагы текшерүүнү талап кылат: {res.industry_note}")

    failed = [r for r in res.ratios if r.ok is False]
    missing = [r for r in res.ratios if r.ok is None]
    if failed:
        res.status = NOT_HALAL
        res.reasons += [f"{r.name}: {r.value:.1f}% (чек {r.limit:.0f}%)" for r in failed]
    # Пайыздык киреше отчетто көрсөтүлбөсө — көбүнчө ал өтө аз дегенди билдирет, бүтүмгө тоскоол эмес.
    # Карыз же накталай акча жок болсо — бүтүм чыгарууга болбойт.
    if res.status == HALAL and any(r is not res.ratios[2] for r in missing):
        res.status = DOUBTFUL
        res.reasons.append("Отчеттордо маалымат жетишсиз")
    return res


def _first_value(df, names: list[str]) -> float | None:
    if df is None or getattr(df, "empty", True):
        return None
    for n in names:
        if n in df.index:
            for v in df.loc[n].tolist():  # жаңысынан эскисине
                try:
                    f = float(v)
                except (TypeError, ValueError):
                    continue
                if not math.isnan(f):
                    return f
    return None


def fetch(ticker: str) -> HalalResult:
    """Yahoo'дон маалымат алып, баалайт (синхрондуу — asyncio.to_thread аркылуу чакырыңыз)."""
    return fetch_with_info(ticker)[0]


def fetch_with_info(ticker: str) -> tuple[HalalResult, dict]:
    """fetch() сыяктуу, бирок Yahoo'нун info сөздүгүн да кайтарат (скринер аты/капитализацияны алат)."""
    import yfinance as yf

    from market import NotFound

    t = yf.Ticker(ticker)
    try:
        info = t.info or {}
    except Exception:
        info = {}
    if not info.get("quoteType") and t.history(period="5d").empty:
        raise NotFound(ticker)
    try:
        inc = t.income_stmt
    except Exception:
        inc = None
    interest = _first_value(inc, ["Interest Income", "Interest Income Non Operating"])
    revenue = info.get("totalRevenue") or _first_value(inc, ["Total Revenue"])
    mcap = info.get("marketCap")
    if not mcap:
        try:
            mcap = t.fast_info.get("marketCap")
        except Exception:
            mcap = None
    res = evaluate(ticker, info.get("quoteType"), info.get("industry"), mcap,
                   info.get("totalDebt"), info.get("totalCash"), interest, revenue)
    info = dict(info, marketCap=mcap)
    return res, info
