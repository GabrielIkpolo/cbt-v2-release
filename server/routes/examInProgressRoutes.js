import express from "express";
import examInProgressController from "../controller/examInProgressController.js";
import authMiddleware from "../helpers/authMiddleware.js";



// Initialise the router 
const router = express.Router();

// Defined routes 
router.post('/exam-in-progress', examInProgressController.createExamInProgress);
router.get('/exam-in-progress/:id', examInProgressController.getExamInProgressById);
router.put('/exam-in-progress/:id', examInProgressController.updateExamInProgress);
router.delete('/exam-in-progress/:id', examInProgressController.deleteExamInProgressById);
router.get('/exam-in-progress', authMiddleware.requireSignin, examInProgressController.getAllExamInProgress);
// Get active exam in progress for a specific user+exam (for timer calibration on refresh)
router.get('/exam-in-progress/user/:userId/:examId', examInProgressController.getUserActiveExamInProgress);

router.put('/', examInProgressController.checkAnswer);
router.post('/', examInProgressController.saveUserResponse);
router.delete('/', examInProgressController.deleteAllExamInProgress);


// The NowGetAllExam in progress other route (requires authentication)
router.get('/all-exams-in-progress', authMiddleware.requireSignin,
    examInProgressController.nowGetAllExamInProgress);

// ============================================
// HYBRID ARCHITECTURE - Checkpoint Endpoint
// Receives batched answers from client (every 10s auto-save + every 5min checkpoint)
// ============================================
router.post('/checkpoint', examInProgressController.saveCheckpoint);

// ============================================
// RESET EXAM PROGRESS — Admin Functions
// ============================================
router.post('/reset-user-exam-progress', authMiddleware.requireSignin, examInProgressController.resetUserExamProgress);
router.post('/reset-all-exam-progress', authMiddleware.requireSignin, examInProgressController.resetAllExamProgress);

// ============================================
// SECURITY EVENTS — Anti-Cheat Logging
// ============================================
router.post('/security-events', examInProgressController.recordSecurityEvents);

// ============================================
// STUDENT LOGOUT DURING EXAM — Preserves answers & notifies admin
// Called when a student logs out before submitting their exam
// ============================================
router.post('/student-logout', examInProgressController.handleStudentLogout);

export default router;


