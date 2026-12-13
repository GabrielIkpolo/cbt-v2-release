/**
 * SSE Service — Phase 6: Server-Sent Events for Live Admin Monitoring
 * 
 * Manages SSE connections and broadcasts exam progress events to admin dashboards.
 * Events: answer_saved, checkpoint_received, exam_submitted, exam_timed_out
 */

import logger from '../helpers/logger.js';

// Store active SSE connections: Map<adminId, Set<WritableStream>>
const sseConnections = new Map();

/**
 * Register a new SSE connection for an admin user
 * @param {string} adminId - The admin/lecturer ID subscribing to events
 * @param {WritableStream} response - The HTTP response stream
 */
const addConnection = (adminId, response) => {
    if (!sseConnections.has(adminId)) {
        sseConnections.set(adminId, new Set());
    }
    sseConnections.get(adminId).add(response);
    
    const count = getConnectionCount();
    logger.sseConnect(`New SSE connection`, { adminId, totalConnections: count });
};

/**
 * Remove a disconnected SSE connection
 * @param {string} adminId - The admin/lecturer ID
 * @param {WritableStream} response - The HTTP response stream that was closed
 */
const removeConnection = (adminId, response) => {
    const connections = sseConnections.get(adminId);
    if (connections) {
        connections.delete(response);
        if (connections.size === 0) {
            sseConnections.delete(adminId);
            logger.sseDisconnect(`Admin disconnected`, { adminId });
        }
    }
};

/**
 * Send an event to a specific admin's connections
 * @param {string} adminId - The admin/lecturer ID
 * @param {string} event - Event name (answer_saved, checkpoint_received, etc.)
 * @param {object} data - Event payload
 */
const sendToAdmin = (adminId, event, data) => {
    const connections = sseConnections.get(adminId);
    if (!connections || connections.size === 0) return;

    const eventData = JSON.stringify(data);
    
    for (const response of connections) {
        try {
            // Check if the response is still writable
            if (response.writableEnded || response.destroyed) {
                removeConnection(adminId, response);
                continue;
            }
            
            response.write(`event: ${event}\n`);
            response.write(`data: ${eventData}\n\n`);
        } catch (error) {
            console.error(`[SSE] Error sending to admin ${adminId}:`, error.message);
            removeConnection(adminId, response);
        }
    }
};

/**
 * Send an event to ALL connected admins
 * @param {string} event - Event name
 * @param {object} data - Event payload
 */
const broadcastToAll = (event, data) => {
    for (const [adminId] of sseConnections) {
        sendToAdmin(adminId, event, data);
    }
};

/**
 * Send an event to admins monitoring a specific exam
 * @param {string} event - Event name
 * @param {object} data - Event payload (must include examId)
 */
const broadcastToExamMonitors = (event, data) => {
    const examId = data.examId;
    if (!examId) return;

    for (const [adminId] of sseConnections) {
        sendToAdmin(adminId, event, data);
    }
};

/**
 * Get total connection count across all admins
 */
const getConnectionCount = () => {
    let count = 0;
    for (const connections of sseConnections.values()) {
        count += connections.size;
    }
    return count;
};

/**
 * Clean up dead connections periodically
 */
const cleanupDeadConnections = () => {
    for (const [adminId, connections] of sseConnections) {
        for (const response of connections) {
            if (response.writableEnded || response.destroyed) {
                removeConnection(adminId, response);
            }
        }
    }
};

// Run cleanup every 30 seconds (more frequent to detect dead connections)
const CLEANUP_INTERVAL = 30000;
setInterval(cleanupDeadConnections, CLEANUP_INTERVAL);

// Send heartbeat ping every 15 seconds to keep SSE connections alive
// This prevents connections from being dropped by proxies/load balancers
const HEARTBEAT_INTERVAL = 15000;
setInterval(() => {
    broadcastToAll('_heartbeat', { timestamp: new Date().toISOString() });
}, HEARTBEAT_INTERVAL);

/**
 * Event Emitter Functions — Call these from controllers to emit events
 */

/**
 * Emit when a student saves an answer (auto-save or checkpoint)
 */
const emitAnswerSaved = (data) => {
    logger.sseEvent(`Broadcasting answer_saved`, data);
    broadcastToAll('answer_saved', {
        timestamp: new Date().toISOString(),
        ...data
    });
};

/**
 * Emit when a checkpoint is received
 */
const emitCheckpointReceived = (data) => {
    logger.sseEvent(`Broadcasting checkpoint_received`, data);
    broadcastToAll('checkpoint_received', {
        timestamp: new Date().toISOString(),
        ...data
    });
};

/**
 * Emit when an exam is submitted
 */
const emitExamSubmitted = (data) => {
    logger.sseEvent(`Broadcasting exam_submitted`, data);
    broadcastToAll('exam_submitted', {
        timestamp: new Date().toISOString(),
        ...data
    });
};

/**
 * Emit when an exam times out
 */
const emitExamTimedOut = (data) => {
    logger.sseEvent(`Broadcasting exam_timed_out`, data);
    broadcastToAll('exam_timed_out', {
        timestamp: new Date().toISOString(),
        ...data
    });
};

/**
 * Emit when a user starts an exam
 */
const emitExamStarted = (data) => {
    logger.sseEvent(`Broadcasting exam_started`, data);
    broadcastToAll('exam_started', {
        timestamp: new Date().toISOString(),
        ...data
    });
};

/**
 * Emit when security events are detected during an exam
 */
const emitSecurityEvents = (data) => {
    logger.sseEvent(`Broadcasting security_events`, data);
    broadcastToAll('security_events', {
        timestamp: new Date().toISOString(),
        ...data
    });
};

// ============================================
// Export
// ============================================
export default {
    // Connection management
    addConnection,
    removeConnection,
    
    // Event emitters
    emitAnswerSaved,
    emitCheckpointReceived,
    emitExamSubmitted,
    emitExamTimedOut,
    emitExamStarted,
    emitSecurityEvents,
    
    // Utility
    broadcastToAll,
    getConnectionCount,
    cleanupDeadConnections,
    
    // Expose the connections map for testing/debugging
    sseConnections
};
