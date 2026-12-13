import prisma from "../helpers/prisma.js";
import sseService from "../services/sseService.js";
import logger from "../helpers/logger.js";


//Create ExamInProgress 
const createExamInProgress = async (req, res) => {
    const startTime = Date.now();
    const { userId, examId, currentQuestionIndex } = req.body;
    
    logger.examStart('Student starting exam', { userId, examId, questionIndex: currentQuestionIndex });

    try {
        // ============================================
        // SERVER-SIDE RETAKE GUARD (Bug fix #1)
        // A student may only take an exam once until the admin resets them.
        // The client-side check alone is not enough — enforce it here too,
        // otherwise a direct API call bypasses the UI guard entirely.
        // ============================================
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }
        if (Number(user.takenExam) >= 1) {
            logger.warn('Retake blocked — user has already taken an exam', { userId, examId, takenExam: user.takenExam });
            return res.status(403).json({ error: "You have already taken this exam. Contact the admin to retake." });
        }

        // Idempotency: if a record for this user+exam already exists...
        const existingRecord = await prisma.examInProgress.findFirst({
            where: { userId, examId },
            orderBy: { startTime: 'desc' },
        });
        if (existingRecord) {
            if (!existingRecord.endTime) {
                // Still in progress — resume the same session instead of creating a duplicate
                return res.status(200).json(existingRecord);
            }
            // Previously completed (admin reset allowed a retake) — clean up the old record first
            await prisma.answeredQuestion.deleteMany({ where: { examInProgressId: existingRecord.id } });
            await prisma.essayAnswer.deleteMany({ where: { examInProgressId: existingRecord.id } });
            await prisma.examInProgress.delete({ where: { id: existingRecord.id } });
        }

        await prisma.$transaction(async (prisma) => {
            const createdExamInProgress = await prisma.examInProgress.create({
                data: {
                    user: { connect: { id: userId } },
                    exam: { connect: { id: examId } },
                    currentQuestionIndex,
                },
            });

            // Fetch user and exam details for the SSE event payload
            const user = await prisma.user.findUnique({ where: { id: userId } });
            const exam = await prisma.exam.findUnique({ where: { id: examId } });

            const duration = Date.now() - startTime;
            logger.success(`Exam started in ${duration}ms`, { 
                examInProgressId: createdExamInProgress.id, userId, examId 
            });
            
            // Emit SSE event so admin dashboard updates immediately when a student starts an exam
            sseService.emitExamStarted({
                userId,
                examId,
                userName: user?.name || 'Unknown',
                userEmail: user?.email || '',
                examName: exam?.title || 'Unknown Exam',
                startTime: createdExamInProgress.startTime,
                timestamp: new Date().toISOString()
            });
            
            return res.status(200).json(createdExamInProgress);
        }, { timeout: 30000 });

    } catch (error) {
        logger.error('Failed to start exam', error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
}

// Get Exam in Progress by id

const getExamInProgressById = async (req, res) => {
    const examInProgressId = req.params.id;
    try {
        const gottenExamInProgressById = await prisma.examInProgress.findUnique({
            where: { id: examInProgressId },
            include: {
                user: true,
                exam: true,
            },
        });

        if (!gottenExamInProgressById) {
            return res.status(404).json({ Error: "ExamInProgress not Found!  " });
        }
        return res.status(200).json(gottenExamInProgressById);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
}

// Update exam in Progress
const updateExamInProgress = async (req, res) => {
    const examInProgressId = req.params.id;
    const { currentQuestionIndex, score } = req.body;

    try {
        await prisma.$transaction(async (prisma) => {
            const updatedExamInProgress = await prisma.examInProgress.update({
                where: { id: examInProgressId },
                data: { currentQuestionIndex, score },
            });

            if (!updatedExamInProgress) {
                return res.status(404).json({ Error: " Exam in progress not found" });
            }

            return res.status(200).json({ updatedExamInProgress });
        }, { timeout: 30000 });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ Error: "Internal Server Error" });
    }
}


// Delete Exam in Progress by Id   
const deleteExamInProgressById = async (req, res) => {
    const examInProgressId = req.params.id;
    try {

        await prisma.$transaction(async (prisma) => {


            // First, delete related AnsweredQuestion records
            await prisma.answeredQuestion.deleteMany({
                where: { examInProgressId: examInProgressId },
            });

            const deletedExamInProgress = await prisma.examInProgress.delete({
                where: { id: examInProgressId },

            });

            if (!deletedExamInProgress) {
                console.error(error);
                return res.json({ error: "Exam in Progress not Found" });
            }

            return res.status(200).json(deletedExamInProgress);

        }, { timeout: 60000 });

    } catch (error) {
        console.error(error);
        if (error.code === 'P2025') { 
            return res.status(404).json({ error: "Exam in Progress not Found" });
        }
        return res.status(500).json({ error: "Internal Server Error" });
    }
}


// Get all Exam in Progress 
const getAllExamInProgress = async (req, res) => {
    try {
        const allExamsInProgress = await prisma.examInProgress.findMany({
            include: {
                user: true,
                exam: {
                    include: {
                        questions: true
                    }
                },
                answeredQuestions: true
            },
        });

        if (!allExamsInProgress || allExamsInProgress.length === 0) {
            return res.status(200).json([]);
        }

        // Enrich each exam with a live score calculation
        const enrichedExams = allExamsInProgress.map(exam => {
            let liveScore = 0;
            const mcqQuestions = exam.exam.questions.filter(q => q.questionType === 'MCQ' || !q.questionType);
            
            if (mcqQuestions.length > 0 && exam.answeredQuestions.length > 0) {
                let correctCount = 0;
                for (const answered of exam.answeredQuestions) {
                    const question = mcqQuestions.find(q => q.id === answered.questionId);
                    if (question && answered.isCorrect) {
                        correctCount++;
                    }
                }
                liveScore = (correctCount / mcqQuestions.length) * 100;
            }

            return {
                ...exam,
                liveScore: liveScore.toFixed(1)
            };
        });

        return res.status(200).json(enrichedExams);
    } catch (error) {
        console.error('Error fetching exams in progress:', error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
};


// Function to check Answer 
const checkAnswer = async (req, res) => {

    // const { examId, questionId, selectedOption, userId } = req.body;

    // try {
    //     await prisma.$transaction(
    //         async (prisma) => {

    //             // Check if an ExamInProgress record exists for the user and exam
    //             let examInProgress = await prisma.examInProgress.findFirst({
    //                 where: {
    //                     userId: userId,
    //                     examId: examId,
    //                 },
    //             });

    //             // If no ExamInProgress record found, create one
    //             if (!examInProgress) {
    //                 examInProgress = await prisma.examInProgress.create({
    //                     data: {
    //                         userId: userId,
    //                         examId: examId,
    //                         currentQuestionIndex: 0, // Set initial value for currentQuestionIndex
    //                     },
    //                 });
    //             }

    //             // Persist the Answered Question to db
    //             await prisma.answeredQuestion.create({
    //                 data: {
    //                     questionId: questionId,
    //                     examInProgressId: examInProgress.id,
    //                     selectedOption: selectedOption,
    //                 },
    //             });

    //             //======================================================


    //             // const question = await prisma.question.findUnique({
    //             //     where: { id: questionId },
    //             // });

    //             // if (!question) {
    //             //     return res.json({ error: "Question not found" });
    //             // }

    //             // const isCorrect = question.correctAnswer === selectedOption;

    //             // // Persist the Answered Question to db

    //             // await prisma.answeredQuestion.create({
    //             //     data: {
    //             //         question: { connect: { id: questionId } },
    //             //         examInProgress: { connect: { id: examId } },
    //             //         selectedOption,
    //             //         isCorrect,
    //             //     },
    //             // });

    //             return res.status(200).json({ success: true });

    //         }, { timeout: 60000 }
    //     );
    // } catch (error) {
    //     console.error("Error checking answer: ", error);
    //     res.status(500).json({ error: "Internal Server Error" });
    // } finally {
    //     await prisma.$disconnect();
    // }
}


// saveUserResponse function to ensure proper score calculation and prevent duplicate submissions
const saveUserResponse = async (req, res) => {
    const startTime = Date.now();
    
    try {
        await prisma.$transaction(async (prisma) => {
            const { userId, examId, questionId, selectedOption } = req.body;
            
            logger.examSave('Saving answer', { 
                userId, examId, questionId: questionId?.substring(0, 12), 
                selectedOption: selectedOption?.substring(0, 50) 
            });

            // Validate incoming data
            if (!userId || !examId || !questionId || !selectedOption) {
                return res.status(400).json({ error: "Missing Parameters" });
            }

            // Fetch the relevant examInProgress record
            const examInProgress = await prisma.examInProgress.findFirst({
                where: { userId, examId },
                orderBy: {
                    startTime: 'desc',
                },
                include: { answeredQuestions: true, exam: { include: { questions: true } } },
            });

            if (!examInProgress) {
                return res.status(404).json({ error: "Exam in Progress not Found" });
            }

            // Fetch the correct answer for the question
            const question = await prisma.question.findUnique({
                where: { id: questionId },
                select: { correctAnswer: true },
            });

            if (!question) {
                return res.status(404).json({ error: "Question not found" });
            }

            const selectedLetter = selectedOption.split(':')[0].trim();

            // Check if the selected option is correct
            const isCorrect = question.correctAnswer === selectedLetter;

            console.log("Is correct Answer:", isCorrect, "check", question.correctAnswer, " selected option==>", selectedOption);

            // Check if the question was already answered
            const existingAnswer = examInProgress.answeredQuestions.find(q => q.questionId === questionId);

            let updatedScore = examInProgress.score;

            if (existingAnswer) {
                // Update existing answer if necessary
                await prisma.answeredQuestion.update({
                    where: { id: existingAnswer.id },
                    data: { selectedOption, isCorrect },
                });

                // Adjust score based on the new correctness
                if (existingAnswer.isCorrect && !isCorrect) {
                    updatedScore -= (1 / examInProgress.exam.questions.length) * 100;
                } else if (!existingAnswer.isCorrect && isCorrect) {
                    updatedScore += (1 / examInProgress.exam.questions.length) * 100;
                }
            } else {
                // Create a new answered question entry
                await prisma.answeredQuestion.create({
                    data: {
                        question: { connect: { id: questionId } },
                        examInProgress: { connect: { id: examInProgress.id } },
                        selectedOption,
                        isCorrect,
                    },
                });

                // Adjust score based on the new answer
                if (isCorrect) {
                    updatedScore += (1 / examInProgress.exam.questions.length) * 100;
                }
            }

            // Update the examInProgress with the new score
            const updatedExamInProgress = await prisma.examInProgress.update({
                where: { id: examInProgress.id },
                data: { score: updatedScore },
            });

            // Emit SSE event for live admin monitoring (outside transaction)
            // Include the live score so the admin dashboard can update immediately (Bug fix #2)
            sseService.emitAnswerSaved({
                userId,
                examId,
                questionId,
                selectedOption,
                isCorrect,
                score: updatedExamInProgress.score,
                timestamp: new Date().toISOString()
            });

            const duration = Date.now() - startTime;
            
            logger.success(`Answer saved in ${duration}ms`, { 
                userId, examId, questionId: questionId?.substring(0, 12), isCorrect 
            });

            return res.status(200).json(updatedExamInProgress);
        }, { timeout: 90000 });
    } catch (error) {
        logger.error('Failed to save answer', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};


// Delete All Exam In Progress
const deleteAllExamInProgress = async (req, res) => {
    try {
        await prisma.examInProgress.deleteMany();
        return res.json({ message: "All exams in progress deleted successfully" });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
};



//Get all Exam in Progress with Pagination and Search
const nowGetAllExamInProgress = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1; // defaults to page 1
        const pageSize = parseInt(req.query.pageSize) || 100; // defaults to 10 items per page
        const search = req.query.search || ''; // defaults to an empty search
        const skip = (page - 1) * pageSize;

        console.log('[ADMIN-FETCH] ===== POLL REQUEST ===== | Page:', page, '| Search:', search);

        const examsInProgress = await prisma.examInProgress.findMany({
            skip,
            take: pageSize,
            // Most recently started exams appear at the top of the admin table
            orderBy: { startTime: 'desc' },
            where: {
                OR: [
                    { user: { email: { contains: search, mode: 'insensitive' } } },
                    { exam: { subject: { contains: search, mode: 'insensitive' } } },
                ],
            },
            include: {
                user: {
                    select: {
                        id: true,
                        email: true,
                    },
                },
                exam: {
                    select: {
                        id: true,
                        subject: true,
                        questions: { select: { id: true, questionType: true } }
                    },
                },
                answeredQuestions: { select: { id: true, isCorrect: true, questionId: true } }
            },
        });

        const total = await prisma.examInProgress.count({
            where: {
                OR: [
                    { user: { email: { contains: search, mode: 'insensitive' } } },
                    { exam: { subject: { contains: search, mode: 'insensitive' } } },
                ],
            },
        });

        const formattedExamsInProgress = examsInProgress.map(examInProgress => {
            const examSubject = examInProgress.exam?.subject || 'Unknown Exam';
            const totalQuestions = examInProgress.exam.questions?.length || 0;
            const answeredCount = examInProgress.answeredQuestions?.length || 0;

            // FIX (live updates #3): live fallback score. If the stored score is missing/null
            // (e.g. a checkpoint failed before writing it), recompute on the fly from the saved
            // answers so the admin table still shows real progress instead of a stuck 0.
            // Mirrors final-submit scoring: correct MCQ / total MCQ * 100, missing type = MCQ.
            let score = examInProgress.score;
            
            console.log('[ADMIN-FETCH] Exam:', examSubject, '| Stored Score:', score, '| Answered Questions Count:', answeredCount);
            
            if (score == null || score === 0) {
                // Recalculate from saved answers as fallback
                const mcqQuestionIds = new Set(
                    (examInProgress.exam.questions || [])
                        .filter(q => q.questionType === 'MCQ' || !q.questionType)
                        .map(q => q.id)
                );
                console.log('[ADMIN-FETCH] Recalculating score - MCQ Question IDs:', mcqQuestionIds.size, '| Answered Questions:', answeredCount);
                
                const correctCount = (examInProgress.answeredQuestions || [])
                    .filter(a => a.isCorrect && mcqQuestionIds.has(a.questionId)).length;
                console.log('[ADMIN-FETCH] Correct count:', correctCount, 'out of', mcqQuestionIds.size);
                
                score = mcqQuestionIds.size > 0 ? (correctCount / mcqQuestionIds.size) * 100 : 0;
            }

            return {
                id: examInProgress.id,
                userId: examInProgress.user.id,
                userEmail: examInProgress.user.email,
                examId: examInProgress.exam.id,
                examSubject: examSubject,
                score: Number(score) || 0,
                liveScore: (Number(score) || 0).toFixed(1) + '%',
                answeredQuestionsCount: answeredCount,
                totalQuestions: totalQuestions,
                progressPercent: totalQuestions > 0
                    ? ((answeredCount / totalQuestions) * 100).toFixed(1)
                    : '0.0'
            };
        });

        return res.json({
            data: formattedExamsInProgress,
            page,
            pageSize,
            total,
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
};



// ============================================
// HYBRID ARCHITECTURE - Checkpoint Handler
// Receives batched answers from client (auto-save every 10s + checkpoint every 5min)
// Stores answers efficiently without recalculating score on every call
// ============================================
const saveCheckpoint = async (req, res) => {
    try {
        console.log('[CHECKPOINT] Received request:', JSON.stringify({
            hasBody: !!req.body,
            bodyKeys: req.body ? Object.keys(req.body) : [],
            userId: req.body?.userId,
            examId: req.body?.examId,
            mcqAnswersCount: req.body?.mcqAnswers ? Object.keys(req.body.mcqAnswers).length : 0,
            essayAnswersCount: req.body?.essayAnswers ? Object.keys(req.body.essayAnswers).length : 0
        }));

        const { userId, examId, mcqAnswers, essayAnswers, currentQuestionIndex, timeRemaining } = req.body;

        // Validate required fields
        if (!userId || !examId) {
            console.log('[CHECKPOINT] Missing required parameters:', { userId, examId });
            return res.status(400).json({ error: "Missing required parameters" });
        }

        console.log('[CHECKPOINT] ===== CHECKPOINT RECEIVED =====');
        console.log('[CHECKPOINT] User ID:', userId?.substring(0, 8));
        console.log('[CHECKPOINT] Exam ID:', examId?.substring(0, 8));
        console.log('[CHECKPOINT] MCQ Answers count:', mcqAnswers ? Object.keys(mcqAnswers).length : 0);
        console.log('[CHECKPOINT] Essay Answers count:', essayAnswers ? Object.keys(essayAnswers).length : 0);
        if (mcqAnswers) {
            console.log('[CHECKPOINT] Sample answer keys:', Object.keys(mcqAnswers).slice(0, 3));
            const firstKey = Object.keys(mcqAnswers)[0];
            if (firstKey) {
                console.log('[CHECKPOINT] First key type check - is ObjectId?', /^[0-9a-fA-F]{24}$/.test(firstKey), '| Is numeric?', /^\d+$/.test(firstKey));
            }
        }

        // Merge MCQ and essay answers into a single object for processing
        // Fallback to the `answers` key for backward compatibility with older clients (Bug fix #2)
        const mcqAnswerPayload = (mcqAnswers && Object.keys(mcqAnswers).length > 0) ? mcqAnswers : (req.body.answers || {});
        const allAnswers = { ...mcqAnswerPayload, ...essayAnswers };
        
        console.log('[CHECKPOINT] Merged answers:', Object.keys(allAnswers).length, 'total');
        
        if (!allAnswers || Object.keys(allAnswers).length === 0) {
            return res.status(200).json({ success: true, message: "No answers to save", timestamp: Date.now() });
        }

        // ============================================
        // SERVER-SIDE RETAKE GUARD — Check BEFORE transaction
        // A student may only take an exam once until admin resets them.
        // This check is done OUTSIDE the transaction to avoid issues with
        // returning HTTP responses from inside $transaction callbacks.
        // ============================================
        const checkpointUser = await prisma.user.findUnique({ where: { id: userId } });
        if (!checkpointUser) {
            return res.status(404).json({ error: "User not found" });
        }
        // ============================================
        // RETAKE GUARD v2 — LIVE SCORE FIX
        // BUG: SelectExam sets takenExam=1 the moment a student STARTS an exam,
        // so `takenExam >= 1` blocked EVERY mid-exam checkpoint. Answers were only
        // persisted at final submit → admin live scores never updated during exams.
        // FIX: block checkpoints only when this user+exam session has already ENDED
        // (submitted or timed out). An active session (endTime = null) always passes.
        // ============================================
        const latestSession = await prisma.examInProgress.findFirst({
            where: { userId, examId },
            orderBy: { startTime: 'desc' },
            select: { id: true, endTime: true }
        });
        if (latestSession && latestSession.endTime) {
            logger.warn('Checkpoint blocked — session already ended', { userId, examId });
            return res.status(200).json({ 
                success: true, 
                message: "Already submitted", 
                timestamp: Date.now() 
            });
        }

        // Live values captured so they can be broadcast via SSE afterwards (Bug fix #2)
        let liveScore = null;
        let liveAnsweredCount = 0;
        let liveTotalQuestions = 0;

        await prisma.$transaction(async (prisma) => {
            // Find or create exam in progress record
            let examInProgress = await prisma.examInProgress.findFirst({
                where: { userId, examId },
                orderBy: { startTime: 'desc' },
            });

            if (!examInProgress) {
                // Create new exam in progress record (retake guard already passed above)
                const exam = await prisma.exam.findUnique({
                    where: { id: examId },
                    include: { questions: true }
                });

                if (!exam) {
                    throw new Error("Exam not found");
                }

                examInProgress = await prisma.examInProgress.create({
                    data: {
                        user: { connect: { id: userId } },
                        exam: { connect: { id: examId } },
                        currentQuestionIndex: currentQuestionIndex || 0,
                        score: 0
                    }
                });
            } else {
                // Update existing record with latest state.
                // NOTE (Bug fix #2): do NOT touch endTime here — it must only be set when the
                // exam is actually finished (final submit / timeout), not on every checkpoint.
                await prisma.examInProgress.update({
                    where: { id: examInProgress.id },
                    data: {
                        currentQuestionIndex: currentQuestionIndex ?? examInProgress.currentQuestionIndex,
                    }
                });
            }

            // Store answers in the answeredQuestions relation AND calculate real-time score
            if (allAnswers && typeof allAnswers === 'object') {
                const answerKeys = Object.keys(allAnswers);
                
                // Fetch exam questions to map indices to actual question IDs and get correct answers
                const examWithQuestions = await prisma.exam.findUnique({
                    where: { id: examId },
                    include: { questions: true }
                });
                
                if (!examWithQuestions) {
                    throw new Error("Exam not found for checkpoint save");
                }

                // Build a map of MCQ question ID -> correct answer for quick lookup.
                // FIX (live updates #2): mirror final-submit scoring EXACTLY — CSV-parsed questions
                // may not have questionType set, so treat missing type as MCQ. The old strict
                // `=== 'MCQ'` filter produced an empty list → totalCorrect=0 → live score stuck at 0.
                const mcqQuestions = examWithQuestions.questions.filter(q => q.questionType === 'MCQ' || !q.questionType);
                const correctAnswersMap = {};
                for (const q of mcqQuestions) {
                    correctAnswersMap[q.id] = q.correctAnswer;
                }

                const totalMCQQuestions = mcqQuestions.length;

                // FIX (live updates #1): fetch ALL existing answers for this session ONCE, then do
                // plain update-by-_id / batched createMany. The old per-answer upsert-with-catch
                // pattern is fatal inside an interactive transaction on MongoDB: any thrown error
                // marks the whole tx as aborted/rollback-only (catching it in JS does NOT help),
                // so a single failed upsert killed every answer write for that checkpoint → 500.
                const existingAnswers = await prisma.answeredQuestion.findMany({
                    where: { examInProgressId: examInProgress.id }
                });
                const existingMap = new Map(existingAnswers.map(a => [a.questionId, a]));
                const newAnswerMap = new Map(); // questionId -> doc (handles duplicate keys in one payload)

                for (const [key, selectedOption] of Object.entries(allAnswers)) {
                    if (!selectedOption) continue;

                    // Determine if key is an index number or a question ID
                    let questionId = null;
                    
                    // Check if the key looks like an index (numeric string)
                    // BUG FIX #2: check the ObjectId pattern FIRST. The old code ran parseInt()
                    // first, which turned hex ObjectIds that start with a digit (e.g. "3c9f...")
                    // into small numbers and mapped them to the WRONG question — so live scores
                    // were almost always ~0% until final submission.
                    if (/^[0-9a-fA-F]{24}$/.test(key)) {
                        // 24-char hex string — a MongoDB ObjectId, use it directly as the question ID
                        questionId = key;
                    } else if (/^\d+$/.test(key)) {
                        // Pure numeric string (e.g. "3") — legacy index-based client payload
                        const numericKey = parseInt(key, 10);
                        if (!isNaN(numericKey) && numericKey >= 0 && numericKey < examWithQuestions.questions.length) {
                            questionId = examWithQuestions.questions[numericKey]?._id || examWithQuestions.questions[numericKey]?.id;
                        }
                    }
                    
                    if (questionId) {
                        // Get the correct answer for this question to calculate score
                        const correctAnswer = correctAnswersMap[questionId];
                        const selectedLetter = String(selectedOption).split(':')[0].trim();
                        const isCorrect = !!correctAnswer && correctAnswer === selectedLetter;

                        const existing = existingMap.get(questionId);
                        if (existing && existing.id) {
                            // Real DB row — update in place: single indexed write by _id, no unique-lookup needed.
                            // This ensures the latest answer is always saved during checkpoints.
                            await prisma.answeredQuestion.update({
                                where: { id: existing.id },
                                data: { selectedOption, isCorrect }
                            });
                            existing.isCorrect = isCorrect; // keep merged state fresh for scoring below
                        } else if (existing) {
                            // Pending create from earlier in THIS loop (same question reached via two keys,
                            // e.g. index + ObjectId) — overwrite the pending doc instead of updating a null id.
                            Object.assign(newAnswerMap.get(questionId), { selectedOption, isCorrect });
                            existing.isCorrect = isCorrect;
                        } else {
                            const doc = {
                                questionId,
                                examInProgressId: examInProgress.id,
                                selectedOption,
                                isCorrect
                            };
                            if (newAnswerMap.has(questionId)) {
                                Object.assign(newAnswerMap.get(questionId), { selectedOption, isCorrect });
                            } else {
                                newAnswerMap.set(questionId, doc);
                            }
                            existingMap.set(questionId, { id: null, questionId, isCorrect });
                        }
                    }
                }

                // Batch-insert all brand-new answers in ONE call (fewer round-trips inside the tx)
                const newAnswerDocs = Array.from(newAnswerMap.values());
                if (newAnswerDocs.length > 0) {
                    await prisma.answeredQuestion.createMany({ data: newAnswerDocs });
                }

                // FIX (live updates #1b): score from the MERGED state (previously saved answers +
                // this payload), not just this request — robust even if a partial payload arrives.
                // Unanswered questions count as incorrect, exactly like final submit.
                let totalCorrect = 0;
                for (const q of mcqQuestions) {
                    const answer = existingMap.get(q.id);
                    if (answer && answer.isCorrect) totalCorrect++;
                }

                // Calculate and update real-time score based on correct answers
                const newScore = totalMCQQuestions > 0 ? (totalCorrect / totalMCQQuestions) * 100 : 0;
                
                console.log('[CHECKPOINT] Score calculation:', {
                    userId: userId?.substring(0, 8),
                    examId: examId?.substring(0, 8),
                    totalAnswersInPayload: answerKeys.length,
                    existingAnswersBeforeCheckpoint: existingMap.size,
                    newAnswersAdded: newAnswerMap.size,
                    totalCorrect,
                    totalMCQQuestions,
                    newScore: newScore.toFixed(2) + '%',
                    questionIdsInPayload: Object.keys(allAnswers).slice(0, 5)
                });
                
                await prisma.examInProgress.update({
                    where: { id: examInProgress.id },
                    data: {
                        score: newScore,
                        currentQuestionIndex: currentQuestionIndex ?? examInProgress.currentQuestionIndex
                    }
                });

                // Capture live values for the SSE broadcast (Bug fix #2)
                liveScore = newScore;
                liveTotalQuestions = examWithQuestions.questions.length;
                liveAnsweredCount = await prisma.answeredQuestion.count({
                    where: { examInProgressId: examInProgress.id }
                });
            }
        }, { timeout: 30000 });

        // Emit SSE event for live admin monitoring — include the current score so the
        // admin dashboard can update the table immediately without waiting for polling (Bug fix #2)
        sseService.emitCheckpointReceived({
            userId,
            examId,
            score: liveScore,
            answeredCount: liveAnsweredCount,
            totalQuestions: liveTotalQuestions,
            answersCount: Object.keys(allAnswers).length,
            mcqAnswerCount: mcqAnswerPayload ? Object.keys(mcqAnswerPayload).length : 0,
            essayAnswerCount: essayAnswers ? Object.keys(essayAnswers).length : 0,
            currentQuestionIndex,
            timeRemaining,
            timestamp: new Date().toISOString()
        });

        return res.status(200).json({ 
            success: true, 
            message: "Checkpoint saved successfully",
            timestamp: Date.now()
        });
    } catch (error) {
        console.error('Error saving checkpoint:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Reset/clear answered questions for a specific user by user ID or email
 */
const resetUserExamProgress = async (req, res) => {
    const { userId, userEmail } = req.body;
    
    try {
        // Find the user by ID or email
        let user = null;
        if (userId) {
            user = await prisma.user.findUnique({ where: { id: userId } });
        } else if (userEmail) {
            user = await prisma.user.findFirst({ where: { email: userEmail } });
        }
        
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }
        
        // Delete all answered questions for this user's exam in progress
        await prisma.answeredQuestion.deleteMany({
            where: {
                examInProgress: {
                    userId: user.id
                }
            }
        });
        
        // Reset the exam in progress current question index and score.
        // NOTE (Bug fix #1): `score` is a non-nullable Float — use 0, not null.
        await prisma.examInProgress.updateMany({
            where: { userId: user.id },
            data: {
                currentQuestionIndex: 0,
                score: 0,
                endTime: null
            }
        });
        
        // Reset user's takenExam status to allow retake.
        // FIX (robustness): use updateMany so the call can never throw P2025
        // if the user row vanished mid-request. Stale ENDED sessions are already
        // handled by createExamInProgress' idempotency cleanup on retake.
        await prisma.user.updateMany({
            where: { id: user.id },
            data: {
                takenExam: 0
            }
        });
        
        return res.json({ 
            message: `Exam progress reset for user ${user.email} (${user.id})`,
            userId: user.id,
            userEmail: user.email
        });
    } catch (error) {
        console.error('Error resetting user exam progress:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Reset/clear all answered questions for all users
 */
const resetAllExamProgress = async (req, res) => {
    try {
        // Delete all answered questions
        await prisma.answeredQuestion.deleteMany({});
        
        // Reset all exam in progress records.
        // NOTE (Bug fix #1): `score` is a non-nullable Float — use 0, not null.
        await prisma.examInProgress.updateMany({
            data: {
                currentQuestionIndex: 0,
                score: 0,
                endTime: null
            }
        });
        
        // Reset all users' takenExam status
        await prisma.user.updateMany({
            data: {
                takenExam: 0
            }
        });
        
        return res.json({ message: "All exam progress reset successfully" });
    } catch (error) {
        console.error('Error resetting all exam progress:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Record security events from the exam client
 * Stores tab switches, copy-paste attempts, DevTools detection, etc.
 */
const recordSecurityEvents = async (req, res) => {
    try {
        const { userId, examId, events } = req.body;

        if (!userId || !examId || !Array.isArray(events) || events.length === 0) {
            return res.status(400).json({ error: "Missing required fields or empty events array" });
        }

        // Find the exam in progress record
        const examInProgress = await prisma.examInProgress.findFirst({
            where: { userId, examId },
            orderBy: { startTime: 'desc' }
        });

        if (!examInProgress) {
            return res.status(404).json({ error: "Exam in progress not found" });
        }

        // Log each security event
        for (const event of events) {
            logger.security(`Security event: ${event.type}`, {
                userId,
                examId,
                eventTypeId: examInProgress.id,
                eventType: event.type,
                timeRemaining: event.timeRemaining,
                details: event
            });
        }

        // Emit via SSE for real-time admin monitoring
        sseService.emitSecurityEvents({
            userId,
            examId,
            eventsCount: events.length,
            eventTypes: [...new Set(events.map(e => e.type))],
            timestamp: new Date().toISOString()
        });

        return res.status(200).json({ 
            success: true, 
            message: `${events.length} security event(s) recorded`,
            timestamp: Date.now()
        });
    } catch (error) {
        console.error('Error recording security events:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Get active exam in progress for a specific user+exam
 * Used by the client to calibrate timer after page refresh
 */
const getUserActiveExamInProgress = async (req, res) => {
    const { userId, examId } = req.params;

    if (!userId || !examId) {
        return res.status(400).json({ error: "Missing required parameters" });
    }

    try {
        const examInProgress = await prisma.examInProgress.findFirst({
            where: { userId, examId, endTime: null },
            include: {
                exam: true
            }
        });

        if (!examInProgress) {
            return res.status(404).json({ error: "No active exam found for this user" });
        }

        // Calculate remaining time based on server-side startTime
        const durationMs = examInProgress.exam.durationMinutes * 60 * 1000;
        const elapsedMs = Date.now() - new Date(examInProgress.startTime).getTime();
        const remainingSeconds = Math.max(0, Math.floor((durationMs - elapsedMs) / 1000));

        return res.status(200).json({
            ...examInProgress,
            calculatedRemainingSeconds: remainingSeconds,
            durationMinutes: examInProgress.exam.durationMinutes
        });
    } catch (error) {
        console.error('Error fetching user active exam:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Handle student logout during an active exam.
 * Called when a student logs out before submitting their exam.
 * Marks the exam as ended (timed-out), emits SSE event for admin notification,
 * and preserves all answers already saved via checkpoints.
 */
const handleStudentLogout = async (req, res) => {
    const { userId, examId } = req.body;

    if (!userId || !examId) {
        return res.status(400).json({ error: "Missing required parameters" });
    }

    try {
        // Find the active exam in progress record for this user+exam
        const examInProgress = await prisma.examInProgress.findFirst({
            where: { userId, examId, endTime: null },
            include: {
                exam: true,
                answeredQuestions: true
            }
        });

        if (!examInProgress) {
            // No active exam found — nothing to do (student may have already submitted)
            return res.status(200).json({ 
                success: true, 
                message: "No active exam found for this user", 
                timestamp: Date.now() 
            });
        }

        // Calculate the score from saved answers (same logic as final submit)
        let finalScore = 0;
        const mcqQuestionsList = examInProgress.exam.questions.filter(
            q => q.questionType === 'MCQ' || !q.questionType
        );
        
        if (mcqQuestionsList.length > 0 && examInProgress.answeredQuestions.length > 0) {
            let correctCount = 0;
            for (const answered of examInProgress.answeredQuestions) {
                const question = mcqQuestionsList.find(q => q.id === answered.questionId);
                if (question && answered.isCorrect) {
                    correctCount++;
                }
            }
            finalScore = (correctCount / mcqQuestionsList.length) * 100;
        }

        // Update the exam in progress record with end time and score
        await prisma.examInProgress.update({
            where: { id: examInProgress.id },
            data: {
                endTime: new Date(),
                score: finalScore,
                status: 'TIMEOUT'
            }
        });

        // Emit SSE event so admin dashboard updates immediately
        sseService.emitExamTimedOut({
            userId,
            examId,
            score: finalScore,
            answeredCount: examInProgress.answeredQuestions.length,
            totalQuestions: examInProgress.exam.questions.length,
            reason: 'student_logout',
            timestamp: new Date().toISOString()
        });

        logger.examSubmit('Student logged out during exam (answers preserved)', {
            userId,
            examId,
            answeredCount: examInProgress.answeredQuestions.length,
            finalScore: finalScore.toFixed(2)
        });

        return res.status(200).json({ 
            success: true, 
            message: "Exam ended successfully — answers preserved",
            score: finalScore,
            timestamp: Date.now()
        });
    } catch (error) {
        console.error('Error handling student logout:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

export default {
    createExamInProgress, getExamInProgressById, checkAnswer, saveUserResponse,
    updateExamInProgress, deleteExamInProgressById, getAllExamInProgress,
    deleteAllExamInProgress, nowGetAllExamInProgress, saveCheckpoint,
    resetUserExamProgress, resetAllExamProgress, recordSecurityEvents,
    handleStudentLogout, getUserActiveExamInProgress
}