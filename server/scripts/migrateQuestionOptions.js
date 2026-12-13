/**
 * Data Migration Script: Convert Question Options from Array to JSON Object Format
 * 
 * OLD FORMAT (Array): ["A: Option A text", "B: Option B text", "C: Option C text"]
 * NEW FORMAT (Object): {"A": "Option A text", "B": "Option B text", "C": "Option C text"}
 * 
 * Run this ONCE after deploying the new schema. It will convert all existing questions.
 * 
 * Usage: node scripts/migrateQuestionOptions.js
 */

import prisma from '../helpers/prisma.js';

/**
 * Convert an array-format option to JSON object format
 * Input:  ["A: Option A text", "B: Option B text"]
 * Output: {"A": "Option A text", "B": "Option B text"}
 */
const convertArrayToJsonObject = (optionsArray) => {
    if (!Array.isArray(optionsArray)) return optionsArray; // Already in correct format
    
    const result = {};
    
    for (const option of optionsArray) {
        if (typeof option === 'string') {
            // Try to extract label from "A: text" or "A|text" format
            const match = option.match(/^([A-E])[:|\s]+(.+)$/i);
            if (match) {
                result[match[1].toUpperCase()] = match[2].trim();
            } else {
                // If no label found, use index-based labels
                const index = optionsArray.indexOf(option);
                result[String.fromCharCode(65 + index)] = option.trim(); // A=65 in ASCII
            }
        }
    }
    
    return Object.keys(result).length > 0 ? result : optionsArray;
};

/**
 * Main migration function
 */
async function migrateQuestionOptions() {
    console.log('🚀 Starting question options migration...');
    console.log('⏳ This may take a while depending on the number of questions.\n');
    
    try {
        // Get all questions
        const allQuestions = await prisma.question.findMany({
            select: {
                id: true,
                options: true,
                correctAnswer: true
            }
        });
        
        console.log(`📊 Found ${allQuestions.length} questions to process.\n`);
        
        let convertedCount = 0;
        let skippedCount = 0;
        let errorCount = 0;
        
        for (const question of allQuestions) {
            try {
                // Check if options is already an object (new format) or array (old format)
                const isArrayFormat = Array.isArray(question.options);
                
                if (!isArrayFormat) {
                    skippedCount++;
                    continue; // Already in new format, skip
                }
                
                // Convert array to JSON object
                const newOptions = convertArrayToJsonObject(question.options);
                
                // Update the question with new options format
                await prisma.question.update({
                    where: { id: question.id },
                    data: { options: newOptions }
                });
                
                convertedCount++;
                
                if (convertedCount % 50 === 0) {
                    console.log(`   Processed ${convertedCount}/${allQuestions.length} questions...`);
                }
            } catch (error) {
                console.error(`❌ Error migrating question ${question.id}:`, error.message);
                errorCount++;
            }
        }
        
        console.log('\n✅ Migration completed!');
        console.log(`   ✅ Converted: ${convertedCount} questions`);
        console.log(`   ⏭️  Skipped (already new format): ${skippedCount} questions`);
        console.log(`   ❌ Errors: ${errorCount} questions`);
        
    } catch (error) {
        console.error('💥 Migration failed:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Run migration if this script is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    migrateQuestionOptions();
}

export default migrateQuestionOptions;
