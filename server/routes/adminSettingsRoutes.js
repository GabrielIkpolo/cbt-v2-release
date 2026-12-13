import express from 'express';
import adminSettingsController from '../controller/adminSettingsController.js';
import authMiddleware from '../helpers/authMiddleware.js';

const router = express.Router();

// ============================================
// PUBLIC ROUTES (No authentication required)
// These are needed for the registration page
// ============================================
router.get('/schools/cascade', adminSettingsController.getRegistrationCascade);
router.get('/schools', adminSettingsController.getAllSchools);

// All other routes require authentication and admin role
router.use(authMiddleware.requireSignin);
router.post('/schools', adminSettingsController.createSchool);  // ← Added missing route
router.get('/schools/:id', adminSettingsController.getSchoolById);
router.put('/schools/:id', adminSettingsController.updateSchool);
router.delete('/schools/:id', adminSettingsController.deleteSchool);

// ============================================
// FACULTY ROUTES
// ============================================
router.post('/faculties', adminSettingsController.createFaculty);
router.get('/faculties', adminSettingsController.getAllFaculties);
router.get('/faculties/school/:schoolId', adminSettingsController.getFacultiesBySchool);
router.put('/faculties/:id', adminSettingsController.updateFaculty);
router.delete('/faculties/:id', adminSettingsController.deleteFaculty);

// ============================================
// DEPARTMENT ROUTES
// ============================================
router.post('/departments', adminSettingsController.createDepartment);
router.get('/departments', adminSettingsController.getAllDepartments);
router.get('/departments/faculty/:facultyId', adminSettingsController.getDepartmentsByFaculty);
router.put('/departments/:id', adminSettingsController.updateDepartment);
router.delete('/departments/:id', adminSettingsController.deleteDepartment);

export default router;
