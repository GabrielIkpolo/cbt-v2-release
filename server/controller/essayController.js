/**
 * Essay Controller — Phase 5: Theory/Essay Questions with LLM Grading
 * 
 * Handles essay answer submission, grading, and result retrieval.
 */

import prisma from '../helpers/prisma.js';
import llmGrader from '../services/llmGrader.js';
import logger from '../helpers/logger.js';
import pkg from 'bson-objectid';
const { default: ObjectId } = pkg;

// ============================================
// HELPER: Log Grade Change to Audit Trail
// Creates a GradeAuditLog entry for every grade change
// ============================================
const logGradeChange = async (essayAnswerId, previousScore, newScore, changedByUserId, changedByName, changeType, reason) => {
  try {
    await prisma.gradeAuditLog.create({
      data: {
        essayAnswerId,
        previousScore: previousScore ?? null,
        newScore,
        changedBy: changedByUserId,
        changedByName: changedByName || 'System',
        changeType,
        reason: reason || null
      }
    });
  } catch (error) {
    // Log but don't fail the operation if audit logging fails
    console.error('[AUDIT] Failed to log grade change:', error.message);
  }
};

// ============================================
// Submit Essay Answer (during exam)
// ============================================
const submitEssayAnswer = async (req, res) => {
  try {
    const { examInProgressId, questionId, studentText } = req.body;
    const userId = req.user?.id || req.userId;

    // Validation
    if (!examInProgressId || !questionId || !studentText) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: examInProgressId, questionId, studentText'
      });
    }

    if (typeof studentText !== 'string' || studentText.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Student text cannot be empty'
      });
    }

    // Verify the question exists and is an essay type
    const question = await prisma.question.findUnique({
      where: { id: questionId }
    });

    if (!question) {
      return res.status(404).json({
        success: false,
        message: 'Question not found'
      });
    }

    // Allow both MCQ and ESSAY questions for flexibility
    // (MCQ essays might be used for short-answer questions)

    // Check if exam in progress exists and belongs to this user
    const examInProgress = await prisma.examInProgress.findUnique({
      where: { id: examInProgressId }
    });

    if (!examInProgress) {
      return res.status(404).json({
        success: false,
        message: 'Exam in progress not found'
      });
    }

    // Create or update the essay answer
    let essayAnswer;
    
    try {
      essayAnswer = await prisma.essayAnswer.upsert({
        where: {
          // Unique constraint on questionId + examInProgressId
          question_examInProgressId_unique: {
            questionId,
            examInProgressId
          }
        },
        create: {
          id: new ObjectId().toHexString(),
          questionId,
          examInProgressId,
          studentText: studentText.trim(),
          status: 'PENDING'
        },
        update: {
          studentText: studentText.trim(),
          status: 'PENDING', // Reset to pending when updated
          llmGrade: null,    // Clear previous grade
          llmFeedback: null,
          humanGrade: null
        }
      });
    } catch (prismaError) {
      // If unique constraint doesn't exist yet, create without upsert logic
      essayAnswer = await prisma.essayAnswer.create({
        data: {
          id: new ObjectId().toHexString(),
          questionId,
          examInProgressId,
          studentText: studentText.trim(),
          status: 'PENDING'
        }
      });
    }

    const duration = Date.now() - startTime;
    logger.success(`Essay answer saved in ${duration}ms`, { 
        essayAnswerId: essayAnswer.id, userId, textLength: studentText.length 
    });

    res.status(200).json({
      success: true,
      message: 'Essay answer saved successfully',
      data: {
        essayAnswerId: essayAnswer.id,
        status: essayAnswer.status
      }
    });
  } catch (error) {
    console.error('Error submitting essay answer:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// ============================================
// Trigger LLM Grading for an Essay Answer
// ============================================
const triggerEssayGrading = async (req, res) => {
  try {
    const { essayAnswerId } = req.params;
    const forceRegrade = req.body.forceRegrade === true;

    // Find the essay answer with related question and examInProgress
    let essayAnswer;
    
    try {
      essayAnswer = await prisma.essayAnswer.findUnique({
        where: { id: essayAnswerId },
        include: {
          question: true,
          examInProgress: {
            include: {
              user: true
            }
          }
        }
      });
    } catch (prismaError) {
      // Model might not exist yet if schema wasn't pushed
      return res.status(500).json({
        success: false,
        message: 'EssayAnswer model not found. Please run prisma db push.'
      });
    }

    if (!essayAnswer) {
      return res.status(404).json({
        success: false,
        message: 'Essay answer not found'
      });
    }

    // Skip regrading unless forced and no human override exists
    if (essayAnswer.status === 'GRADED' && !forceRegrade && !essayAnswer.humanGrade) {
      return res.status(200).json({
        success: true,
        message: 'Essay already graded. Use forceRegrade=true to re-grade.',
        data: {
          essayAnswerId: essayAnswer.id,
          llmGrade: essayAnswer.llmGrade,
          llmFeedback: essayAnswer.llmFeedback,
          status: essayAnswer.status
        }
      });
    }

    // Grade the essay using LLM service
    const gradingResult = await llmGrader.gradeEssay({
      question: essayAnswer.question.text,
      referenceAnswer: essayAnswer.question.referenceAnswer || '',
      studentAnswer: essayAnswer.studentText
    });

    // Get previous score for audit trail
    const previousScore = essayAnswer.llmGrade;

    // Update the essay answer with grading results
    try {
      essayAnswer = await prisma.essayAnswer.update({
        where: { id: essayAnswerId },
        data: {
          llmGrade: gradingResult.score,
          llmFeedback: gradingResult.feedback,
          status: 'GRADED'
        }
      });

      // Log to audit trail
      await logGradeChange(
        essayAnswerId,
        previousScore,
        gradingResult.score,
        userId,
        req.user?.name || 'System',
        'LLM_GRADE',
        `Auto-graded by ${llmGrader.LLM_PROVIDER}`
      );
    } catch (updateError) {
      // Model might not exist yet
      console.log('EssayAnswer update skipped (model may not be synced):', updateError.message);
    }

    const duration = Date.now() - startTime;
    
    logger.success(`Essay graded in ${duration}ms`, { 
        essayAnswerId, score: gradingResult.score, provider: llmGrader.LLM_PROVIDER 
    });

    res.status(200).json({
      success: true,
      message: 'Essay graded successfully',
      data: {
        essayAnswerId: essayAnswer?.id || essayAnswerId,
        llmGrade: gradingResult.score,
        llmFeedback: gradingResult.feedback,
        criteriaBreakdown: gradingResult.criteriaBreakdown,
        status: 'GRADED'
      }
    });
  } catch (error) {
    console.error('Error triggering essay grading:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// ============================================
// Batch Grade All Pending Essay Answers for an Exam
// ============================================
const batchGradeEssays = async (req, res) => {
  try {
    const { examInProgressId } = req.params;

    // Find all essay answers for this exam in progress that are pending or need regrading
    let essayAnswers;
    
    try {
      essayAnswers = await prisma.essayAnswer.findMany({
        where: {
          examInProgressId,
          status: { in: ['PENDING', 'GRADED'] } // Grade both pending and existing (for regrade)
        },
        include: {
          question: true
        }
      });
    } catch (prismaError) {
      return res.status(500).json({
        success: false,
        message: 'EssayAnswer model not found. Please run prisma db push.'
      });
    }

    if (essayAnswers.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'No essay answers to grade',
        data: []
      });
    }

    // Grade each essay answer
    const gradingResults = await llmGrader.gradeEssayBatch(essayAnswers);

    // Update database with results (in parallel)
    const updatePromises = gradingResults.map(async (result) => {
      try {
        return prisma.essayAnswer.update({
          where: { id: result.essayAnswerId },
          data: {
            llmGrade: result.score,
            llmFeedback: result.feedback,
            status: 'GRADED'
          }
        });
      } catch (updateError) {
        console.error(`Failed to update essay answer ${result.essayAnswerId}:`, updateError.message);
        return null;
      }
    });

    await Promise.all(updatePromises);

    res.status(200).json({
      success: true,
      message: `Graded ${gradingResults.length} essay answers`,
      data: gradingResults
    });
  } catch (error) {
    console.error('Error batch grading essays:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// ============================================
// Submit Human Grade Override (Lecturer/Admin)
// ============================================
const submitHumanGrade = async (req, res) => {
  try {
    const { essayAnswerId } = req.params;
    const { humanGrade, feedback } = req.body;
    const userId = req.user?.id || req.userId;

    // Validate user has permission (lecturer or admin)
    if (!req.user || !['LECTURER', 'ADMIN'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Only lecturers and admins can override grades'
      });
    }

    // Validate grade
    if (humanGrade === undefined || humanGrade === null) {
      return res.status(400).json({
        success: false,
        message: 'humanGrade is required'
      });
    }

    const grade = Number(humanGrade);
    if (isNaN(grade) || grade < 0 || grade > 100) {
      return res.status(400).json({
        success: false,
        message: 'humanGrade must be a number between 0 and 100'
      });
    }

    // Find the essay answer
    let essayAnswer;
    
    try {
      essayAnswer = await prisma.essayAnswer.findUnique({
        where: { id: essayAnswerId },
        include: {
          question: true,
          examInProgress: {
            include: {
              user: true
            }
          }
        }
      });
    } catch (prismaError) {
      return res.status(500).json({
        success: false,
        message: 'EssayAnswer model not found. Please run prisma db push.'
      });
    }

    if (!essayAnswer) {
      return res.status(404).json({
        success: false,
        message: 'Essay answer not found'
      });
    }

    // Get previous scores for audit trail
    const previousLlmGrade = essayAnswer.llmGrade;
    const previousHumanGrade = essayAnswer.humanGrade;
    // The effective score before this change
    const previousEffectiveScore = essayAnswer.humanGrade ?? essayAnswer.llmGrade ?? null;

    // Update with human grade
    try {
      essayAnswer = await prisma.essayAnswer.update({
        where: { id: essayAnswerId },
        data: {
          humanGrade: grade,
          status: feedback ? 'REVIEWED' : 'GRADED',
          llmFeedback: feedback || essayAnswer.llmFeedback // Optional feedback override
        }
      });

      // Log to audit trail
      await logGradeChange(
        essayAnswerId,
        previousEffectiveScore,
        grade,
        userId,
        req.user?.name || 'Unknown',
        'HUMAN_OVERRIDE',
        feedback || `Override: LLM was ${previousLlmGrade ?? 'N/A'}, human set to ${grade}`
      );
    } catch (updateError) {
      console.log('EssayAnswer update skipped (model may not be synced):', updateError.message);
    }

    const duration = Date.now() - startTime;
    
    logger.success(`Human grade submitted in ${duration}ms`, { 
        essayAnswerId, humanGrade: grade, userId 
    });

    res.status(200).json({
      success: true,
      message: 'Human grade submitted successfully',
      data: {
        essayAnswerId: essayAnswer?.id || essayAnswerId,
        humanGrade: grade,
        llmGrade: essayAnswer?.llmGrade,
        status: feedback ? 'REVIEWED' : 'GRADED'
      }
    });
  } catch (error) {
    console.error('Error submitting human grade:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// ============================================
// Get Essay Answers for an Exam In Progress (for admin review)
// ============================================
const getEssayAnswers = async (req, res) => {
  try {
    const { examInProgressId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const pageSize = parseInt(req.query.pageSize) || 20;
    const statusFilter = req.query.status; // PENDING, GRADED, REVIEWED

    let whereClause = { examInProgressId };
    if (statusFilter && ['PENDING', 'GRADED', 'REVIEWED'].includes(statusFilter.toUpperCase())) {
      whereClause.status = statusFilter.toUpperCase();
    }

    try {
      const [essayAnswers, total] = await Promise.all([
        prisma.essayAnswer.findMany({
          where: whereClause,
          include: {
            question: true,
            examInProgress: {
              select: {
                user: {
                  select: {
                    name: true,
                    registrationNumber: true
                  }
                }
              }
            }
          },
          skip: (page - 1) * pageSize,
          take: pageSize,
          orderBy: { createdAt: 'desc' }
        }),
        prisma.essayAnswer.count({ where: whereClause })
      ]);

      res.status(200).json({
        success: true,
        data: essayAnswers,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize)
        }
      });
    } catch (prismaError) {
      return res.status(500).json({
        success: false,
        message: 'EssayAnswer model not found. Please run prisma db push.',
        data: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 }
      });
    }
  } catch (error) {
    console.error('Error fetching essay answers:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// ============================================
// Get Essay Answer Details (single)
// ============================================
const getEssayAnswerDetail = async (req, res) => {
  try {
    const { essayAnswerId } = req.params;

    let essayAnswer;
    
    try {
      essayAnswer = await prisma.essayAnswer.findUnique({
        where: { id: essayAnswerId },
        include: {
          question: true,
          examInProgress: {
            include: {
              user: true
            }
          }
        }
      });
    } catch (prismaError) {
      return res.status(500).json({
        success: false,
        message: 'EssayAnswer model not found. Please run prisma db push.'
      });
    }

    if (!essayAnswer) {
      return res.status(404).json({
        success: false,
        message: 'Essay answer not found'
      });
    }

    res.status(200).json({
      success: true,
      data: essayAnswer
    });
  } catch (error) {
    console.error('Error fetching essay answer detail:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// ============================================
// Get Grade Audit Log for an Essay Answer
// Returns full history of all grade changes
// ============================================
const getEssayAuditLog = async (req, res) => {
  try {
    const { essayAnswerId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const pageSize = parseInt(req.query.pageSize) || 50;

    // Fetch audit logs with pagination
    try {
      const [auditLogs, total] = await Promise.all([
        prisma.gradeAuditLog.findMany({
          where: { essayAnswerId },
          include: {
            essayAnswer: {
              select: {
                studentText: true,
                llmGrade: true,
                humanGrade: true
              }
            }
          },
          skip: (page - 1) * pageSize,
          take: pageSize,
          orderBy: { createdAt: 'desc' }
        }),
        prisma.gradeAuditLog.count({ where: { essayAnswerId } })
      ]);

      res.status(200).json({
        success: true,
        data: auditLogs,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize)
        }
      });
    } catch (prismaError) {
      return res.status(500).json({
        success: false,
        message: 'GradeAuditLog model not found. Please run prisma db push.',
        data: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 }
      });
    }
  } catch (error) {
    console.error('Error fetching essay audit log:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// ============================================
// Export
// ============================================
export default {
  submitEssayAnswer,
  triggerEssayGrading,
  batchGradeEssays,
  submitHumanGrade,
  getEssayAnswers,
  getEssayAnswerDetail,
  getEssayAuditLog
};
