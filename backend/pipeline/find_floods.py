"""Look for new flood reports in the news and list them in data/flood-candidates.csv for a person to check.

Nothing goes into data/events.csv by itself: a headline can be wrong, late or about another district, and the model
learns from that file. Read the article, then add a row to data/events.csv by hand.

    python -m backend.pipeline.find_floods
"""
import csv
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

from .config import DATA

FEEDS = [
    "https://news.google.com/rss/search?q=Chitral+(flood+OR+GLOF+OR+cloudburst)+when:14d&hl=en-PK&gl=PK&ceid=PK:en",
    "https://chitraltoday.net/feed/",
]
FILE = DATA / "flood-candidates.csv"
COLUMNS = ["published", "places", "title", "link"]
FLOOD = re.compile(r"\b(flood\w*|glof|outburst|cloudburst|deluge|inundat\w*)\b", re.I)
# spellings seen in reports, and the name used in data/events.csv
PLACES = {
    "Bumburet": r"bumb[ou]ret|bamburet|kalash", "Rumbur": r"rumb[ou]r|kalash", "Birir": r"bir+ir|kalash", "Reshun": r"reshun",
    "Mastuj": r"mastuj|laspur|harchin|sonoghur", "Yarkhun": r"yarkh?[ou]+n|brep|broghil", "Torkhow": r"tork?h?ow|rech\b|shagram|terich|tirich|mulkhow",
    "Golain": r"gol[ae]i?n", "Booni": r"boo?ni", "Lotkoh": r"lotkoh|garam chashma|arkari", "Drosh": r"drosh|ayun|broze?", "ShishiKoh": r"shishi|madaklasht",
}


def read(xml: bytes) -> list[dict]:
    """Items of one feed that mention a flood in Chitral."""
    found = []
    for item in ET.fromstring(xml).iter("item"):
        title, link = (item.findtext(k, "").strip() for k in ("title", "link"))
        text = f"{title} {re.sub('<[^>]+>', ' ', item.findtext('description', ''))}"
        places = [name for name, pattern in PLACES.items() if re.search(pattern, text, re.I)]
        if link and FLOOD.search(text) and (places or re.search("chitral", text, re.I)):
            day = parsedate_to_datetime(item.findtext("pubDate")).date().isoformat()
            found.append({"published": day, "places": " ".join(places), "title": title, "link": link})
    return found


def main() -> None:
    rows = list(csv.DictReader(FILE.open(encoding="utf-8"))) if FILE.exists() else []
    known, failed = {r["link"] for r in rows}, 0
    for url in FEEDS:
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "flood-report-reader/1.0"})
            items = read(urllib.request.urlopen(request, timeout=30).read())
        except (OSError, ET.ParseError) as error:
            failed += 1
            print(f"{url.split('/')[2]} could not be read: {error}", file=sys.stderr)
            continue
        new = [i for i in items if i["link"] not in known]
        known.update(i["link"] for i in new)
        rows += new
        print(f"{url.split('/')[2]}: {len(new)} new")
    if failed == len(FEEDS):
        sys.exit("No feed could be read.")
    rows.sort(key=lambda r: r["published"], reverse=True)
    with FILE.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, COLUMNS)
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    main()
