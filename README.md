# Sahayak

Voice-first assistant for ASHA community health workers in India. Built as a prototype for the India Runs on Voice hackathon.

ASHA workers visit homes all day and then spend hours on paperwork. Sahayak lets them speak a visit note in English, Hindi or Kannada. It pulls out the key details (patient, symptoms, BP, iron tablets, vaccines), runs them through a fixed set of risk rules, reads the result back for confirmation, and raises an alert for the supervisor if the case is high risk.

It runs without any API key. An AI model can be plugged in optionally.

## Setup

You need Python 3.10+ and Node 18+.

**Backend**
```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Frontend** (in a second terminal)
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Voice input needs Chrome or Edge; typing works in any browser.

**Docker alternative**
```bash
docker compose up --build
```
Then open http://localhost:3000.

**Tests**
```bash
cd backend
pytest
```

## How it works

1. The worker speaks or types a visit note.
2. The backend extracts structured fields from the text.
3. The risk engine checks them against the rules below.
4. The app reads the summary back. The worker can confirm or correct it.
5. On confirm, the visit is saved. Red cases create a supervisor alert.

### Risk rules

| Level | Triggers |
|---|---|
| Red | High BP with swelling in pregnancy; bleeding in pregnancy; baby moving less; fever in a newborn (under 28 days); BP 160/110 or higher in pregnancy |
| Amber | Iron tablets missed for 2+ weeks; vaccine due; high BP on its own or in an elderly patient; fever or bleeding outside pregnancy |
| Green | None of the above |

Next visit is suggested in 1, 3 or 14 days for red, amber and green respectively. The rules live in `backend/app/services/risk.py`.

## Project layout

```
backend/    FastAPI app: routers/, services/ (extractor, risk, narration, i18n), models/, tests/
frontend/   React + Vite: pages/, components/, hooks/, api/
docs/       Notes and screenshots
```

API docs are available at http://localhost:8000/docs when the backend is running.

## Configuration

Copy `.env.example` to `.env` to enable an AI model:

```
AI_API_KEY=
AI_PROVIDER=anthropic
```

Leave it empty to use the rule-based engine.

## Limitations

- Data is kept in memory with a local JSON file, not a database.
- The seed visit history is made up for demo purposes.
- Tamil and Telugu fall back to English.
- This is a prototype, not a medical device. The rules are simplified.