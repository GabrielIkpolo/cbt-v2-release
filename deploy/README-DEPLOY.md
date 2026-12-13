# CBT-V2 Deployment Guide

This directory contains everything needed to run the CBT application in production using Docker Compose. It includes MongoDB (with persistent data), the Node.js backend API, and Nginx serving the React frontend.

---

## Quick Start

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed (Windows/Mac) or Docker + Docker Compose (Linux)
  - Windows: Download and install from docker.com. Use WSL2 backend for best performance.
  - Linux: `sudo apt install docker.io docker-compose-plugin`

### One-Command Deployment

```bash
# 1. Navigate to this directory
cd deploy

# 2. Copy the environment template
cp .env.example .env

# 3. Start everything
docker compose up -d
```

That's it. The application will be available at:

| Service | URL |
|---------|-----|
| Frontend (students/admin) | http://localhost |
| Backend API | http://localhost:3000 |
| MongoDB | localhost:27017 |

### Important: Remote Access Configuration

If students will connect from other computers (not just localhost), you **must** update `ALLOWED_ORIGINS` in `.env`:

```env
# For a server at 192.168.1.100:
ALLOWED_ORIGINS=http://192.168.1.100,http://localhost

# For a domain name:
ALLOWED_ORIGINS=https://exams.yourschool.edu,http://localhost
```

Without this, the browser will block API requests due to CORS policy when accessed from another machine.

### First-Time Setup

After the first deployment, you need to build the frontend before Nginx can serve it:

```bash
# From the project root (cbt-V2/), build the UI once:
cd ../ui && npm install && npm run build && cd ../deploy

# Then start Docker:
docker compose up -d
```

Or combine both steps:

```bash
cd ../ui && npm install && npm run build && cd ../deploy && docker compose up -d
```

---

## Managing the Deployment

### View Logs

```bash
docker compose logs -f          # All services
docker compose logs -f server   # Backend only
docker compose logs -f nginx    # Frontend only
docker compose logs -f mongo    # Database only
```

### Stop Everything

```bash
docker compose down             # Stops containers, keeps data
docker compose down -v          # Stops and deletes all data (fresh start)
```

### Restart After Code Changes

If you update the backend code:

```bash
# Rebuild and restart the server container
docker compose up -d --build server
```

If you update the frontend code, rebuild first then restart nginx:

```bash
cd ../ui && npm run build && cd ../deploy
docker compose up -d --build nginx
```

### Update MongoDB Data Directory Location (Optional)

By default, uploaded images and passport photos are stored in `./file-storage/` relative to this directory. To change this location, edit the volumes section in `docker-compose.yml`.

---

## Configuration

Edit the `.env` file to customize:

| Variable | Default | Description |
|----------|---------|-------------|
| `JWT_SECRETE` | `cbt-v2-production-secret-key-change-me` | **Change this!** Secret key for JWT token signing |
| `ALLOWED_ORIGINS` | `http://localhost,http://localhost:80` | Comma-separated list of allowed frontend URLs |
| `LLM_PROVIDER` | `keyword` | Essay grading provider (openai/claude/local/keyword) |

### Setting Up LLM Grading (Optional)

To enable AI-powered essay grading, uncomment and configure one of these in `.env`:

**OpenAI:**
```env
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-your-key-here
OPENAI_MODEL=gpt-4o-mini
```

**Claude:**
```env
LLM_PROVIDER=claude
CLAUDE_API_KEY=your-claude-key-here
```

**Local Model (Ollama):**
```env
LLM_PROVIDER=local
LOCAL_MODEL_URL=http://host.docker.internal:11434/api/generate
LOCAL_MODEL_NAME=qwen3.5-35b-a3
```

If no LLM provider is configured, the system falls back to keyword-based grading (no API key needed).

---

## Production Deployment on a Remote Server

For deploying on a Linux server that students connect to via an access point:

```bash
# 1. SSH into your server
ssh user@your-server-ip

# 2. Install Docker if not already installed
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# 3. Clone the repository
git clone https://github.com/GabrielIkpolo/cbt.git
cd cbt-V2/deploy

# 4. Build frontend and start Docker
cd ../ui && npm install && npm run build && cd ../deploy
cp .env.example .env
nano .env   # Edit JWT_SECRETE and ALLOWED_ORIGINS for your server IP
docker compose up -d
```

Then update `ALLOWED_ORIGINS` in `.env` to include your server's IP or domain:
```env
ALLOWED_ORIGINS=http://192.168.1.100,http://your-domain.com
```

Students connect by opening their browser and navigating to the server's address (e.g., `http://192.168.1.100`).

---

## Troubleshooting

### Frontend shows a blank page or 404

The Nginx container serves files from `../ui/dist/`. Make sure you've built the frontend:
```bash
cd ../ui && npm run build
docker compose restart nginx
```

### MongoDB connection errors in server logs

Wait 30-60 seconds after first start — MongoDB needs time to initialize the replica set. Check status:
```bash
docker compose ps
docker compose logs mongo
```

### Port already in use (80 or 27017)

Edit `docker-compose.yml` and change the port mappings:
```yaml
ports:
  - "8080:80"    # Change host port from 80 to 8080
```

### Cannot access the app from other computers on the network

Make sure your firewall allows inbound connections on port 80 (or whatever you configured). On Linux:
```bash
sudo ufw allow 80/tcp
```

On Windows, allow Docker in Windows Firewall.

---

## Directory Structure

```
deploy/
├── docker-compose.yml          # Main orchestration file
├── Dockerfile.server           # Backend container image definition
├── .env.example                # Environment variable template
├── nginx/default.conf          # Nginx configuration (reverse proxy + static files)
├── mongo-init/init-replica.sh  # MongoDB replica set initialization script
├── file-storage/               # Uploaded images and passport photos (created on first run)
└── README-DEPLOY.md            # This file
```

## Data Persistence

All data survives container restarts:

| Data | Storage | Location |
|------|---------|----------|
| MongoDB database | Docker named volume `mongo-data` | Managed by Docker |
| Uploaded images | Bind mount | `deploy/file-storage/images/` |
| Passport photos | Bind mount | `deploy/file-storage/passports/` |

To back up all data:
```bash
# Backup MongoDB
docker compose exec mongo mongodump --out /tmp/mongo-backup

# Backup uploaded files (images + passports)
tar czf file-storage-backup.tar.gz file-storage/
```
