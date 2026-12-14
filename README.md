# AKSHAYA — The People's AI Supercomputer

AKSHAYA is a distributed computing platform that turns voluntarily contributed idle laptops and desktops into a shared computing network for students, independent researchers, and small teams.

## Architecture

- **Frontend (`/src`)**: React + Vite + TypeScript + Tailwind CSS dashboard and landing page communicating over REST (`/api/*`) and live WebSockets (`/ws/events`).
- **Backend (`/backend`)**: Modular Python + FastAPI + Uvicorn coordinator with SQLite persistence (`backend/data/akshaya.db`), resource-aware scheduling, lease expiration and retry recovery, result validation/aggregation, and persistent **COMPUTE CREDITS**.
- **Worker Agent (`/worker/agent.py`)**: Independent Python worker using `psutil` for CPU/RAM telemetry, periodic heartbeats, task leasing, and execution of vetted deterministic/Monte Carlo workloads.

## Supported Vetted Workloads

Workers strictly execute predefined, bounded computational kernels (no arbitrary user code):
1. `monte_carlo_pi` — Distributed Monte Carlo Pi estimation
2. `monte_carlo_option_pricing` — European Call Option Geometric Brownian Motion simulation
3. `monte_carlo_integration` — Stochastic quadrature over `[a, b]`
4. `prime_range_sieve` — Partitioned prime counting and maximum prime discovery
5. `matrix_benchmark` — Dense matrix multiply-accumulate Frobenius norm benchmark

## Running Locally

### 1. Python Backend & Worker Environment
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt -r worker/requirements.txt
```

### 2. Start Coordinator & Frontend
```bash
npm install
npm run dev
```
This launches the FastAPI Uvicorn coordinator on port `8001` (with an empty registry until you connect or launch workers) and the Vite frontend on port `3000` with `/api` and `/ws` proxied to FastAPI.

### 3. Connect Additional Worker Agents
```bash
.venv/bin/python worker/agent.py --coordinator http://127.0.0.1:8001 --name "My-Laptop" --contributor "Your Name"
```
