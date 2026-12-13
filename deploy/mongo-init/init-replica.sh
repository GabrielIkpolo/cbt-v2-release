#!/usr/bin/env bash
# ──────────────────────────────────────────────
# MongoDB Replica Set Initialization Script
# Runs once on first container boot (when data volume is empty).
# On subsequent boots, the existing replica set config in /data/db
# is used automatically — this script does nothing.
# ──────────────────────────────────────────────

set -e

echo "[INIT] Waiting for MongoDB to be ready..."

# Wait up to 60 seconds for mongosh to become available
for i in $(seq 1 60); do
    if echo 'db.runCommand("ping").ok' | mongosh --quiet --port 27017 cbt-V2 2>/dev/null; then
        echo "[INIT] MongoDB is ready."
        break
    fi
    echo "[INIT] Waiting... ($i/60)"
    sleep 1
done

# Check if replica set is already initialized
RS_STATUS=$(mongosh --quiet --port 27017 cbt-V2 --eval 'rs.status()' 2>&1)

if echo "$RS_STATUS" | grep -q "Error: no replset config has been received"; then
    echo "[INIT] Initializing replica set..."
    
    mongosh --quiet --port 27017 cbt-V2 --eval '
        rs.initiate({
            _id: "rs0",
            members: [
                { _id: 0, host: "localhost:27017" }
            ]
        })
    '
    
    # Wait for replica set to elect a primary
    echo "[INIT] Waiting for primary election..."
    for i in $(seq 1 30); do
        RS_STATE=$(mongosh --quiet --port 27017 cbt-V2 --eval 'rs.isMaster().ismaster' 2>/dev/null)
        if [ "$RS_STATE" = "true" ]; then
            echo "[INIT] Replica set initialized. Primary elected."
            break
        fi
        sleep 2
    done
    
    # If primary election took too long, check status anyway
    mongosh --quiet --port 27017 cbt-V2 --eval 'rs.status().members.forEach(function(m) { print(m.name + " -> " + m.stateStr); })'
else
    echo "[INIT] Replica set already initialized. Skipping."
fi

echo "[INIT] Done."
