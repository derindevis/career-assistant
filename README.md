# Autonomous AI Career Assistant

A local-first career preparation MVP for students and entry-level candidates. The browser talks only to FastAPI on the same computer; FastAPI uses the locally installed Ollama model. No hosted LLM inference is used.

## What works

- Secure upload of one text-based PDF resume (5 MB maximum), PyMuPDF extraction, and clear scanned/empty-PDF guidance.
- Evidence-based local Qwen resume analysis with schema validation.
- Deterministic role matching for six entry-level roles, using explicit resume evidence and transparent skill-coverage scoring.
- Typed interview practice: generate 1–10 questions, submit an answer, and receive a validated 10-point rubric score.
- Local RAG over original career-preparation notes using MiniLM embeddings and persistent ChromaDB, with retrieved source titles.
- Real LangGraph routing for RAG and job-match tasks.
- Editable template-led roadmaps with missing/unverified skills highlighted.
- SQLite-backed local session history for analyses, matches, interview feedback, and roadmaps.

## Important limitations

- Only selectable-text PDFs are supported. OCR for scanned PDFs is not included.
- Qwen runs locally via `qwen2.5:3b`; on this 4 GB GPU it is intentionally configured with concise prompts and a 2,048-token context, so responses can take time.
- Job-match percentages are skill-coverage estimates, not hiring probabilities.
- Interview feedback is AI-generated practice guidance, not an official assessment.
- Full multi-question mock interviews remain a future enhancement; Practice Mode is the implemented flow.

## Prerequisites

- Windows 10/11, Python 3.11+, Node.js 22+, npm 10+, and Ollama.
- The local Ollama model `qwen2.5:3b`.
- About 2 GB for project dependencies plus the already-local models/caches. Do not download extra models for this project.

## First-time setup (PowerShell)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r .\backend\requirements.txt

Set-Location .\frontend
npm install
Copy-Item .env.example .env
Set-Location ..
```

Confirm the required model is available:

```powershell
ollama list
```

It must show `qwen2.5:3b`. If needed, run Ollama locally in a separate terminal:

```powershell
ollama serve
```

If the port is already in use, Ollama is already running.

## Run locally

Open two terminals at the project root.

Terminal 1 — backend:

```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Terminal 2 — frontend:

```powershell
Set-Location .\frontend
npm run dev
```

Open `http://localhost:5173`. Backend docs are at `http://127.0.0.1:8000/docs`.

## Run locally (Command Prompt)

```cmd
.venv\Scripts\activate.bat
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

In another Command Prompt:

```cmd
cd frontend
npm run dev
```

## Checks

```powershell
.\.venv\Scripts\python.exe -m pytest .\backend\tests -q
.\.venv\Scripts\python.exe -m compileall -q .\backend

Set-Location .\frontend
npm run lint
npm run build
```

## Privacy and local data

All local user data is excluded from Git:

- `data/uploads/` — current uploaded resume.
- `data/app.db` — SQLite session/history data.
- `data/chroma/` — ChromaDB vectors.
- `.venv/`, `frontend/node_modules/`, build output, and caches.

To remove all local user data, stop the backend first, then delete the contents of `data/uploads/`, `data/app.db`, and `data/chroma/`. This cannot be undone.

## Architecture

```text
React/Vite -> FastAPI -> Ollama (local Qwen 2.5 3B)
                    -> SQLite (sessions/history)
                    -> ChromaDB + MiniLM (local RAG)
                    -> LangGraph (bounded task routing)
```

RAG retrieves local text chunks and supplies them to Qwen at inference time; it does not train or fine-tune the model.
