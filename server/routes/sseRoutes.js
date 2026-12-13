/**
 * SSE Routes — Phase 6: Server-Sent Events for Live Admin Monitoring
 * 
 * Endpoint for admin dashboards to receive real-time exam progress events.
 */

import express from 'express';
import sseService from '../services/sseService.js';
import logger from '../helpers/logger.js';
import authMiddleware from '../helpers/authMiddleware.js';

const router = express.Router();

/**
 * GET /api/sse/events
 * SSE endpoint for admin dashboards to receive live exam progress events.
 * 
 * Admins connect via EventSource: new EventSource('/api/sse/events')
 * 
 * Events received:
 * - answer_saved: Student saved an answer
 * - checkpoint_received: Checkpoint sync completed
 * - exam_submitted: Exam was submitted
 * - exam_timed_out: Exam timed out
 * - exam_started: Student started an exam
 */
router.get('/events', authMiddleware.requireSignin, (req, res) => {
    const adminId = req.user?.id || req.userId;
    
    logger.sseConnect(`SSE endpoint accessed`, { adminId });

    // Set SSE headers — must be sent immediately
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || 'http://localhost:5173');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    // Do NOT set Vary: Origin to avoid caching issues with credentials
    res.flushHeaders();

    // Register this connection
    sseService.addConnection(adminId, res);

    // Send initial ping to confirm connection
    res.write(`event: connected\ndata: ${JSON.stringify({ 
        message: 'SSE connection established',
        adminId,
        timestamp: new Date().toISOString()
    })}\n\n`);

    // Handle client disconnection
    req.on('close', () => {
        sseService.removeConnection(adminId, res);
        console.log(`[SSE] Connection closed for admin: ${adminId}`);
    });

    req.on('error', (error) => {
        console.error(`[SSE] Connection error for admin ${adminId}:`, error.message);
        sseService.removeConnection(adminId, res);
    });
});

export default router;
