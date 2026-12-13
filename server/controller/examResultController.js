import prisma from '../helpers/prisma.js';
import logger from '../helpers/logger.js';
import sseService from '../services/sseService.js';
import pkg from 'bson-objectid';
const { default: ObjectId } = pkg;

// Create exam result 
const createExamResult = async (req, res) => {
    const { studentId, examId, score, status } = req.body;
    try {

        const createdExamResult = await prisma.examResult.create({
            data: {
                student: { connect: { id: studentId } },
                exam: { connect: { id: examId } },
                score,
                status,
            },
        });
        return res.status(200).json({ createdExamResult });
    } catch (error) {
        console.error({ error });
        return res.status(500).json({ error: "Internal Server Error" });
    }

}


// Get exam result by id
const getExamResultById = async (req, res) => {
    const examResultId = req.params.id;
    try {
        const examResult = await prisma.examResult.findUnique({
            where: { id: examResultId },
            include: { student: true, exam: true },
        });

        if (!examResult) {
            return res.status(404).json({ error: "ExamResult not found" });
        }

        return res.status(200).json(examResult);

    } catch (error) {
        console.log(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
}

// Update ExamResult 
const updateExamResult = async (req, res) => {
    const examResultId = req.params.id;
    const { score, status } = req.body;

    try {
        const updatedExamResult = await prisma.examResult.update({
            where: { id: examResultId },
            data: {
                score,
                status,
            },
        });

        if (!updatedExamResult) {
            return res.status(404).json({ error: "ExamResult not found" });
        }

        return res.status(200).json(updatedExamResult);

    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
}


//Delete Exam Result by id
const deleteExamResult = async (req, res) => {
    const examId = req.params.id;

    try {
        const deletedExamResult = await prisma.examResult.delete({
            where: { id: examId },
        });

        if (!deletedExamResult) {
            return res.status(404).json({ error: "ExamResult not found" });
        }

        return res.status(200).json(deletedExamResult);

    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server error" });
    }
}


// Get all ExamResult 

const getAllExamResults = async (req, res) => {
    try {
        const allExamResults = await prisma.examResult.findMany();

        if (!allExamResults) {
            return res.status(404).json({ error: "ExamResults not found" });
        }

        return res.status(200).json(allExamResults);

    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }

}



//================ Using UserExamResultModel here ==================

const submitExamResult = async (req, res) => {
    const startTime = Date.now();
    const { userId, examId, userResponses, mcqResponses, essayResponses, totalAnswered, totalTimeSpent } = req.body;

    // Support both old format (userResponses) and new format (mcqResponses + essayResponses)
    const hasNewFormat = mcqResponses !== undefined || essayResponses !== undefined;
    const answersCountMCQ = mcqResponses ? Object.keys(mcqResponses).length : 0;
    const answersCountEssay = essayResponses ? Object.keys(essayResponses).length : 0;
    const totalAnswersFromClient = hasNewFormat 
        ? answersCountMCQ + answersCountEssay 
        : (userResponses ? Object.keys(userResponses).length : 0);

    logger.examSubmit('Student submitting final exam', { 
        userId, 
        examId, 
        format: hasNewFormat ? 'NEW (mcq+essay separated)' : 'OLD (combined)',
        mcqAnswers: answersCountMCQ,
        essayAnswers: answersCountEssay,
        totalAnswered: totalAnswered || totalAnswersFromClient,
        timeSpent: totalTimeSpent 
    });

    try {
        // Using a transaction to ensure all database operations succeed or fail together
        const userExamResult = await prisma.$transaction(async (prisma) => {
            // Fetch the most recent examInProgress record with exam details
            const examInProgress = await prisma.examInProgress.findFirst({
                where: { userId, examId },
                orderBy: { startTime: 'desc' },
                include: {
                    exam: { 
                        include: { 
                            questions: true 
                        } 
                    }
                }
            });

            if (!examInProgress) {
                throw new Error("Exam in Progress not Found");
            }

            // ============================================
            // STEP 1: Get MCQ responses — from payload OR database
            // When admin submits for a logged-out student without answers,
            // fetch saved answers from the answeredQuestions table
            // ============================================
            let mcqResponsesToSave = mcqResponses || {};
            
            // If no answers provided in payload, fetch from database (admin manual submit case)
            if ((!mcqResponses || Object.keys(mcqResponses).length === 0) && !essayResponses) {
                console.log('[SUBMIT] No answers in payload — fetching from database for admin manual submit');
                
                const savedAnswers = await prisma.answeredQuestion.findMany({
                    where: { examInProgressId: examInProgress.id }
                });
                
                // Build mcqResponses object from database records
                if (savedAnswers.length > 0) {
                    for (const answer of savedAnswers) {
                        mcqResponsesToSave[answer.questionId] = answer.selectedOption;
                    }
                    console.log('[SUBMIT] Retrieved', Object.keys(mcqResponsesToSave).length, 'MCQ answers from database');
                }
            }
            
            const examQuestionsMap = new Map();
            
            // Build a map of question index → question object
            examInProgress.exam.questions.forEach((q, index) => {
                examQuestionsMap.set(index.toString(), q);
                examQuestionsMap.set(q.id, q);  // Also map by ID for flexibility
            });
            
            // Save each MCQ response to the database
            let mcqCorrectCount = 0;
            let mcqAnsweredCount = 0;
            const savedAnswers = [];
            
            for (const [questionIndexOrId, selectedOption] of Object.entries(mcqResponsesToSave)) {
                if (!selectedOption) continue;
                
                // Find the question
                const question = examQuestionsMap.get(questionIndexOrId);
                if (!question) {
                    console.warn(`[SUBMIT] Question not found for index/ID: ${questionIndexOrId}`);
                    continue;
                }
                
                // Extract the selected letter (A, B, C, D, etc.)
                const selectedLetter = selectedOption.split(':')[0].trim();
                const isActuallyCorrect = question.correctAnswer === selectedLetter;
                
                if (isActuallyCorrect) mcqCorrectCount++;
                mcqAnsweredCount++;
                
                // Save to database — upsert to handle duplicates from checkpoints
                try {
                    await prisma.answeredQuestion.upsert({
                        where: {
                            question_examInProgressId_unique: {
                                questionId: question.id,
                                examInProgressId: examInProgress.id
                            }
                        },
                        create: {
                            questionId: question.id,
                            examInProgressId: examInProgress.id,
                            selectedOption,
                            isCorrect: isActuallyCorrect
                        },
                        update: {
                            selectedOption,
                            isCorrect: isActuallyCorrect
                        }
                    });
                    
                    savedAnswers.push({
                        questionText: question.text,
                        selectedOption,
                        isCorrect: isActuallyCorrect,
                        correctAnswer: question.correctAnswer
                    });
                } catch (upsertError) {
                    // If unique constraint doesn't exist yet, create without upsert logic
                    try {
                        await prisma.answeredQuestion.create({
                            data: {
                                questionId: question.id,
                                examInProgressId: examInProgress.id,
                                selectedOption,
                                isCorrect: isActuallyCorrect
                            }
                        });
                        
                        savedAnswers.push({
                            questionText: question.text,
                            selectedOption,
                            isCorrect: isActuallyCorrect,
                            correctAnswer: question.correctAnswer
                        });
                    } catch (createError) {
                        console.error(`[SUBMIT] Failed to save answer for question ${question.id}:`, createError.message);
                    }
                }
            }

            // ============================================
            // STEP 2: Calculate scores from saved answers
            // ============================================
            const totalExamQuestions = examInProgress.exam.questions.length;
            
            // Count MCQ questions only (for reference)
            const mcqQuestionsList = examInProgress.exam.questions.filter(q => q.questionType === 'MCQ' || !q.questionType);
            const essayQuestionsList = examInProgress.exam.questions.filter(q => q.questionType === 'ESSAY');
            
            // Check if essay module is enabled for this exam
            const essayModuleEnabled = examInProgress.exam.essayModuleEnabled === true;
            const essayMaxScore = examInProgress.exam.essayMaxScore || 0;
            
            // Calculate MCQ score: (correct answers / total MCQ questions) * 100
            // Unanswered questions count as incorrect — critical for high-stakes fairness
            const mcqScore = mcqQuestionsList.length > 0 ? (mcqCorrectCount / mcqQuestionsList.length) * 100 : 0;
            
            // Calculate essay score if module is enabled and essay responses were submitted
            let essayScore = 0;
            let essayAnsweredCount = 0;
            const essayResponsesToSave = essayResponses || {};
            
            if (essayModuleEnabled && Object.keys(essayResponsesToSave).length > 0) {
                // Save essay answers to database
                for (const [questionIndexOrId, studentText] of Object.entries(essayResponsesToSave)) {
                    if (!studentText || typeof studentText !== 'string' || studentText.trim().length === 0) continue;
                    
                    const question = examQuestionsMap.get(questionIndexOrId);
                    if (!question) continue;
                    
                    essayAnsweredCount++;
                    
                    // Save essay answer to database
                    try {
                        await prisma.essayAnswer.upsert({
                            where: {
                                question_examInProgressId_unique: {
                                    questionId: question.id,
                                    examInProgressId: examInProgress.id
                                }
                            },
                            create: {
                                questionId: question.id,
                                examInProgressId: examInProgress.id,
                                studentText: studentText.trim(),
                                status: 'PENDING'
                            },
                            update: {
                                studentText: studentText.trim(),
                                status: 'PENDING'
                            }
                        });
                    } catch (upsertError) {
                        // If unique constraint doesn't exist yet, create without upsert logic
                        try {
                            await prisma.essayAnswer.create({
                                data: {
                                    questionId: question.id,
                                    examInProgressId: examInProgress.id,
                                    studentText: studentText.trim(),
                                    status: 'PENDING'
                                }
                            });
                        } catch (createError) {
                            console.error(`[SUBMIT] Failed to save essay answer for question ${question.id}:`, createError.message);
                        }
                    }
                }
                
                // If essays are graded, calculate essay score
                if (essayAnsweredCount > 0 && essayMaxScore > 0) {
                    // For now, essays are pending grading — score will be calculated after LLM/human grading
                    // We'll set essayScore to 0 for ungraded essays, or use existing grades if available
                    const gradedEssays = await prisma.essayAnswer.findMany({
                        where: {
                            examInProgressId: examInProgress.id,
                            status: { in: ['GRADED', 'REVIEWED'] }
                        }
                    });
                    
                    if (gradedEssays.length > 0) {
                        const totalEssayPoints = gradedEssays.reduce((sum, ea) => 
                            sum + (ea.humanGrade ?? ea.llmGrade ?? 0), 0
                        );
                        const maxPossibleEssayPoints = gradedEssays.length * 100;
                        essayScore = (totalEssayPoints / maxPossibleEssayPoints) * 100;
                    }
                }
            }

            // Calculate final score
            let finalScore;
            if (essayModuleEnabled && essayMaxScore > 0) {
                // Weighted: MCQ contributes (100 - essayMaxScore), Essay contributes essayMaxScore
                const mcqWeight = 100 - essayMaxScore;
                finalScore = (mcqScore * (mcqWeight / 100)) + (essayScore * (essayMaxScore / 100));
            } else {
                // Essay module disabled or no max score set — only MCQ counts
                // Score based on total MCQ questions, not just answered ones
                finalScore = mcqQuestionsList.length > 0 ? (mcqCorrectCount / mcqQuestionsList.length) * 100 : 0;
            }
            
            logger.info(`Score calculated: MCQ ${mcqCorrectCount}/${mcqQuestionsList.length} correct (${mcqScore.toFixed(1)}%), Essay ${essayAnsweredCount} answered (${essayScore.toFixed(1)}%), Final: ${finalScore.toFixed(1)}% | Essay module: ${essayModuleEnabled}`);

            // Format the user's responses for storage (use savedAnswers from DB)
            const formattedUserResponses = savedAnswers;

            // Check if a result already exists for this user and exam
            const existingUserExamResult = await prisma.userExamResult.findFirst({
                where: { userId, examId }
            });

            let result;
            if (existingUserExamResult) {
                // Update the existing result
                result = await prisma.userExamResult.update({
                    where: { id: existingUserExamResult.id },
                    data: {
                        score: finalScore,
                        status: "completed",
                        userResponses: formattedUserResponses,
                        createdAt: new Date()
                    }
                });
            } else {
                // Create a new result
                result = await prisma.userExamResult.create({
                    data: {
                        user: { connect: { id: userId } },
                        exam: { connect: { id: examId } },
                        score: finalScore,
                        status: "completed",
                        userResponses: formattedUserResponses
                    }
                });
            }

            // Update the ExamInProgress record with end time and final score
            await prisma.examInProgress.update({
                where: { id: examInProgress.id },
                data: {
                    endTime: new Date(),
                    score: finalScore,
                    currentQuestionIndex: totalAnswered ? Math.min(totalAnswered - 1, totalExamQuestions - 1) : undefined
                }
            });

            // Mark the user as having taken an exam.
            // BUG FIX #1: use a plain 0/1 flag instead of `increment`. The old code set
            // takenExam=1 on start and then incremented it to 2 here, so the client's
            // `takenExam === 1` check stopped matching and students could retake forever.
            await prisma.user.update({
                where: { id: userId },
                data: {
                    totalExamsTaken: { increment: 1 },
                    takenExam: 1
                }
            });
      
            // Return all necessary data from transaction with score breakdown
            return { 
                result, 
                finalScore,
                mcqCorrectCount,
                mcqAnsweredCount,
                essayAnsweredCount,
                totalExamQuestions,
                mcqQuestionCount: mcqQuestionsList.length,
                essayQuestionCount: essayQuestionsList.length,
                essayModuleEnabled,
                essayMaxScore,
                mcqScore
            };
        }, { timeout: 60000 });

        // Extract data from transaction result
        const { result: examResult, finalScore, mcqCorrectCount, mcqAnsweredCount, essayAnsweredCount, totalExamQuestions } = userExamResult;
        
        const duration = Date.now() - startTime;
        
        logger.success(`Exam submitted in ${duration}ms — Score: ${finalScore.toFixed(1)}/100 (MCQ: ${mcqCorrectCount}/${mcqAnsweredCount}, Essays: ${essayAnsweredCount})`, { 
            userId, examId, mcqCorrectCount, mcqAnsweredCount, essayAnsweredCount, totalExamQuestions, finalScore 
        });

        sseService.emitExamSubmitted({
            userId,
            examId,
            score: finalScore,
            timestamp: new Date().toISOString()
        });

        // If the transaction is successful, send the response with metadata
        return res.status(200).json({ 
            message: "Final result submitted successfully", 
            userExamResult,
            metadata: {
                totalTimeSpent: totalTimeSpent || 0,
                totalAnswered: totalAnswered || 0,
                submittedAt: new Date()
            }
        });
    } catch (error) {
        const duration = Date.now() - startTime;
        logger.error(`Failed to submit exam after ${duration}ms`, error);
        if (error.message === "Exam in Progress not Found") {
            return res.status(404).json({ error: "Exam in Progress not Found" });
        }
        return res.status(500).json({ error: "Internal server error" });
    }
};




// Fetch user details with exam scores UserExamResult is in Pascal Case.
const getUserDetailsWithExamScores = async (req, res) => {
    const userId = req.params.id;

    try {
        // Fetch user details
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                UserExamResult: { select: { id: true, score: true, exam: { select: { subject: true } } } },
                school: { select: { id: true, name: true, code: true } },
                faculty: { select: { id: true, name: true, code: true } },
                department: { select: { id: true, name: true, code: true } },
            },
        });

        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        // Map exam results to include exam name/subject
        const examResults = user.UserExamResult.map(result => ({
            ...result,
            examName: result.exam.subject
        }));

        // Return user details with exam scores
        return res.status(200).json({
            name: user.name,
            email: user.email,
            registrationNumber: user.registrationNumber,
            school: user.school ? { name: user.school.name, code: user.school.code } : null,
            faculty: user.faculty ? { name: user.faculty.name, code: user.faculty.code } : null,
            department: user.department ? { name: user.department.name, code: user.department.code } : null,
            level: user.level,
            examResults: examResults
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal server error" });
    }
};



//Get all user details and their exam scores The UserExamResult Model is in Pascal Case
const getAllUsersWithExamScores = async (req, res) => {
    try {
        // Fetch all users with their exam results
        const users = await prisma.user.findMany({
            include: {
                UserExamResult: {
                    select: {
                        id: true,
                        score: true,
                        exam: { select: { subject: true } },
                    },
                },
                school: {
                    select: { id: true, name: true, code: true },
                },
                faculty: {
                    select: { id: true, name: true, code: true },
                },
                department: {
                    select: { id: true, name: true, code: true },
                },
            },
        });

        if (!users.length) {
            return res.status(404).json({ error: "No users found" });
        }

        // Map the results to a user-friendly format
        const usersWithScores = users.map(user => ({
            id: user.id,
            name: user.name,
            email: user.email,
            registrationNumber: user.registrationNumber,
            school: user.school ? { name: user.school.name, code: user.school.code } : null,
            faculty: user.faculty ? { name: user.faculty.name, code: user.faculty.code } : null,
            department: user.department ? { name: user.department.name, code: user.department.code } : null,
            level: user.level,
            totalExamsTaken: user.totalExamsTaken,
            examResults: user.UserExamResult.map(result => ({
                id: result.id,
                score: result.score,
                examName: result.exam.subject,
            })),
        }));

        // Return all users with their exam scores
        return res.status(200).json(usersWithScores);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal server error" });
    }
};



// Get exam result by user ID and selected exam ID
const getExamResultBySelectedUserIdAndExamId = async (req, res) => {
    const { userId, examId } = req.params;

    try {
        // Fetch the exam result from the database
        const userExamResult = await prisma.userExamResult.findFirst({
            where: {
                userId: userId,
                examId: examId
            },
            include: {
                exam: true,
                user: true
            }
        });

        if (!userExamResult) {
            return res.status(404).json({ error: "Exam result not found" });
        }



        // Return the exam result
        return res.status(200).json(userExamResult);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal server error" });
    }
};


// Delete All User Exam Results
const deleteAllUserExamResults = async (req, res) => {
    try {
        await prisma.userExamResult.deleteMany();
        // BUG FIX #1: clearing all results unlocks every student to retake the exam
        await prisma.user.updateMany({ data: { takenExam: 0 } });
        return res.status(200).json({ message: "All user exam results deleted successfully" });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
};

// Delete User Exam Result by ID
const deleteUserExamResultById = async (req, res) => {
    const userExamResultId = req.params.id;

    try {
        const deletedUserExamResult = await prisma.userExamResult.delete({
            where: { id: userExamResultId },
        });

        if (!deletedUserExamResult) {
            return res.status(404).json({ error: "User exam result not found" });
        }

        // BUG FIX #1: clearing a student's result unlocks them to retake the exam
        try {
            await prisma.user.update({
                where: { id: deletedUserExamResult.userId },
                data: { takenExam: 0 }
            });
        } catch (resetError) {
            console.error('Failed to reset takenExam after result deletion:', resetError);
        }

        return res.status(200).json(deletedUserExamResult);

    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
};

// ============================================
// PAGINATED RESULTS WITH FILTERS (Phase 4)
// Supports pagination + school/faculty/department search
// ============================================

const getAllUsersWithExamScoresPaginated = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const pageSize = parseInt(req.query.pageSize) || 20;
        const search = req.query.search || '';
        const schoolId = req.query.schoolId || '';
        const facultyId = req.query.facultyId || '';
        const departmentId = req.query.departmentId || '';
        
        const skip = (page - 1) * pageSize;

        // Build the where clause dynamically based on filters
        const whereClause = {
            OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                { registrationNumber: { contains: search, mode: 'insensitive' } },
            ]
        };

        // Exam name filter — applied SERVER-SIDE (see ordering step below) so
        // pagination stays correct. Client-side filtering per page used to blank
        // out pages that contained no matching results.
        const examName = req.query.examName || '';

        // Add hierarchical filters if provided
        if (schoolId) {
            whereClause.schoolId = schoolId;
        }
        if (facultyId) {
            whereClause.facultyId = facultyId;
        }
        if (departmentId) {
            whereClause.departmentId = departmentId;
        }

        // ============================================
        // ORDERING FIX — most recent exam result first.
        // Prisma cannot orderBy a to-many relation by a field (_max unsupported),
        // so we build the ordered user-ID list explicitly:
        //   1. all results newest-first -> distinct user IDs (users WITH results, newest on top)
        //   2. then users WITHOUT results (newest registrations first) appended at the end
        // Then paginate over that ID list and re-assemble in order.
        // ============================================
        const resultRows = await prisma.userExamResult.findMany({
            where: examName
                ? { exam: { subject: { contains: examName, mode: 'insensitive' } } }
                : {},
            orderBy: { createdAt: 'desc' },
            select: { userId: true }
        });

        const seenUserIds = new Set();
        const resultUserIdsOrdered = [];
        for (const row of resultRows) {
            if (!seenUserIds.has(row.userId)) {
                seenUserIds.add(row.userId);
                resultUserIdsOrdered.push(row.userId);
            }
        }

        // All users matching the base filters (search / school / faculty / department)
        const allMatchingUsers = await prisma.user.findMany({
            where: whereClause,
            select: { id: true },
            orderBy: { createdAt: 'desc' }
        });
        const matchingIdSet = new Set(allMatchingUsers.map(u => u.id));

        let orderedUserIds;
        if (examName) {
            // When filtering by exam, only show users who actually have that exam's results
            orderedUserIds = resultUserIdsOrdered.filter(id => matchingIdSet.has(id));
        } else {
            // Users with results first (newest result on top), then everyone else
            orderedUserIds = [
                ...resultUserIdsOrdered.filter(id => matchingIdSet.has(id)),
                ...allMatchingUsers.map(u => u.id).filter(id => !seenUserIds.has(id))
            ];
        }

        const total = orderedUserIds.length;
        const pageIds = orderedUserIds.slice(skip, skip + pageSize);

        const fetchedUsers = await prisma.user.findMany({
            where: { id: { in: pageIds } },
            include: {
                UserExamResult: {
                    select: {
                        id: true,
                        score: true,
                        status: true,
                        createdAt: true,
                        exam: { 
                            select: { 
                                subject: true,
                                durationMinutes: true
                            } 
                        },
                    },
                },
                school: {
                    select: {
                        id: true,
                        name: true,
                        code: true,
                    },
                },
                faculty: {
                    select: {
                        id: true,
                        name: true,
                        code: true,
                    },
                },
                department: {
                    select: {
                        id: true,
                        name: true,
                        code: true,
                    },
                },
            },
            // FIX: order by MOST RECENT exam result first (was user registration date).
            // Users with no results sort to the bottom (null _max).
        });

        // Re-assemble in the ordered sequence (findMany does not preserve `in` order)
        const userMap = new Map(fetchedUsers.map(u => [u.id, u]));
        const users = pageIds.map(id => userMap.get(id)).filter(Boolean);

        const totalPages = Math.ceil(total / pageSize);

        // Format the results for display
        const usersWithScores = users.map(user => ({
            id: user.id,
            name: user.name,
            email: user.email,
            registrationNumber: user.registrationNumber,
            school: user.school ? { name: user.school.name, code: user.school.code } : null,
            faculty: user.faculty ? { name: user.faculty.name, code: user.faculty.code } : null,
            department: user.department ? { name: user.department.name, code: user.department.code } : null,
            level: user.level,
            totalExamsTaken: user.totalExamsTaken,
            examResults: user.UserExamResult.map(result => ({
                id: result.id,
                score: result.score,
                examName: result.exam.subject,
                duration: result.exam.durationMinutes,
                status: result.status,
                date: result.createdAt
            })),
        }));

        return res.json({
            data: usersWithScores,
            page,
            pageSize,
            total,
            totalPages,
            filters: {
                search,
                examName,
                schoolId,
                facultyId,
                departmentId
            }
        });

    } catch (error) {
        console.error('Error fetching paginated results:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};


export default {
    createExamResult, getExamResultById, updateExamResult, deleteUserExamResultById,
    deleteExamResult, getAllExamResults, submitExamResult, getUserDetailsWithExamScores,
    getExamResultBySelectedUserIdAndExamId, deleteAllUserExamResults, getAllUsersWithExamScores,
    getAllUsersWithExamScoresPaginated,
}