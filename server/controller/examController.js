import prisma from '../helpers/prisma.js';
import pkg from 'bson-objectid';
const { default: ObjectId } = pkg;
import * as fastcsv from 'fast-csv';

// Generate a BSON-ObjectID (MongoDB ID) for usage
const generatedId = new ObjectId().toHexString();

// Create Exam 
const createExam = async (req, res) => {
    const { questions, durationMinutes, subject } = req.body;

    try {
        const createdExam = await prisma.exam.create({
            data: {
                questions: {
                    createMany: {
                        data: questions.map((question) => ({
                            ...question,
                            id: new ObjectId().toHexString(),
                        })),


                    }
                },
                durationMinutes,
                subject,
            }
        });

        res.status(200).json(createdExam);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    } 

}

// ============================================
// NEW: Smart CSV Parser - Supports Both Old & New Formats
// 
// OLD FORMAT: "A: Option A text; B: Option B text; C: Option C text"
//   → Stored as array: ["A: Option A text", "B: Option B text", ...]
//
// NEW FORMAT: "A|Option A text;B|Option B text;C|Option C text"  
//   → Stored as JSON object: {"A": "Option A text", "B": "Option B text", ...}
//
// AUTO-DETECTION: If option contains "|" it's new format, otherwise old format
// ============================================

/**
 * Parse options string into appropriate format based on content detection
 */
const parseOptions = (optionsString) => {
    if (!optionsString || typeof optionsString !== 'string') return [];
    
    const trimmed = optionsString.trim();
    if (!trimmed) return [];
    
    // Split by semicolon to get individual options
    const rawOptions = trimmed.split(';').map(opt => opt.trim()).filter(Boolean);
    
    if (rawOptions.length === 0) return [];
    
    // Check if ANY option uses the new pipe format (A|text)
    const isNewFormat = rawOptions.some(opt => opt.includes('|'));
    
    if (isNewFormat) {
        // NEW FORMAT: {"A": "Option A text", "B": "Option B text"}
        return rawOptions.reduce((acc, optionStr) => {
            const parts = optionStr.split('|');
            if (parts.length >= 2) {
                const label = parts[0].trim().toUpperCase(); // A, B, C, D, E
                const text = parts.slice(1).join('|').trim(); // Handle pipes in text itself
                acc[label] = text;
            }
            return acc;
        }, {});
    } else {
        // OLD FORMAT: ["A: Option A text", "B: Option B text"] (backward compatible)
        return rawOptions.map(opt => opt.trim());
    }
};

// Parses the csv file 
const parseCSV = async (buffer) => {
    try {
        const exams = [];

        const csvStream = fastcsv.parseString(buffer.toString(), { headers: true });

        for await (const row of csvStream) {
            // Extract exam-level settings with safe defaults
            // essayModuleEnabled defaults to false — existing MCQ-only CSVs work unchanged
            const essayModuleEnabled = row.essayModuleEnabled !== undefined 
                && row.essayModuleEnabled.toString().trim().toLowerCase() === 'true'
                ? true 
                : false;
            
            const essayMaxScore = row.essayMaxScore 
                ? parseFloat(row.essayMaxScore) || 0
                : 0;

            const examData = {
                questions: [],
                durationMinutes: parseInt(row.durationMinutes),
                subject: row.subject,
                essayModuleEnabled,    // Optional — defaults to false for backward compatibility
                essayMaxScore          // Optional — defaults to 0
            };

            const question = {
                text: row.text,
                options: parseOptions(row.options), // NEW smart parser
                correctAnswer: row.correctAnswer,
                image: row.image || null,
                questionType: row.questionType || 'MCQ', // FIX: Set type so checkpoint score calc works
            };

            examData.questions.push(question);
            exams.push(examData);
        }

        console.log('Parsed exam data:', JSON.stringify(exams.map(e => ({
            subject: e.subject,
            durationMinutes: e.durationMinutes,
            essayModuleEnabled: e.essayModuleEnabled,
            essayMaxScore: e.essayMaxScore,
            questionCount: e.questions.length
        })), null, 2));
        return exams;
    } catch (err) {
        console.error('Error parsing CSV:', err);
        throw err;
    }
};



const createExamFromCSV = async (req, res) => {
    const examsBuffer = req.file.buffer;

    try {
        const exams = await parseCSV(examsBuffer);

        if (exams.length === 0) {
            throw new Error('No exams parsed from CSV');
        }

        const firstExamData = exams[0]; // Use the first exam data for creating the exam
        const createdExam = await prisma.exam.create({
            data: {
                durationMinutes: firstExamData.durationMinutes,
                subject: firstExamData.subject,
                essayModuleEnabled: firstExamData.essayModuleEnabled ?? false,  // Default to false
                essayMaxScore: firstExamData.essayMaxScore || 0,
                questions: {
                    createMany: {
                        data: exams.flatMap((examData) =>
                            examData.questions.map((question) => ({
                                ...question,
                                id: new ObjectId().toHexString(),
                            }))
                        ),
                    },
                },
            },
        });

        res.status(200).json({ 
            message: 'Exam created successfully', 
            data: createdExam,
            metadata: {
                essayModuleEnabled: createdExam.essayModuleEnabled,
                essayMaxScore: createdExam.essayMaxScore || 0
            }
        });
    } catch (err) {
        console.error('Error creating exam:', err);
        res.status(500).json({ err: 'Internal Server Error' });
    } 
};

//Get an Exam by its Id
const getExamById = async (req, res) => {
    const examId = req.params.id;
    try {
        const exam = await prisma.exam.findUnique({
            where: { id: examId },
            include: { questions: true },
        });

        if (!exam) {
            console.log("exam with specific id not found");
            return res.status(404).json({ error: "Exam not found" })
        }

        return res.status(200).json(exam);

    } catch (err) {
        console.error("Error getting exam by ID", err);
        res.status(500).json({ error: "Internal server error" });
    } 
}


// Update an exam 

const updateExam = async (req, res) => {
    const examId = req.params.id;

    const { questions, durationMinutes, subject } = req.body;
    try {
        const updatedExam = await prisma.exam.update({
            where: { id: examId },
            data: {
                questions: {
                    updateMany: questions.map((question) => ({
                        where: { id: question.id }, // Provide the question ID for updating
                        data: { ...question },
                    })),

                },
                durationMinutes,
                subject,
            },
            include: { questions: true },
        });
        return res.status(200).json(updateExam);

    } catch (err) {
        console.error(err);
        return res.status(500).json({ error: "Internal server error" });
    } 
}


//Delete associated questions
// const deleteQuestionsForExam = async (examId) => {
//     try {

//         await prisma.answeredQuestion.deleteMany({
//             where: {examInProgressId: examId },
//         });

//         await prisma.question.deleteMany({
//             where: { examId: examId },
//         });

//         console.log(`Questions for Exam ${examId} deleted successfully`);
//     } catch (error) {
//         console.error(`Error deleting questions for Exam ${examId}:`, error);
//         throw error;
//     } 
// };

const deleteQuestionsForExam = async (examId) => {
    try {
        // First, find all questions for the exam
        const questions = await prisma.question.findMany({
            where: { examId: examId },
        });

        const questionIds = questions.map(question => question.id);

        // Delete all AnsweredQuestions related to the found questions
        await prisma.answeredQuestion.deleteMany({
            where: {
                questionId: { in: questionIds }
            }
        });

        // Now delete the questions themselves
        await prisma.question.deleteMany({
            where: { examId: examId },
        });

        console.log(`Questions and related AnsweredQuestions for Exam ${examId} deleted successfully`);
    } catch (error) {
        console.error(`Error deleting questions for Exam ${examId}:`, error);
        throw error;
    }
};


const deleteExamInProgressForExam = async (examId) => {
    try {
        // Delete all ExamInProgress records related to the exam
        await prisma.examInProgress.deleteMany({
            where: {
                examId: examId,
            },
        });

        console.log(`ExamInProgress records for Exam ${examId} deleted successfully`);
    } catch (error) {
        console.error(`Error deleting ExamInProgress records for Exam ${examId}:`, error);
        throw error;
    }
};



const deleteUserExamResultsForExam = async (examId) => {
    try {
        // Delete all UserExamResult records related to the exam
        await prisma.userExamResult.deleteMany({
            where: {
                examId: examId,
            },
        });

        console.log(`UserExamResult records for Exam ${examId} deleted successfully`);
    } catch (error) {
        console.error(`Error deleting UserExamResult records for Exam ${examId}:`, error);
        throw error;
    }
};




// Delete an exam by Id 
// const deleteExam = async (req, res) => {
//     const examId = req.params.id;
//     console.log(examId);
//     try {

//         // Delete associated questions
//         await deleteQuestionsForExam(examId);

//         const deletedExam = await prisma.exam.delete({
//             where: { id: examId },
//             include: { questions: true }, // Include associated questions
//         });

//         if (!deletedExam) {
//             return res.json({ Error: "Exam not found" });
//         }

//         return res.status(200).json(deletedExam);

//     } catch (err) {
//         console.error('Error deleting exam:', err);

//         return res.status(500).json({ error: "Internal Server Error" });
//     } 
// }

const deleteExam = async (req, res) => {
    const examId = req.params.id;
    console.log(examId);
    try {
         // Delete associated questions (and their answered questions)
         await deleteQuestionsForExam(examId);

          // Delete associated ExamInProgress records
        await deleteExamInProgressForExam(examId);

        // Delete associated UserExamResult records
        await deleteUserExamResultsForExam(examId);

        // Delete the exam itself
        const deletedExam = await prisma.exam.delete({
            where: { id: examId },
        });

        if (!deletedExam) {
            return res.json({ Error: "Exam not found" });
        }

        return res.status(200).json(deletedExam);

    } catch (err) {
        console.error('Error deleting exam:', err);
        return res.status(500).json({ error: "Internal Server Error" });
    } 
};




const getAllExams = async (req, res) => {

    try {
        // Check if user is authenticated and get their role from token
        const authHeader = req.headers.authorization;
        let isAdminOrLecturer = false;
        
        if (authHeader && authHeader.startsWith('Bearer ')) {
            try {
                const jwt = require('jsonwebtoken');
                const token = authHeader.split(' ')[1];
                const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
                isAdminOrLecturer = decoded.role === 'ADMIN' || decoded.role === 'LECTURER';
            } catch (e) {
                // Token invalid, treat as unauthenticated
            }
        }

        // Admins and lecturers see all exams, students only see active ones
        const whereClause = isAdminOrLecturer ? {} : { isActive: true };

        const exams = await prisma.exam.findMany({
            where: whereClause,
            include: {
                questions: true,
            }
        });

        if (!exams || exams.length === 0) {
            return res.json({ Error: "No Exam was found" });
        }

        return res.json(exams);
    } catch (error) {
        console.error("Error fetching exams", error);
        res.status(500).json({ Error: "Internal Server Error" });
    } 
}

// Create Exam without questions (for manual creation flow)
const createExamWithoutQuestions = async (req, res) => {
    const { subject, durationMinutes, essayModuleEnabled, essayMaxScore } = req.body;

    if (!subject || !durationMinutes) {
        return res.status(400).json({ error: "Subject and duration are required" });
    }

    try {
        const createdExam = await prisma.exam.create({
            data: {
                subject,
                durationMinutes: parseInt(durationMinutes),
                essayModuleEnabled: essayModuleEnabled || false,
                essayMaxScore: parseFloat(essayMaxScore) || 0,
                isActive: true // New exams are active by default
            },
            select: {
                id: true,
                subject: true,
                durationMinutes: true,
                essayModuleEnabled: true,
                essayMaxScore: true,
                isActive: true
            }
        });

        return res.status(201).json({ 
            message: "Exam created successfully",
            exam: createdExam 
        });
    } catch (error) {
        console.error('Error creating exam:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}


export default {
    createExam, parseCSV, createExamFromCSV, getExamById,
    updateExam, deleteExam, getAllExams, createExamWithoutQuestions,
}

