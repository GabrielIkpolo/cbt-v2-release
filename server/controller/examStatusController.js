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
                userId: null, // Not applicable for exam actions
                userEmail: '',
                userName: '',
                oldRole: null,
                newRole: null,
                examId: data.examId || null,
                examSubject: data.examSubject || null,
                performedBy,
                performedByName
            }
        });
    } catch (error) {
        console.error('Error creating audit log:', error);
    }
};

/**
 * Toggle exam active/inactive status
 */
const toggleExamStatus = async (req, res) => {
    const { examId, isActive } = req.body;

    if (!examId || typeof isActive !== 'boolean') {
        return res.status(400).json({ error: "Exam ID and isActive boolean are required" });
    }

    try {
        // Get the admin performing this action from the request (set by auth middleware)
        const adminId = req.user?.id;
        const adminName = req.user?.name || 'Unknown Admin';

        if (!adminId) {
            return res.status(401).json({ error: "Admin authentication required" });
        }

        // Check if exam exists
        const existingExam = await prisma.exam.findUnique({
            where: { id: examId },
            select: { subject: true, isActive: true }
        });

        if (!existingExam) {
            return res.status(404).json({ error: "Exam not found" });
        }

        // Toggle the status (if currently active, make inactive and vice versa)
        const newStatus = !existingExam.isActive;
        
        const updatedExam = await prisma.exam.update({
            where: { id: examId },
            data: { isActive: newStatus },
            select: {
                id: true,
                subject: true,
                isActive: true,
                durationMinutes: true,
                essayModuleEnabled: true,
                essayMaxScore: true
            }
        });

        logger.info(`Exam ${newStatus ? 'activated' : 'deactivated'}`, { 
            examId, 
            subject: existingExam.subject,
            newStatus 
        });

        // Create audit log entry
        await createAuditLog(
            newStatus ? 'EXAM_ACTIVATED' : 'EXAM_DEACTIVATED',
            adminId,
            adminName,
            {
                examId,
                examSubject: existingExam.subject
            }
        );

        return res.status(200).json({ 
            message: `Exam ${newStatus ? 'activated' : 'deactivated'} successfully`,
            exam: updatedExam
        });
    } catch (error) {
        console.error('Error toggling exam status:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get all exams with their active status
 */
const getAllExamsWithStatus = async (req, res) => {
    try {
        const exams = await prisma.exam.findMany({
            select: {
                id: true,
                subject: true,
                isActive: true,
                durationMinutes: true,
                essayModuleEnabled: true,
                essayMaxScore: true,
                totalExamsTaken: true
            },
            orderBy: { id: 'desc' }
        });

        return res.status(200).json(exams);
    } catch (error) {
        console.error('Error fetching exams with status:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

export default {
    toggleExamStatus,
    getAllExamsWithStatus
};
