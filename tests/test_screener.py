import json
import os
import time

import halal
import screener


def _res(**kw):
    base = dict(ticker="AAA", quote_type="EQUITY", industry="Software - Infrastructure", market_cap=1000,
                total_debt=100, total_cash=50, interest_income=1, revenue=100)
    base.update(kw)
    return halal.evaluate(base.pop("ticker"), **base)


def test_to_item_maps_status_and_ratios():
    row = {"t": "AAA", "name": "Aaa Inc", "sector": "Information Technology"}
    item = screener.to_item(row, _res(), {"marketCap": 1000})
    assert item["status"] == "halal"
    assert [r["value"] for r in item["ratios"]] == [10.0, 5.0, 1.0]
    assert item["mcap"] == 1000

    bad = screener.to_item(row, _res(total_debt=500), {})
    assert bad["status"] == "haram" and bad["reasons"]


def test_run_writes_sorted_json(tmp_path, monkeypatch):
    rows = [{"t": "B", "name": "B", "sector": "Energy"}, {"t": "A", "name": "A", "sector": "Energy"},
            {"t": "C", "name": "C", "sector": "Financials"}]
    monkeypatch.setattr(screener, "load_list", lambda: rows)
    caps = {"A": 5, "B": 9, "C": 1}
    monkeypatch.setattr(screener.halal, "fetch_with_info",
                        lambda t: (_res(ticker=t), {"marketCap": caps[t]}))
    out = tmp_path / "data.json"
    screener.run(out=out)
    d = json.loads(out.read_text("utf-8"))
    assert d["count"] == 3 and not d["failed"]
    assert [x["t"] for x in d["items"]] == ["B", "A", "C"]  # сектор, анан капитализация боюнча


def test_run_keeps_old_data_when_yahoo_blocks(tmp_path, monkeypatch):
    rows = [{"t": f"T{i}", "name": "x", "sector": "Energy"} for i in range(10)]
    monkeypatch.setattr(screener, "load_list", lambda: rows)
    monkeypatch.setattr(screener, "check_one", lambda r: None if r["t"] != "T0" else
                        screener.to_item(r, _res(ticker="T0"), {}))
    monkeypatch.setattr(screener.time, "sleep", lambda s: None)
    out = tmp_path / "data.json"
    out.write_text('{"old": true}', "utf-8")
    import pytest
    with pytest.raises(RuntimeError):
        screener.run(out=out)
    assert json.loads(out.read_text("utf-8")) == {"old": True}


def test_is_stale(tmp_path):
    p = tmp_path / "d.json"
    assert screener.is_stale(p)
    p.write_text("{}")
    assert not screener.is_stale(p)
    old = time.time() - 25 * 3600
    os.utime(p, (old, old))
    assert screener.is_stale(p)
