import express from 'express';
import manualQuestionController from '../controller/manualQuestionController.js';
import authMiddleware from '../helpers/authMiddleware.js';

const router = express.Router();

// All routes require authentication AND staff role (ADMIN or LECTURER).
// Lecturers get limited access: question management only.
router.use(authMiddleware.requireSignin, authMiddleware.isLecturerOrAdmin);

// Create a new question (MCQ or Essay)
router.post('/questions', manualQuestionController.createQuestion);

// Get all questions for an exam
router.get('/questions/:examId', manualQuestionController.getQuestionsByExam);

// Update a question
router.put('/questions/:questionId', manualQuestionController.updateQuestion);

// Delete a question
router.delete('/questions/:questionId', manualQuestionController.deleteQuestion);

// Export all questions of an exam as a re-importable CSV file
router.get('/export/:examId', manualQuestionController.exportQuestionsAsCSV);

export default router;
