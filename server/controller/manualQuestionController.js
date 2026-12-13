import prisma from '../helpers/prisma.js';
import logger from '../helpers/logger.js';

/**
 * Create a single MCQ or Essay question manually
 */
const createQuestion = async (req, res) => {
    const { examId, text, options, correctAnswer, referenceAnswer, questionType, image } = req.body;

    // Validate required fields
    if (!examId || !text) {
        return res.status(400).json({ error: "Exam ID and question text are required" });
    }

    // Validate exam exists
    const exam = await prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) {
        return res.status(404).json({ error: "Exam not found" });
    }

    let questionData = {
        text,
        examId,
        questionType: questionType || 'MCQ'
    };

    // Add image if provided (optional)
    if (image && image.trim()) {
        questionData.image = image.trim();
    }

    // MCQ validation
    if (questionData.questionType === 'MCQ') {
        if (!options || !Array.isArray(options) || options.length < 2) {
            return res.status(400).json({ error: "MCQ questions require at least 2 options" });
        }

        // Validate correct answer is one of the option letters (A, B, C, D, E)
        const validLetters = ['A', 'B', 'C', 'D', 'E'];
        if (!correctAnswer || !validLetters.includes(correctAnswer.toUpperCase())) {
            return res.status(400).json({ error: "Correct answer must be A, B, C, D, or E" });
        }

        // Build options object with letters
        const optionsObj = {};
        const letters = ['A', 'B', 'C', 'D', 'E'];
        options.forEach((opt, index) => {
            if (index < 5) {
                optionsObj[letters[index]] = opt;
            }
        });

        questionData.options = optionsObj;
        questionData.correctAnswer = correctAnswer.toUpperCase();
    } 
    // Essay validation
    else if (questionData.questionType === 'ESSAY') {
        if (!referenceAnswer) {
            return res.status(400).json({ error: "Essay questions require a reference answer" });
        }
        questionData.referenceAnswer = referenceAnswer;
    }

    try {
        const question = await prisma.question.create({
            data: questionData,
            include: { exam: true }
        });

        logger.info('Question created manually', { 
            questionId: question.id, 
            examId, 
            questionType: question.questionType 
        });

        return res.status(201).json({ 
            message: "Question created successfully",
            question 
        });
    } catch (error) {
        console.error('Error creating question:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get all questions for an exam
 */
const getQuestionsByExam = async (req, res) => {
    const { examId } = req.params;

    try {
        const questions = await prisma.question.findMany({
            where: { examId },
            orderBy: { id: 'asc' }
        });

        return res.status(200).json(questions);
    } catch (error) {
        console.error('Error fetching questions:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Delete a question
 */
const deleteQuestion = async (req, res) => {
    const { questionId } = req.params;

    try {
        await prisma.question.delete({
            where: { id: questionId }
        });

        logger.info('Question deleted', { questionId });

        return res.status(200).json({ message: "Question deleted successfully" });
    } catch (error) {
        console.error('Error deleting question:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Update a question
 */
const updateQuestion = async (req, res) => {
    const { questionId } = req.params;
    const { text, options, correctAnswer, referenceAnswer, questionType, image } = req.body;

    try {
        // Get existing question to determine type
        const existingQuestion = await prisma.question.findUnique({
            where: { id: questionId }
        });

        if (!existingQuestion) {
            return res.status(404).json({ error: "Question not found" });
        }

        let updateData = {};

        if (text !== undefined) updateData.text = text;
        
        // Update image if provided (optional)
        if (image !== undefined) {
            updateData.image = image.trim() || null;
        }
        
        // Handle type-specific fields
        if (questionType === 'MCQ' || existingQuestion.questionType === 'MCQ') {
            if (options) {
                const letters = ['A', 'B', 'C', 'D', 'E'];
                const optionsObj = {};
                options.forEach((opt, index) => {
                    if (index < 5) {
                        optionsObj[letters[index]] = opt;
                    }
                });
                updateData.options = optionsObj;
            }
            if (correctAnswer) {
                updateData.correctAnswer = correctAnswer.toUpperCase();
            }
        }

        if (questionType === 'ESSAY' || existingQuestion.questionType === 'ESSAY') {
            if (referenceAnswer !== undefined) {
                updateData.referenceAnswer = referenceAnswer;
            }
        }

        const updatedQuestion = await prisma.question.update({
            where: { id: questionId },
            data: updateData
        });

        return res.status(200).json({ 
            message: "Question updated successfully",
            question: updatedQuestion
        });
    } catch (error) {
        console.error('Error updating question:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

// ============================================
// EXPORT QUESTIONS AS CSV (Admin / Lecturer)
// Produces a file in the SAME format the importer expects
// (see exam-question-format.txt), so an exported exam can be
// re-uploaded without manual editing.
// Columns: subject,durationMinutes,text,options,correctAnswer,image,examId,questionType
// ============================================

/** Escape a single CSV field per RFC 4180 */
const csvField = (value) => {
    const str = value == null ? '' : String(value);
    if (/[",\r\n]/.test(str)) {
        return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
};

/** Convert stored options (JSON object OR legacy array) back to importable string */
const serializeOptions = (options) => {
    if (!options) return '';
    // NEW format: { "A": "text", "B": "text" } -> "A|text;B|text"
    if (typeof options === 'object' && !Array.isArray(options)) {
        return Object.entries(options)
            .map(([label, text]) => `${csvField(label)}|${csvField(text)}`)
            .join(';');
    }
    // LEGACY format: ["A: text", "B: text"] -> keep as-is
    if (Array.isArray(options)) {
        return options.map(o => csvField(String(o))).join('; ');
    }
    return csvField(options);
};

const exportQuestionsAsCSV = async (req, res) => {
    try {
        const { examId } = req.params;

        const exam = await prisma.exam.findUnique({
            where: { id: examId },
            include: { questions: { orderBy: { createdAt: 'asc' } } }
        });

        if (!exam) {
            return res.status(404).json({ error: "Exam not found" });
        }

        const header = 'subject,durationMinutes,text,options,correctAnswer,image,examId,questionType';
        const rows = (exam.questions || []).map(q => [
            csvField(exam.subject),
            csvField(exam.durationMinutes),
            csvField(q.text),
            serializeOptions(q.options),
            csvField(q.correctAnswer),
            csvField(q.image),
            csvField(exam.id),
            csvField(q.questionType || 'MCQ')
        ].join(','));

        const csvContent = [header, ...rows].join('\r\n') + '\r\n';

        // Sanitize subject for a safe filename
        const safeSubject = String(exam.subject).replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '_') || 'exam';

        logger.info('Questions CSV exported', { examId, count: rows.length });

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeSubject}-questions.csv"`);
        return res.status(200).send(csvContent);
    } catch (error) {
        console.error('Error exporting questions as CSV:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

export default {
    createQuestion,
    getQuestionsByExam,
    deleteQuestion,
    updateQuestion,
    exportQuestionsAsCSV
};
