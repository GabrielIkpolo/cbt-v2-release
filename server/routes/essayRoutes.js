/**
 * Essay Routes — Phase 5: Theory/Essay Questions with LLM Grading
 * 
 * API endpoints for essay answer submission, grading, and review.
 */

import express from 'express';
import essayController from '../controller/essayController.js';
import authMiddleware from '../helpers/authMiddleware.js';

const router = express.Router();

// All essay routes require authentication
router.use(authMiddleware.requireSignin);

// ============================================
// Student Routes — Submit & Retrieve Essay Answers
// ============================================

/**
 * POST /api/essays/submit
 * Submit an essay answer during exam
 * Body: { examInProgressId, questionId, studentText }
 */
router.post('/submit', essayController.submitEssayAnswer);

/**
 * GET /api/essays/exam/:examInProgressId
 * Get all essay answers for an exam in progress
 * Query params: page, pageSize, status (PENDING/GRADED/REVIEWED)
 */
router.get('/exam/:examInProgressId', essayController.getEssayAnswers);

/**
 * GET /api/essays/:essayAnswerId
 * Get details of a specific essay answer
 */
router.get('/:essayAnswerId', essayController.getEssayAnswerDetail);

// ============================================
// Grading Routes — Trigger LLM Grading
// ============================================

/**
 * POST /api/essays/:essayAnswerId/grade
 * Trigger LLM grading for an essay answer
 * Body: { forceRegrade: boolean } (optional)
 */
router.post('/:essayAnswerId/grade', essayController.triggerEssayGrading);

/**
 * POST /api/essays/exam/:examInProgressId/batch-grade
 * Batch grade all pending essays for an exam in progress
 */
router.post('/exam/:examInProgressId/batch-grade', essayController.batchGradeEssays);

// ============================================
// Human Grade Override — Lecturer/Admin Only
// ============================================

/**
 * POST /api/essays/:essayAnswerId/human-grade
 * Submit a human grade override for an essay answer
 * Body: { humanGrade (0-100), feedback? }
 */
router.post('/:essayAnswerId/human-grade', essayController.submitHumanGrade);

// ============================================
// Audit Trail — View Grade Change History
// ============================================

/**
 * GET /api/essays/:essayAnswerId/audit
 * Get full audit log of all grade changes for an essay answer
 * Query params: page, pageSize
 */
router.get('/:essayAnswerId/audit', essayController.getEssayAuditLog);

export default router;
