const { Ollama } = require('ollama');

// Create Ollama client instance
const client = new Ollama();

const MODEL_NAME = 'llama3.1';


// Timeout wrapper function
function withTimeout(promise, timeoutMs) {
    return Promise.race([
        promise,
        new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Timeout')), timeoutMs)
        )
    ]);
}

async function makeDecision(metrics) {
    const LLM_TIMEOUT_MS = 3000; // 3 seconds timeout
    
    const systemPrompt = `You are an expert in Devops engineer Monitoring a production system.

    Your Job is to anaylse systme metrics and decide what action to take.

    Available Actions:
    1. "restart" = Restart the service if metrics indicate degradation.
    2. "nothing" = No action needed, system is healthy.
    3.  "notify" = Notify the team via email or slack if metrics are critical. and needs human intervention.
    
     Rules:
     
     - If  latency > 200ms and error rate > 5% or memory usage > 250MB, then "restart" is the only option.
     - If latency > 100ms and error rate > 10% or memory usage > 200MB, then "notify" is the only option.
     - If memory_usage_mb > 500, use "restart"
     - If all metrics are within acceptable range, use "nothing"

     You must respond ONLY with a valid JSON in  this exact format:
      {
         action: "restart" | "nothing" | "notify"
         "reasoning": "Brief explanation of why you chose this action"
         confidence: "A number between 0 and 100 indicating your confidence in the decision"
      }`
    
    const userPrompt = `Current System Metrics: 
    . Average Latency: ${metrics.avg_latency_ms}ms
    . Error Rate: ${metrics.error_rate}%
    . Memory Usage: ${metrics.memory_usage_mb}MB
    . Uptime: ${metrics.uptime_seconds} seconds
     
    What action should I take ?`;

    try {
        console.log('[LLM] Sending request to Ollama (3s timeout)...');
        
        // Wrap LLM call with timeout
        const response = await withTimeout(
            client.chat({
                model: MODEL_NAME,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                format: 'json'
            }),
            LLM_TIMEOUT_MS
        );
        
        console.log('[LLM] Received response from Ollama');

        // Handle different response structures
        const content = response.message?.content || response.content || response.text || '';
        console.log('[LLM] Extracted content:', content.substring(0, 100) + '...');
        
        const decision = JSON.parse(content);
        console.log('[LLM] Parsed decision:', decision);

        return {
            action: decision.action,
            reasoning: decision.reasoning,
            confidence: decision.confidence || 0.8,
            source: 'llm'  // LLM made this decision
        }
    } catch (error) {
        if (error.message === 'Timeout') {
            console.warn('[LLM] ⚠️ LLM call timed out (>3s). Using fallback rule-based decision.');
        } else {
            console.error('[LLM] Error calling Ollama:', error.message);
        }
        return fallbackDecision(metrics);
    }
}
function fallbackDecision(metrics) {
    // Rule-based decision (fast, no LLM needed)
    if (metrics.avg_latency_ms > 200 || metrics.error_rate > 5) {
        return {
            action: 'restart',
            reasoning: 'Rule-based: Metrics exceed thresholds (latency > 200ms OR error_rate > 5%)',
            confidence: 0.7,
            source: 'fallback'  // Rule-based fallback
        };
    }
    if (metrics.error_rate > 10) {
        return {
            action: 'notify',
            reasoning: 'Rule-based: Critical error rate (>10%) - needs human intervention',
            confidence: 0.8,
            source: 'fallback' 
        };
    }
    return {
        action: 'nothing',
        reasoning: 'Rule-based: All metrics within acceptable range',
        confidence: 0.7,
        source: 'fallback'  // Rule-based fallback
    };
}

module.exports = {makeDecision}