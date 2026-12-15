# Oracle Cloud Always Free deployment

This is a complete deployment of the React frontend, FastAPI API, Ollama/Qwen, ChromaDB, SQLite, and persistent volumes on one VM. It is suitable for a small academic demonstration, not high-concurrency production traffic.

## Prerequisites

1. An Oracle Cloud Free Tier account and an available **Ampere A1** VM in your home region (allocate up to the free allowance: 2 OCPUs and 12 GB memory).
2. Ubuntu 22.04/24.04 on the VM, a domain name whose DNS `A` record points to the VM public IP, and inbound ports 80/443 open in both OCI security rules and Ubuntu firewall.
3. Docker Engine and the Docker Compose plugin installed on the VM.

## Deploy

```bash
git clone https://github.com/YOUR-ACCOUNT/ai-career-assistant.git
cd ai-career-assistant
cp .env.production.example .env.production
chmod 600 .env.production
# edit DOMAIN and APP_SECRET_KEY; generate the secret with: openssl rand -hex 32
docker compose --env-file .env.production up -d --build
docker compose ps
docker compose logs -f model-bootstrap
```

The first model download is about 1.9 GB and may take several minutes. When it finishes, open `https://YOUR-DOMAIN/api/health`, then create the first account at `https://YOUR-DOMAIN`.

## Operations and safety

- The named volumes `app_data` and `ollama_models` contain all user data and model files. Back up `app_data` before upgrades.
- Do not expose port 11434 or 8000 publicly; only Caddy exposes ports 80/443.
- Use a unique long `APP_SECRET_KEY`; changing it signs out all users.
- Stop with `docker compose --env-file .env.production down`. This preserves volumes. Do **not** use `down -v` unless you intentionally want to delete user data and models.
