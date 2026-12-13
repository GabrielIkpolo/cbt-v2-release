import prisma from '../helpers/prisma.js';
import * as fastcsv from 'fast-csv';
import pkg from 'bson-objectid';

const { default: ObjectId } = pkg; // Alias the default export as ObjectId

// ============================================
// Smart Options Parser - Supports Both Old & New Formats
// OLD: "A: text; B: text" → array
// NEW: "A|text;B|text" → JSON object {"A": "text", "B": "text"}
// ============================================

const parseOptions = (optionsString) => {
    if (!optionsString || typeof optionsString !== 'string') return [];
    
    const trimmed = optionsString.trim();
    if (!trimmed) return [];
    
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
                const text = parts.slice(1).join('|').trim();
                acc[label] = text;
            }
            return acc;
        }, {});
    } else {
        // OLD FORMAT: ["A: Option A text", "B: Option B text"] (backward compatible)
        return rawOptions.map(opt => opt.trim());
    }
};

// Function for parsing csv
const parseCSV = async (buffer) => {
    try {
        const questions = [];

        const csvStream = fastcsv.parseString(buffer.toString(), { headers: true });

        for await (const row of csvStream) {
            row.options = parseOptions(row.options); // NEW smart parser
            questions.push(row);
        }

        console.log('Parsed questions:', questions);
        return questions;
    } catch (err) {
        console.error('Error parsing CSV:', err);
        throw err;
    }
}

const createQuestionFromCSV = async (req, res) => {
    try {
        const questionsBuffer = req.file.buffer;

        console.log('CSV buffer:', questionsBuffer); // Logging buffer content

        const questions = await parseCSV(questionsBuffer);

        if (questions.length === 0) {
            throw new Error('No questions parsed from CSV'); // Explicit error for empty array
        }

        const generatedId = new ObjectId().toHexString(); // generated id for all questions
        const createdQuestions = await prisma.question.createMany({
            data: questions.map(questionData => ({
                ...questionData,
                examId: generatedId,
            })),
        });

        res.status(200).json({ message: 'Questions created successfully', data: createdQuestions });
    } catch (err) {
        console.error('Error creating questions:', err);
        res.status(500).json({ err: 'Internal Server Error' });
    }
}


export default { parseCSV, createQuestionFromCSV }









