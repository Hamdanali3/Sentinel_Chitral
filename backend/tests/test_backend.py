"""python -m unittest backend.tests.test_backend"""
import json
import unittest

from fastapi.testclient import TestClient

from backend.main import app
from backend.pipeline.config import ROOT
from backend.pipeline.find_floods import read
from backend.pipeline.train import load

client = TestClient(app)


def body(valley="Torkhow", until="2024-07-31", days=30):
    w = load(valley).loc[:until].tail(days)
    return {"valley": valley, "days": [{"date": str(i.date()), "rain_mm": r.rain_mm, "temp_mean_c": r.temp_mean_c} for i, r in w.iterrows()]}


class Service(unittest.TestCase):
    def test_same_numbers_as_the_website(self):
        for case in json.loads((ROOT / "tests" / "engine-fixture.json").read_text())[::7]:
            result = client.post("/predict", json=body(case["valley"], case["date"])).json()
            self.assertEqual(result[-1]["date"], case["date"])
            self.assertAlmostEqual(result[-1]["chance"], case["chance"], places=6)

    def test_other_weather_gives_another_result(self):
        dry, wet = body(), body()
        for d in dry["days"]:
            d["rain_mm"] = 0
        a, b = (client.post("/predict", json=x).json()[0]["chance"] for x in (dry, wet))
        self.assertLess(a, b)
        self.assertEqual(b, client.post("/predict", json=wet).json()[0]["chance"])

    def test_bad_input_is_refused(self):
        gap = body(days=40)
        del gap["days"][20]
        self.assertEqual(client.post("/predict", json=gap).status_code, 422)
        self.assertEqual(client.post("/predict", json=body(days=29)).status_code, 422)
        self.assertEqual(client.post("/predict", json=body() | {"valley": "Swat"}).status_code, 404)


class Reports(unittest.TestCase):
    def test_keeps_chitral_floods_only(self):
        item = "<item><title>{}</title><link>https://example.org/{}</link><description>{}</description><pubDate>Mon, 03 Aug 2026 10:00:00 +0500</pubDate></item>"
        feed = "<rss><channel>" + "".join([
            item.format("Flash flood hits Reshun and Brep", 1, "Upper Chitral"), item.format("Flood in Swat", 2, "Mingora"),
            item.format("Polo festival in Chitral", 3, "Shandur"), item.format("GLOF alert", 4, "&lt;b&gt;Golen&lt;/b&gt; valley in Chitral"),
        ]) + "</channel></rss>"
        self.assertEqual([(r["link"][-1], r["places"], r["published"]) for r in read(feed.encode())], [("1", "Reshun Yarkhun", "2026-08-03"), ("4", "Golain", "2026-08-03")])


if __name__ == "__main__":
    unittest.main()
