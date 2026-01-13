const fs = require('fs');
const path = require('path');

require("dotenv").config(); // this load the env file

const defaultConfig = {
    agent: {
        pollIntervalMs: 5000,
        targetUrl: 'http://localhost:4000'
    },
    thresholds: {
        latency: { warning: 100, critical: 200 },
        errorRate: { warning: 5, critical: 10 },
        memory: { warning: 400, critical: 500 }
    },
    llm: {
        enabled: true,
        timeoutMs: 3000,
        model: 'llama3.1'
    },
    actions: {
        cooldownMinutes: 5,
        maxRestartsPerHour: 3
    }
};

function loadConfig() {
    const configPath = path.join(__dirname, "..", "config.json");

    let config = { ...defaultConfig };

    try {
        if (fs.existsSync(configPath)) {
            const fileContent = fs.readFileSync(configPath, "utf8");
            const fileConfig = JSON.parse(fileContent);

            config = deepMerge(config, fileConfig);
        } else {
            console.warn('[CONFIG] config.json not found. Using defaults.');
        }
    } catch (error) { 
        console.warn('[CONFIG] Error loading config:', error.message);
    }
    
    config.agent.pollIntervalMs = parseInt(process.env.POLL_INTERVAL_MS) || config.agent.pollIntervalMs;
    config.agent.targetUrl = process.env.TARGET_URL || config.agent.targetUrl;

    config.thresholds.latency.warning = parseInt(process.env.LATENCY_WARNING) || config.thresholds.latency.warning;
    config.thresholds.latency.critical = parseInt(process.env.LATENCY_CRITICAL) || config.thresholds.latency.critical;
    config.thresholds.errorRate.warning = parseInt(process.env.ERROR_RATE_WARNING) || config.thresholds.errorRate.warning;
    config.thresholds.errorRate.critical = parseInt(process.env.ERROR_RATE_CRITICAL) || config.thresholds.errorRate.critical;

    config.llm.enabled = process.env.LLM_ENABLED === 'true' || (process.env.LLM_ENABLED === 'false' ? false : config.llm.enabled);
    config.llm.timeoutMs = parseInt(process.env.LLM_TIMEOUT_MS) || config.llm.timeoutMs;
    config.llm.model = process.env.LLM_MODEL || config.llm.model;

    return config;

}

function deepMerge(target, source) {
    const tempCopy = { ...target }; 

    if (isObject(target) && isObject(source)) {
        Object.keys(source).forEach((key) => {
            if (isObject(source[key])) {
               
                if (!(key in target)) {
               
                    tempCopy[key] = source[key];
                } else {
                  
                    tempCopy[key] = deepMerge(target[key], source[key]);
                }
            } else {
                
                tempCopy[key] = source[key];
            }
        });
    }
    return tempCopy;
}

function isObject(item) {
    return item && typeof item === 'object' && !Array.isArray(item);
}

const config = loadConfig();
if (process.env.NODE_ENV !== 'production') {
    console.log('[CONFIG] Loaded configuration:', JSON.stringify(config, null, 2));
}

module.exports = config;


