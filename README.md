# ACME Performance Hub

A full-stack **employee performance & development management platform** built for the
Citibank coding workshop. It gives managers and HR teams a single place to track
performance reviews, development plans, competencies, skill gaps, and training —
and gives employees self-service visibility into their own feedback and goals.

Built with:

- **Frontend:** React 19 + Vite, Material UI, React Router, React Responsive, Recharts, Axios
- **Backend:** Python (AWS Lambda function, PostgreSQL via psycopg3, PyJWT)
- **Database:** PostgreSQL (Aurora Serverless v2 in AWS, local Postgres via `start-dev.sh`)
- **Infra:** Terraform, S3, CloudFront, Lambda Function URLs (auto-discovered from `backend/`)
- **Tooling:** pytest (backend), Vitest + Testing Library (frontend), ESLint

---

## Business problem addressed

The app answers the critical questions raised in the scenario brief:

| Question | Where it lives |
|---|---|
| Performance ratings & review history | `/reviews` + `/profile` + Dashboard KPIs |
| Critical skill gaps in key competencies | `/competencies` (top skill gaps panel, `/skill-gaps` API) |
| High-potential employees ready for promotion | Dashboard "High potentials" KPI + `promotion_ready` on reviews |
| Training & development activities completed | `/training` page + "Trainings done" KPI |
| Employees at risk of attrition | Dashboard attrition pie + `attrition_risk` on each employee |
| Performance correlation with teams | Dashboard department headcount + rating distribution |
| Skill distribution across the org | `/competencies` library + skill-gap ranking |

---

## Architecture

```
┌──────────────┐      ┌─────────────────────┐      ┌────────────┐
│  React SPA   │ ───► │  CloudFront + S3    │ ───► │  Lambda    │
│  (MUI/Vite)  │      │  (CloudFront routes │      │  (acme)    │
└──────────────┘      │  /api/acme/* → λ)   │      └─────┬──────┘
                      └─────────────────────┘            │
                                                         ▼
                                                 ┌───────────────┐
                                                 │  Aurora PG    │
                                                 └───────────────┘
```

Locally the same app runs against LocalStack + a native Postgres, via the
workshop-provided `bin/start-dev.sh` and `bin/proxy-server.js` CORS proxy.

### Layout

```
backend/acme/          # Python Lambda — entry: function.handler
  function.py          #   Router + auth middleware
  handlers.py          #   All CRUD handlers (employees, reviews, plans, …)
  db.py                #   Connection pool + idempotent schema init + seed
  auth.py              #   PBKDF2 password hashing + PyJWT tokens
  responses.py         #   JSON / HTTP helpers (CORS, status helpers)
  validators.py        #   Input validation primitives
  requirements.txt
  tests/               #   pytest suite (runs without a real DB)
frontend/src/
  App.jsx              #   React Router routes
  main.jsx             #   MUI ThemeProvider + AuthProvider + BrowserRouter
  theme.js             #   MUI theme (palette, typography, shape)
  context/AuthContext  #   JWT login/register/logout + localStorage persistence
  services/api.js      #   Axios client with token interceptor + error helper
  components/          #   Layout, ProtectedRoute, StatusChip, …
  pages/               #   Login, Register, Dashboard, Employees, Reviews,
                       #   DevelopmentPlans, Competencies, Training, Profile
  test/                #   Vitest suites + setup
```

---

## Data model (PostgreSQL)

- `users` — auth identity (email, PBKDF2 hash, role, optional `employee_id`)
- `employees` — directory (name, email, department, position, hire_date, manager_id,
  status, attrition_risk)
- `competencies` — skill library (name, category, description)
- `employee_competencies` — per-employee assessments with `current_level` & `target_level`
- `performance_reviews` — rating (1-5), period, strengths / areas / comments,
  `promotion_ready`, status
- `development_plans` — title, description, goals, target_date, progress 0-100, status
- `training_records` — training_name, provider, category, completion_date, status,
  certification, hours

Schema is **auto-created on cold start** by `db.ensure_schema()`; a seed admin and a
starter competency library are inserted on an empty database.

---

## Roles & RBAC

| Role       | Can view                                           | Can modify                                                |
|------------|----------------------------------------------------|-----------------------------------------------------------|
| `admin`    | Everyone                                           | Everything (incl. delete)                                 |
| `manager`  | Themselves + direct reports                        | Employees / reviews / competencies / training for scope   |
| `employee` | Themselves                                         | Their own development plans, training, self-assessments   |

RBAC is enforced **server-side** in every handler (scope helpers in `handlers.py`) and
mirrored in the UI (hidden buttons in `Layout`, `Employees`, `Reviews`, …).

---

## API surface

All responses are JSON. All mutating endpoints require `Authorization: Bearer <jwt>`.

| Method | Path | Description |
|---|---|---|
| `GET`    | `/health` | Liveness probe (public) |
| `POST`   | `/auth/login` | Returns `{token, user}` |
| `POST`   | `/auth/register` | Creates an employee + user, returns `{token, user, employee}` |
| `GET`    | `/auth/me` | Current user profile |
| `GET`    | `/dashboard` | KPIs + distributions for the dashboard |
| `GET`    | `/employees` | Search (`q`), filter (`department`, `status`) |
| `POST`   | `/employees` | Create |
| `GET`    | `/employees/:id` | Detail |
| `PUT`    | `/employees/:id` | Update |
| `DELETE` | `/employees/:id` | Admin only |
| `GET`    | `/employees/:id/competencies` | Assessments for an employee |
| `POST`   | `/employees/:id/competencies` | Upsert (current_level, target_level) |
| `DELETE` | `/employee-competencies/:id` | Remove a single assessment |
| `GET`    | `/competencies` | Library (search + category filter) |
| `POST`/`PUT`/`DELETE` | `/competencies[/:id]` | CRUD |
| `GET`    | `/skill-gaps` | Employees where target > current level |
| `GET`    | `/reviews` | Filter: `employee_id`, `status` |
| `POST`/`PUT`/`DELETE` | `/reviews[/:id]` | CRUD |
| `GET`    | `/development-plans` | Filter: `employee_id`, `status` |
| `POST`/`PUT`/`DELETE` | `/development-plans[/:id]` | CRUD |
| `GET`    | `/training` | Search (`q`), filter (`status`, `employee_id`) |
| `POST`/`PUT`/`DELETE` | `/training[/:id]` | CRUD |

**Status codes used:** `200` OK, `201` Created, `204` No Content, `400` validation,
`401` unauthenticated, `403` forbidden, `404` not found, `409` conflict, `500` server error.

---

## Local development

The workshop scaffolding handles most of the setup. From the repo root:

```bash
# 1) One-time setup (installs Docker, LocalStack, Postgres, Node, Python, Terraform, …)
./bin/setup-environment.sh

# 2) Configure AWS participant credentials (only needed for cloud deploys)
./bin/setup-participant.sh

# 3) Spin everything up: Postgres → LocalStack → deploy Lambda → proxy → Vite dev server
./bin/start-dev.sh
```

That gives you:

- Frontend: <http://localhost:3000>
- CORS proxy: <http://localhost:3001>
- Postgres: `localhost:5432` (user `test` / pass `test` / db `test`)
- LocalStack: <http://localhost:4566>

Seeded admin: **`admin@acme.com` / `Admin@123`**

### Running the backend by itself

```bash
cd backend/acme
pip install -r requirements.txt
export POSTGRES_HOST=localhost POSTGRES_PORT=5432 \
       POSTGRES_USER=test POSTGRES_PASS=test POSTGRES_NAME=test \
       JWT_SECRET=dev-secret
python -c "import function, json; print(json.dumps(function.handler({'rawPath':'/health','requestContext':{'http':{'method':'GET','path':'/health'}}})))"
```

### Running the frontend by itself

```bash
cd frontend
cp .env.sample .env.local           # or let start-dev.sh generate it
npm install
npm run dev
```

---

## Deployment (AWS)

```bash
# Deploy backend (Terraform applies Lambda + Aurora + IAM + S3 + CloudFront)
./bin/deploy-backend.sh aws

# Build React, upload to S3, invalidate CloudFront
./bin/deploy-frontend.sh aws

# Clean up when you're done
./bin/clean-up.sh
```

The output of `deploy-backend.sh` prints the `website_url` (CloudFront) once the stack
converges — open that URL to use the deployed app.

---

## Testing

### Backend (pytest)

```bash
cd backend/acme
pip install -r requirements.txt pytest
pytest
```

- `test_auth.py` — password hashing + JWT issue/decode round-trip
- `test_validators.py` — input validation (email, enum, int range, date, password)
- `test_responses.py` — response builders, CORS headers, body parser
- `test_function_routing.py` — OPTIONS preflight, public vs. protected routes,
  401 / 403 gating, proxy-prefix stripping, malformed JSON → 400

Tests stub `db` in `conftest.py` so they run without a real Postgres.

### Frontend (Vitest + Testing Library)

```bash
cd frontend
npm install
npm test
```

- `StatusChip.test.jsx` — label mapping / empty rendering
- `ProtectedRoute.test.jsx` — auth redirect + role gate
- `Login.test.jsx` — empty-form validation, happy path, server error surface
- `api.test.js` — `extractError` priority chain

### Manual smoke test

1. Log in with the seed admin.
2. Create a new employee (Employees → **Add employee**).
3. Create a performance review for them (Reviews → **New review**).
4. Assign competencies to yourself on **My profile**.
5. Confirm the dashboard KPIs update (headcount, avg rating, high potentials).
6. Log out and register a fresh employee — confirm you only see your own data.

---

## Self-assessment

**Implemented**

- ✅ JWT auth with bcrypt-equivalent PBKDF2, registration, login, `/auth/me`
- ✅ RBAC with admin / manager / employee roles enforced server-side
- ✅ Full CRUD on employees, competencies, reviews, development plans, training
- ✅ Skill-gap analysis + dashboard KPIs + charts (Recharts bar + pie + progress)
- ✅ Search & filter on employees, reviews, plans, training
- ✅ Responsive MUI layout with persistent drawer on desktop and mobile drawer via
  `react-responsive`
- ✅ Form validation with clear error messages on both client and server
- ✅ Correct HTTP status codes (`200`/`201`/`204`/`400`/`401`/`403`/`404`/`409`/`500`)
- ✅ CORS headers on every response (incl. preflight `OPTIONS → 204`)
- ✅ Idempotent schema creation + baseline seed on cold start
- ✅ Unit + routing tests (backend) and component + service tests (frontend)
- ✅ Works with the workshop's Terraform / LocalStack / AWS flow unchanged

**Known limitations / next steps**

- Manager → direct-report scope is inferred from `employees.manager_id`; there's no UI
  yet to re-assign direct reports in bulk.
- Email notifications (e.g. when a review is submitted) are out of scope for this MVP.
- `completion_date` required transitions (e.g. completed → must have a date) are not
  enforced — left as a validation tightening for a future iteration.
- Tests exercise handlers in isolation via a stubbed `db`; an end-to-end test against
  the real Postgres container is a natural follow-up.

**What I learned**

- The Lambda auto-discovery pattern pairs well with a **single-Lambda, internal router**
  design: one cold-start pool, one IAM role, simple deploys.
- Keeping RBAC rules on the backend and merely mirroring them in the UI avoids
  double-sourcing authorization logic.
- PBKDF2 + PyJWT keep the Lambda bundle small and avoid native-compilation headaches
  that `bcrypt` can cause on Amazon Linux.
- `react-responsive` + MUI's `Drawer` variants give you a clean mobile/desktop split
  without per-page media queries.
