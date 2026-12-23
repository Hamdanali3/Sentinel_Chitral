# Sentinel Chitral

Daily flood risk for eight valleys in Chitral, Pakistan: Bumburet, Rumbur, Birir, Reshun, Mastuj, Yarkhun, Torkhow and
Golain. The site shows a level for today and the days ahead, a sourced record of floods since 2000, high lakes measured
from satellite images, and an honest account of how well the model does.

It is not an official warning service.

## Run it

```bash
npm install
npm run dev
```

No keys are needed to see the site. `.env.example` lists what to add for alerts, operator sign-in and the assistant.

| Command | What it does |
| --- | --- |
| `npm run build` | Build for production |
| `npm run test:unit` | Check the model and the data |
| `npm test` | Those checks and the browser tests (build first) |
| `python -m unittest backend.tests.test_backend` | Check the Python service |

## How the risk is worked out

1. `backend/pipeline/fetch_weather.py` downloads daily rain and temperature since 2000 (ERA5 and ERA5-Land).
2. `data/events.csv` holds the recorded floods, each with a source.
3. `backend/pipeline/train.py` trains a logistic regression on the oldest 80% of days and tests it on the newest 20%.
   It writes `data/model.json` and `data/metrics.json`.
4. `lib/engine.ts` runs the same model on the website. `tests/engine.test.ts` checks that both give the same numbers.
5. `lib/live.ts` reads the current ECMWF forecast from Open-Meteo. If that fails, it uses the last forecast saved in
   `data/live.json`. If that no longer covers today, the site says the level is not available.

Test result, 28 July 2023 to 17 December 2026, 25 floods: ranking score (ROC AUC) 0.908 over the year and 0.704 within
June to August. Watch or higher was shown on 22 of the 25 flood days, and also on two thirds of calm summer days. The
Accuracy page has all the figures and the limits.

## Keeping the data fresh

`.github/workflows/refresh-data.yml` runs every morning. It fetches new weather and the forecast, runs the checks and
commits the result. It also lists news reports in `data/flood-candidates.csv`. Read those and add real floods to
`data/events.csv` by hand.

To train again, for example after a summer with new floods:

```bash
pip install -r backend/pipeline/requirements.txt
python -m backend.pipeline.train
python -m backend.tests.make_fixture
```

`fetch_lakes.py` (once a year, after September) and `terrain.py` explain at the top which files they need.

## Assistant

The question button calls `/api/assistant/chat`. It tries the n8n agent, then Groq, then answers directly from the data.
The agent and the site read the same facts from `/api/facts`, for example
`/api/facts?topic=valley&valley=Golain`.

To connect the n8n agent: in n8n, create a Header Auth credential, add an API channel to the agent with that credential,
and publish the agent. Then set `N8N_AGENT_URL` and `N8N_AGENT_KEY`.

## Alerts

Alerts are web notifications through Firebase Cloud Messaging. The Firebase project needs Authentication (email and
password), Firestore and Cloud Messaging. Firestore collections:

- `admins/{uid}`: one empty document for each operator allowed to send alerts
- `subscriptions/{token}`: devices and the valleys they chose
- `alertLogs/{id}`: alerts sent
- `automaticAlerts/{valley-date}`: days already announced by the automatic check

Only the server reads and writes these, so the Firestore rules can refuse all access from browsers.

With `CRON_SECRET` set, `/api/cron/alerts` runs once a day (`vercel.json`) and alerts a valley when the forecast
puts it at Danger today or tomorrow. It uses the live forecast, or the saved one when the live service refuses. It sends
nothing on a forecast more than 36 hours old.

## Python service

`backend/main.py` offers the same model to other programs. The website does not need it.

```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --port 8000
```

## Data credits

HMAGLOFDB (CC BY 4.0), Open-Meteo (CC BY 4.0), Copernicus Climate Change Service, Copernicus Sentinel-2 and elevation
model, JRC Global Surface Water, OpenStreetMap contributors, Esri. The About page has the full list.
