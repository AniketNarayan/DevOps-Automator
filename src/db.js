
const Database = require('better-sqlite3');
// What: Import the SQLite library
// Why: We need this to talk to the database
// Think of it like: Importing a tool to work with spreadsheets

const path = require('path');
// What: Node.js built-in module for file paths
// Why: We need to build the path to our database file
// Example: path.join('a', 'b') → 'a/b' (works on Mac/Windows/Linux)

const fs = require('fs');
// What: Node.js built-in module for file system operations
// Why: We need to check if folders exist, create them if needed
// Think of it like: File Explorer in code

// ============================================
// STEP 2: Set Up Database File Location
// ============================================

const dbDir = path.join(__dirname, '..', 'data');
// What: Build path to 'data' folder
// __dirname = current file's folder (src/)
// '..' = go up one level (to project root)
// 'data' = the folder name
// Result: /Users/.../auto-reply/data
// Why: We want to store database in a 'data' folder (organized)

const dbPath = path.join(dbDir, 'agent.db');
// What: Full path to database file
// Result: /Users/.../auto-reply/data/agent.db
// Why: SQLite stores everything in one file (easy to backup!)

// ============================================
// STEP 3: Create Data Folder (If It Doesn't Exist)
// ============================================

if (!fs.existsSync(dbDir)) {
    // What: Check if 'data' folder exists
    // Why: First time running, folder might not exist
    // Think: "Does the folder exist? No? Create it!"

    fs.mkdirSync(dbDir, { recursive: true });
    // What: Create the 'data' folder
    // recursive: true = create parent folders if needed
    // Why: We can't save a file to a folder that doesn't exist
}

// ============================================
// STEP 4: Connect to Database
// ============================================

const db = new Database(dbPath);
// What: Open/create the database file
// If file doesn't exist: Creates it
// If file exists: Opens it
// Why: We need a connection to save/read data
// Think: Like opening Excel file

db.pragma('foreign_keys = ON');
// What: Enable foreign key constraints
// Foreign keys = rules that ensure data relationships are valid
// Why: Prevents bad data (like linking to a non-existent record)
// Example: Can't save a decision linked to metrics that don't exist

console.log('[DB] Database connected:', dbPath);
// What: Print confirmation message
// Why: So you know the database connected successfully


function initDatabase() {
    console.log('[DB] Initializing database tables...');

    // Table 1: metrics_snapshots
    db.exec(`
        CREATE TABLE IF NOT EXISTS metrics_snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            latency_ms REAL NOT NULL,
            error_rate REAL NOT NULL,
            memory_usage_mb REAL NOT NULL,
            uptime_seconds INTEGER NOT NULL,
            status TEXT NOT NULL
        )
    `);

    // Table 2: agent_decisions
    db.exec(`
        CREATE TABLE IF NOT EXISTS agent_decisions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            metrics_snapshot_id INTEGER NOT NULL,
            action TEXT NOT NULL,
            reasoning TEXT NOT NULL,
            confidence REAL,
            decision_source TEXT NOT NULL,
            FOREIGN KEY (metrics_snapshot_id) REFERENCES metrics_snapshots(id)
        )
    `);

    // Table 3: agent_actions
    db.exec(`
        CREATE TABLE IF NOT EXISTS agent_actions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            action_type TEXT NOT NULL,
            target_service TEXT DEFAULT 'api-service',
            decision_id INTEGER,
            success BOOLEAN DEFAULT 1,
            error_message TEXT,
            FOREIGN KEY (decision_id) REFERENCES agent_decisions(id)
        )
    `);

    console.log('[DB] Database tables initialized successfully');
}

function saveMetricsSnapshot(metrics) {
    let status = "healthy";
    if (metrics.avg_latency_ms > 200 || metrics.error_rate > 5) { 
        status = "critical";
    } else if (metrics.avg_latency_ms > 100 || metrics.error_rate > 3) {
        status = "degraded";
    }

    // stamentent prepare to update DB

    const stmt = db.prepare(
        `INSERT INTO metrics_snapshots (latency_ms, error_rate, memory_usage_mb, uptime_seconds, status) VALUES (?, ?, ?, ?, ?)`
    )

    const result = stmt.run(
        metrics.avg_latency_ms,
        metrics.error_rate,
        metrics.memory_usage_mb,
        metrics.uptime_seconds,
        status
    );
    return result.lastInsertRowid;
}

function saveDecision(snapshotId, decision) { 

    const stmt = db.prepare(
        `INSERT INTO agent_decisions (metrics_snapshot_id, reasoning, action, confidence, decision_source)
        VALUES (?, ?, ?, ?, ?)`
    );

    const result = stmt.run(
        snapshotId,
        decision.reasoning,
        decision.action,
        decision.confidence || 0.5,
        decision.source || "fallback"
    );
    return result.lastInsertRowid;
}

function saveAction(decisionId, actionType, success = true, errorMessage = null) { 


    const stmt = db.prepare(
        `INSERT INTO agent_actions (decision_id, action_type, success, error_message)
         VALUES (?, ?, ?, ?)
        `
    )

    const result = stmt.run(
        decisionId,
        actionType,
        success ? 1 : 0,
        errorMessage
    );
    return result.lastInsertRowid;
}

function getLastRestartTime() {
    // What: Get when the last restart happened
    // Why: For cooldown logic (don't restart if restarted recently)
    // Output: Date object or null (if no restarts yet)

    const stmt = db.prepare(`
        SELECT timestamp FROM agent_actions
        WHERE action_type = 'restart'
        ORDER BY timestamp DESC
        LIMIT 1
    `);

    // Let me explain this SQL:
    // SELECT timestamp = "Get the timestamp column"
    // FROM agent_actions = "From the agent_actions table"
    // WHERE action_type = 'restart' = "Only rows where action is 'restart'"
    // ORDER BY timestamp DESC = "Sort by time, newest first"
    // LIMIT 1 = "Only get 1 row (the most recent)"

    const result = stmt.get();
    // stmt.get() = Get one row (vs stmt.all() which gets all rows)

    return result ? new Date(result.timestamp) : null;
    // If found: Convert to Date object
    // If not found: Return null
}

function getRecentMetrics(limit = 10) {
    // What: Get recent metrics (for debugging)
    // Input: limit = how many to get (default 10)
    // Output: Array of metric objects

    const stmt = db.prepare(`
        SELECT * FROM metrics_snapshots
        ORDER BY timestamp DESC
        LIMIT ?
    `);

    // SELECT * = "Get all columns"
    // ORDER BY timestamp DESC = "Newest first"
    // LIMIT ? = "Only get this many rows"

    return stmt.all(limit);
    // stmt.all() = Get all matching rows (returns array)
}

initDatabase();

module.exports = {
    saveMetricsSnapshot,
    saveDecision,
    saveAction,
    getLastRestartTime,
    getRecentMetrics,
    db  // Export db connection for custom queries if needed
};