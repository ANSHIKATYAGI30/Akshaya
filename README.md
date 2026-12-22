# AKSHAYA — The People's AI Supercomputer

**A distributed computing platform that transforms underutilised computing resources into a shared computational network, enhanced with AI-assisted task allocation.**

## Overview

AKSHAYA connects available computing resources through a central coordinator to monitor devices, manage computational workloads and recommend suitable hardware for different tasks.

Its intelligence layer combines deterministic resource evaluation with Google's Gemini API to provide contextual explanations for device recommendations.

## Features

- **Device Management:** Device registration and monitoring of CPU utilisation, available RAM, logical cores and task slots.
- **Live Synchronisation:** WebSocket-based communication for real-time coordinator events and device-state updates.
- **Workload Management:** Management of computational workloads, including Monte Carlo simulations, matrix benchmarking and prime-range sieving.
- **Smart Task Allocation:** Resource-based device filtering, suitability scoring and alternative recommendations.
- **Gemini Integration:** Contextual explanations of device recommendations and resource suitability.
- **Karma:** Compute-credit mechanism designed to recognise resource contributions.

## System Architecture

AKSHAYA follows a frontend-backend architecture with a central coordinator, persistent storage and an independent intelligence module.

```text
                  AKSHAYA
           The People's AI Supercomputer
                       |
          +------------+------------+
          |                         |
       Frontend                  Backend
    React + TypeScript          FastAPI
          |                         |
          |                 +-------+-------+
          |                 |               |
          |              SQLite        Coordinator
          |                                 |
          |                     +-----------+-----------+
          |                     |           |           |
          |                  Devices    Workloads    WebSockets
          |                     |
          |              AKSHAYA Intelligence
          |                     |
          |           Deterministic Evaluation
          |                     |
          |              Suitability Ranking
          |                     |
          |                 Gemini API
          |                     |
          +------------- Recommendations
```

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, FastAPI |
| Database | SQLite |
| Real-time Communication | WebSockets |
| AI Integration | Google Gemini API |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

## AI-Powered Task Allocation

AKSHAYA uses a hybrid recommendation approach.

**1. Deterministic Resource Evaluation**

Devices are filtered using predefined constraints such as online status, task-slot availability, minimum RAM requirements, free-memory reserves and CPU allocation limits.

Eligible devices are ranked using a weighted suitability score.

| Parameter | Weight |
|---|---:|
| CPU headroom | 30 |
| Core capacity | 20 |
| RAM fit | 20 |
| Task-slot availability | 15 |
| Priority alignment | 10 |
| Verified task history | 5 |
| **Total** | **100** |

**2. Gemini-Powered Explanations**

The Gemini API receives validated task and device information to generate contextual explanations for recommendations and compare eligible alternatives.

Gemini does not calculate or override suitability scores. Deterministic ranking continues to function even when the AI service is unavailable.

## Setup

**Clone the repository**

```bash
git clone https://github.com/ANSHIKATYAGI30/AKSHAYA.git
cd AKSHAYA
```

**Backend setup**

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
```

Configure the backend environment:

```env
GEMINI_API_KEY=your_api_key
```

Start FastAPI:

```bash
python -m uvicorn app.main:app --app-dir backend --reload
```

API documentation: `http://127.0.0.1:8000/docs`

**Frontend setup**

```bash
npm install
npm run dev
```

## Current Scope

The prototype supports device monitoring, workload management, live synchronisation and AI-assisted device recommendations.

Smart Task Allocation is currently read-only. It recommends suitable devices but does not yet autonomously dispatch and execute workloads across multiple devices.

## Future Scope

- Distributed workload execution and automated task dispatch.
- Fault tolerance and execution recovery.
- Predictive resource allocation using historical performance data.
- Improved scalability and contributor participation.

## Author

**Anshika Tyagi**

[GitHub](https://github.com/ANSHIKATYAGI30)
