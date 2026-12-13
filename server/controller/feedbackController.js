import prisma from '../helpers/prisma.js';

/**
 * Get all feedback (admin view)
 */
const getAllFeedback = async (req, res) => {
    try {
        const feedback = await prisma.feedback.findMany({
            orderBy: { createdAt: 'desc' },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    }
                }
            }
        });
        
        return res.json(feedback);
    } catch (error) {
        console.error('Error fetching feedback:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Get single feedback by ID
 */
const getFeedbackById = async (req, res) => {
    try {
        const feedback = await prisma.feedback.findUnique({
            where: { id: req.params.id },
        });
        
        if (!feedback) {
            return res.status(404).json({ error: 'Feedback not found' });
        }
        
        return res.json(feedback);
    } catch (error) {
        console.error('Error fetching feedback:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Create new feedback
 */
const createFeedback = async (req, res) => {
    try {
        const { userId, userName, userEmail, subject, category, message, rating } = req.body;
        
        if (!subject || !message) {
            return res.status(400).json({ error: 'Subject and message are required' });
        }
        
        const feedback = await prisma.feedback.create({
            data: {
                userId,
                userName,
                userEmail,
                subject,
                category: category || 'general',
                message,
                rating: rating || 5,
            },
        });
        
        return res.status(201).json(feedback);
    } catch (error) {
        console.error('Error creating feedback:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Delete feedback (admin only)
 */
const deleteFeedback = async (req, res) => {
    try {
        await prisma.feedback.delete({
            where: { id: req.params.id },
        });
        
        return res.json({ message: 'Feedback deleted successfully' });
    } catch (error) {
        console.error('Error deleting feedback:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

export default {
    getAllFeedback,
    getFeedbackById,
    createFeedback,
    deleteFeedback,
};
