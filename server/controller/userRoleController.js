import prisma from '../helpers/prisma.js';
import logger from '../helpers/logger.js';

/**
 * Helper function to create an audit log entry
 */
const createAuditLog = async (action, performedBy, performedByName, data) => {
    try {
        await prisma.auditLog.create({
            data: {
                action,
                userId: data.userId || null,
                userEmail: data.userEmail || '',
                userName: data.userName || '',
                oldRole: data.oldRole || null,
                newRole: data.newRole || null,
                examId: data.examId || null,
                examSubject: data.examSubject || null,
                performedBy,
                performedByName
            }
        });
    } catch (error) {
        console.error('Error creating audit log:', error);
        // Don't fail the main operation if audit logging fails
    }
};

/**
 * Update a user's role (Student, Lecturer, Admin)
 */
const updateUserRole = async (req, res) => {
    const { userId, role } = req.body;

    if (!userId || !role) {
        return res.status(400).json({ error: "User ID and role are required" });
    }

    // Validate role
    const validRoles = ['STUDENT', 'LECTURER', 'ADMIN'];
    if (!validRoles.includes(role)) {
        return res.status(400).json({ error: `Invalid role. Must be one of: ${validRoles.join(', ')}` });
    }

    try {
        // Get the admin performing this action from the request (set by auth middleware)
        const adminId = req.user?.id;
        const adminName = req.user?.name || 'Unknown Admin';

        if (!adminId) {
            return res.status(401).json({ error: "Admin authentication required" });
        }

        // Check if user exists
        const existingUser = await prisma.user.findUnique({
            where: { id: userId }
        });

        if (!existingUser) {
            return res.status(404).json({ error: "User not found" });
        }

        // Only allow role changes (not self-updates to ADMIN)
        if (existingUser.id === adminId && role === 'ADMIN') {
            return res.status(403).json({ error: "Cannot grant yourself Admin role" });
        }

        const oldRole = existingUser.role;

        // Update the role
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: { role },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                registrationNumber: true
            }
        });

        logger.info(`User role updated`, { 
            userId, 
            oldRole, 
            newRole: role,
            userEmail: existingUser.email 
        });

        // Create audit log entry
        await createAuditLog('ROLE_CHANGED', adminId, adminName, {
            userId,
            userEmail: existingUser.email,
            userName: existingUser.name,
            oldRole,
            newRole: role
        });

        return res.status(200).json({ 
            message: "User role updated successfully",
            user: updatedUser
        });
    } catch (error) {
        console.error('Error updating user role:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get all users with their roles for the management page
 */
const getAllUsersWithRoles = async (req, res) => {
    try {
        const users = await prisma.user.findMany({
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                registrationNumber: true,
                level: true,
                school: { select: { name: true } },
                faculty: { select: { name: true } },
                department: { select: { name: true } },
                createdAt: true
            },
            orderBy: { createdAt: 'desc' }
        });

        return res.status(200).json(users);
    } catch (error) {
        console.error('Error fetching users with roles:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get audit logs for role changes and exam status changes (with pagination)
 */
const getAuditLogs = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const pageSize = parseInt(req.query.pageSize) || 20;
        const skip = (page - 1) * pageSize;

        // FIX: honour the `filter` query param sent by AuditLogViewer.
        // Previously it was ignored, so filtering by ROLE_CHANGED /
        // EXAM_ACTIVATED / EXAM_DEACTIVATED returned ALL logs.
        const actionFilter = req.query.filter;
        const whereClause = (actionFilter && actionFilter !== 'ALL')
            ? { action: actionFilter }
            : {};

        const [logs, total] = await Promise.all([
            prisma.auditLog.findMany({
                where: whereClause,
                orderBy: { timestamp: 'desc' },
                skip,
                take: pageSize
            }),
            prisma.auditLog.count({ where: whereClause })
        ]);

        return res.status(200).json({
            data: logs,
            page,
            pageSize,
            total,
            totalPages: Math.ceil(total / pageSize)
        });
    } catch (error) {
        console.error('Error fetching audit logs:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

export default {
    updateUserRole,
    getAllUsersWithRoles,
    getAuditLogs
};
