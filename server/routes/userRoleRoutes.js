import express from 'express';
import userRoleController from '../controller/userRoleController.js';
import authMiddleware from '../helpers/authMiddleware.js';

const router = express.Router();

// All routes require authentication and admin role
router.use(authMiddleware.requireSignin);

// Get all users with their roles (for display)
router.get('/users', userRoleController.getAllUsersWithRoles);

// Update a user's role
router.put('/user-role', userRoleController.updateUserRole);

// Get audit logs for admin actions
router.get('/audit-logs', userRoleController.getAuditLogs);

export default router;
