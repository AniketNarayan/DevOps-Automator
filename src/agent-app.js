
const { makeDecision } = require('./llm-service');
const config = require('./config');
const { saveMetricsSnapshot, saveDecision, saveAction, getLastRestartTime } = require('./db'); //  Add database functions

const TARGET_URL = 'http://localhost:4000';
const POLL_INTERVAL = 5000; 

async function checkHealth() {
    try {
        const response = await fetch(`${TARGET_URL}/health`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        const metrics = data.metrics;

        console.log('[AGENT] Current metrics:', {
            latency: `${metrics.avg_latency_ms}ms`,
            errorRate: `${metrics.error_rate}%`,
            memory: `${metrics.memory_usage_mb}MB`
        });

        // STEP 1: Save metrics to database
        const metricsId = saveMetricsSnapshot(metrics);
        console.log('[AGENT] Metrics saved to database (ID:', metricsId + ')');

        console.log('[AGENT] Calling LLM to make decision...');
        const decision = await makeDecision(metrics);
        console.log('[AGENT] LLM responded successfully!');

        console.log('[AGENT] LLM Decision:', {
            action: decision.action,
            reasoning: decision.reasoning,
            confidence: decision.confidence
        });

        // STEP 2: Save decision to database
        const decisionId = saveDecision(metricsId, decision);
        console.log('[AGENT] Decision saved to database (ID:', decisionId + ')');

        // STEP 3: Execute action and save to database
        if (decision.action === 'restart') {
            if (canRestart()) {
                const success = await restartServices();
                // Save action to database
                const actionId = saveAction(decisionId, 'restart', success);
                console.log('[AGENT] Restart action saved to database (ID:', actionId + ')');
            }
            else {
                // Still in cooldown, save as 'skipped' action
                const actionId = saveAction(decisionId, 'restart_skipped', false, 'Cooldown period active');
                console.log('[AGENT] Restart skipped due to cooldown');
            }
        }
        else if (decision.action === 'notify') { 
            console.error('[AGENT] ESCALATING TO HUMAN:', decision.reasoning);
            // Save escalation action to database
            const actionId = saveAction(decisionId, 'notify', true);
            console.log('[AGENT] Escalation action saved to database (ID:', actionId + ')');
            // TODO: Send email/Slack notification (we'll add this later)
        }
        else {
            console.log('[AGENT] Health is within acceptable range. No action taken.');
            // Optionally save 'nothing' action (or skip it)
            // const actionId = saveAction(decisionId, 'nothing', true);
        }

    } catch (error) { 
        console.error('[AGENT] Error calling /health:', error.message);
    }

}

async function restartServices () {
    // Modified to return success/failure for database logging
    try {
        const res = await fetch(`${TARGET_URL}/admin/restart`, {
            method: `POST`,
            headers: {
                'Content-Type': 'application/json'
            }
        });

        if (!res.ok) {
            console.error('[AGENT] Failed to call /admin/restart:', res.status);
            return false; // Return false on failure
        }
        const body = await res.json();
        console.log('[AGENT] Restart response:', body);
        return true; // Return true on success
    } catch (error) {
        console.error('[AGENT] Error calling /admin/restart:', error.message);
        return false; // Return false on error
    }
}

function canRestart() {
    const lastRestartTime = getLastRestartTime();
     
    if (lastRestartTime === null) {
        return true;
    }
    const timeNow = Date.now();
    const timeSinceLastRestart = timeNow - lastRestartTime.getTime();
    const timeDiffMinutes = timeSinceLastRestart / (1000 * 60);
    return timeDiffMinutes >= config.actions.cooldownMinutes;

}

function startAgent() {
    console.log('[AGENT] Starting monitoring agent...');
    checkHealth();
    setInterval( checkHealth, POLL_INTERVAL)
}
startAgent();