import express from 'express';
import examResultController from '../controller/examResultController.js';



// Initialize Router 
const router = express.Router();


// ============================================
// EXAM RESULT ROUTES (Legacy ExamResult model)
// ============================================
router.post('/exam-results', examResultController.createExamResult);
router.get('/exam-results/:id', examResultController.getExamResultById);
router.put('/exam-results/:id', examResultController.updateExamResult);
router.delete('/exam-results/:id', examResultController.deleteExamResult);
router.get('/exam-results', examResultController.getAllExamResults);


// ============================================
// USER EXAM RESULT ROUTES (UserExamResult model)
// These handle the modern CBT exam flow
// ============================================

// Submit final exam result (POST with body containing userId, examId, responses)
router.post('/submit-final-exam-result', examResultController.submitExamResult);

// Get a single user's exam result by userId and examId
router.get('/get-user-exam-result/:userId/:examId', examResultController.getExamResultBySelectedUserIdAndExamId);

// Delete all user exam results
router.delete('/delete-all-user-exam-results', examResultController.deleteAllUserExamResults);

// Delete a single user exam result by ID
router.delete('/delete-user-exam-result/:id', examResultController.deleteUserExamResultById);


// ============================================
// USER SCORES & PAGINATED RESULTS
// ============================================

// Get all users with their exam scores
router.get('/all-users-with-scores', examResultController.getAllUsersWithExamScores);

// Get paginated results with filters (school/faculty/department/search)
router.get('/paginated-results', examResultController.getAllUsersWithExamScoresPaginated);

// Get single user details with their exam scores
router.get('/collate-single-user-result/:id', examResultController.getUserDetailsWithExamScores);


export default router;
