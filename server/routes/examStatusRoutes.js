import express from 'express';
import examStatusController from '../controller/examStatusController.js';
import authMiddleware from '../helpers/authMiddleware.js';

const router = express.Router();

// All routes require authentication and admin role
router.use(authMiddleware.requireSignin);

// Toggle exam active/inactive status
router.put('/exam-status', examStatusController.toggleExamStatus);

// Get all exams with their active status (for admin)
router.get('/exams-with-status', examStatusController.getAllExamsWithStatus);

export default router;
