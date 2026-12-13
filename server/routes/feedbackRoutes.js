import express from 'express';
import feedbackController from '../controller/feedbackController.js';
import authMiddleware from '../helpers/authMiddleware.js';

const router = express.Router();

// GET /api/feedback - Get all feedback (admin)
router.get('/', authMiddleware.requireSignin, feedbackController.getAllFeedback);

// GET /api/feedback/:id - Get single feedback
router.get('/:id', authMiddleware.requireSignin, feedbackController.getFeedbackById);

// POST /api/feedback - Create new feedback (any logged-in user)
router.post('/', authMiddleware.requireSignin, feedbackController.createFeedback);

// DELETE /api/feedback/:id - Delete feedback (admin only)
router.delete('/:id', authMiddleware.requireSignin, feedbackController.deleteFeedback);

export default router;
