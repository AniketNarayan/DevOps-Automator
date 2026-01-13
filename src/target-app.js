const express = require('express');

const app = express();
const PORT = 4000;

app.use(express.json());

const startTime = Date.now();
let simulatedLatencyMs = 300;
let simulatedErrorRate = 8; // percentage
let simulatedMemoryUsageMb = 300;

app.get("/health", (req, res) => {
    const uptimeSeconds = Math.floor((Date.now() - startTime) / 1000);
    const health = {
        status: 'healthy',
        metrics: {
            avg_latency_ms: simulatedLatencyMs,
            memory_usage_mb: simulatedMemoryUsageMb,
            error_rate: simulatedErrorRate,
            uptime_seconds: uptimeSeconds
        }
    }
    res.json(health);
})

app.post('/admin/restart', (req, res) => {

    console.log('System Restarting...');

    simulatedMemoryUsageMb = 250;
    simulatedLatencyMs =  40;
    simulatedErrorRate = 0.2;
    
    res.json({
        success: true,
        message: 'System restarted successfully',
        restart_time: Date.now()
    })
})


app.listen(PORT, () => {
    console.log(`Target Server is running on port ${PORT}`);
})


