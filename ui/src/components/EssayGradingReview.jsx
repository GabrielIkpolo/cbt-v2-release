import React, { useEffect, useState } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';

import toast from 'react-hot-toast';

/**
 * EssayGradingReview Component — Phase 5: Theory/Essay Questions with LLM Grading
 * 
 * Admin/Lecturer interface for reviewing and overriding essay grades.
 * Features:
 * - View all pending/graded/reviewed essay answers
 * - Trigger LLM grading manually
 * - Override LLM grades with human grades
 * - Filter by status (pending, graded, reviewed)
 */

const EssayGradingReview = () => {
    const [essayAnswers, setEssayAnswers] = useState([]);
    const [examsInProgress, setExamsInProgress] = useState([]);
    const [selectedExamId, setSelectedExamId] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [statusFilter, setStatusFilter] = useState('ALL'); // ALL, PENDING, GRADED, REVIEWED
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [totalPages, setTotalPages] = useState(1);
    const [gradingExamId, setGradingExamId] = useState(null);
    
    // Modal state for grade override
    const [selectedEssay, setSelectedEssay] = useState(null);
    const [overrideGrade, setOverrideGrade] = useState('');
    const [overrideFeedback, setOverrideFeedback] = useState('');
    const [isSubmittingOverride, setIsSubmittingOverride] = useState(false);

    // Fetch exams in progress for selection dropdown
    useEffect(() => {
        const fetchExamsInProgress = async () => {
            try {
                const { data } = await axiosInstance.get('/api/all-exams-in-progress', {
                    params: { page: 1, pageSize: 50 }
                });
                if (Array.isArray(data.data)) {
                    setExamsInProgress(data.data);
                    if (data.data.length > 0 && !selectedExamId) {
                        setSelectedExamId(data.data[0].id);
                    }
                }
            } catch (error) {
                console.error('Error fetching exams in progress:', error);
            }
        };
        fetchExamsInProgress();
    }, []);

    // Fetch essay answers for selected exam
    const fetchEssayAnswers = async () => {
        if (!selectedExamId) return;
        
        setIsLoading(true);
        setError(null);
        try {
            let url = `/api/essays/exam/${selectedExamId}`;
            const params = { page, pageSize };
            if (statusFilter !== 'ALL') {
                params.status = statusFilter;
            }
            
            const { data } = await axiosInstance.get(url, { params });
            setEssayAnswers(data.data || []);
            setTotalPages(data.pagination?.totalPages || 1);
        } catch (error) {
            console.error('Error fetching essay answers:', error);
            setError(error.response?.data?.message || 'Failed to load essay answers');
            setEssayAnswers([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchEssayAnswers();
    }, [selectedExamId, page, statusFilter]);

    // Trigger LLM grading for an exam
    const triggerBatchGrading = async (examId) => {
        if (!window.confirm('This will grade all essay answers for this exam using the LLM. Continue?')) {
            return;
        }

        setGradingExamId(examId);
        try {
            await axiosInstance.post(`/api/essays/exam/${examId}/batch-grade`);
            toast.success('Essay grading initiated successfully');
            fetchEssayAnswers(); // Refresh the list
        } catch (error) {
            console.error('Error triggering batch grading:', error);
            toast.error(error.response?.data?.message || 'Failed to grade essays');
        } finally {
            setGradingExamId(null);
        }
    };

    // Open grade override modal
    const openGradeOverride = (essay) => {
        setSelectedEssay(essay);
        setOverrideGrade(essay.humanGrade ?? (essay.llmGrade?.toFixed(1) || ''));
        setOverrideFeedback(essay.llmFeedback || '');
    };

    // Submit human grade override
    const submitHumanGrade = async () => {
        if (!selectedEssay) return;
        
        setIsSubmittingOverride(true);
        try {
            await axiosInstance.post(`/api/essays/${selectedEssay.id}/human-grade`, {
                humanGrade: parseFloat(overrideGrade),
                feedback: overrideFeedback
            });
            
            toast.success('Human grade submitted successfully');
            setSelectedEssay(null);
            fetchEssayAnswers(); // Refresh the list
        } catch (error) {
            console.error('Error submitting human grade:', error);
            toast.error(error.response?.data?.message || 'Failed to submit human grade');
        } finally {
            setIsSubmittingOverride(false);
        }
    };

    // Trigger grading for a single essay
    const triggerSingleGrading = async (essayId) => {
        try {
            await axiosInstance.post(`/api/essays/${essayId}/grade`, { forceRegrade: true });
            toast.success('Essay regraded successfully');
            fetchEssayAnswers();
        } catch (error) {
            console.error('Error triggering single grading:', error);
            toast.error(error.response?.data?.message || 'Failed to grade essay');
        }
    };

    // Format status badge color
    const getStatusBadgeClass = (status) => {
        switch (status) {
            case 'PENDING': return 'status-pending';
            case 'GRADED': return 'status-graded';
            case 'REVIEWED': return 'status-reviewed';
            default: return '';
        }
    };

    // Get status icon
    const getStatusIcon = (status) => {
        switch (status) {
            case 'PENDING': return '⏳';
            case 'GRADED': return '🤖';
            case 'REVIEWED': return '✅';
            default: return '';
        }
    };

    return (
        <div className="essay-grading-review">
            <h3>📝 Essay Grading Review</h3>
            
            {/* Controls */}
            <div className="grading-controls">
                <div className="control-group">
                    <label htmlFor="exam-select">Select Exam:</label>
                    <select 
                        id="exam-select"
                        value={selectedExamId}
                        onChange={(e) => { setSelectedExamId(e.target.value); setPage(1); }}
                    >
                        <option value="">-- Select an exam --</option>
                        {examsInProgress.map(exam => (
                            <option key={exam.id} value={exam.id}>
                                {exam.exam?.subject || 'Unknown Exam'} - {exam.user?.name || 'Unknown User'}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="control-group">
                    <label htmlFor="status-filter">Filter by Status:</label>
                    <select 
                        id="status-filter"
                        value={statusFilter}
                        onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                    >
                        <option value="ALL">All</option>
                        <option value="PENDING">Pending</option>
                        <option value="GRADED">Graded (LLM)</option>
                        <option value="REVIEWED">Reviewed (Human)</option>
                    </select>
                </div>

                {selectedExamId && (
                    <div className="control-group">
                        <button 
                            className="btn-grade-all"
                            onClick={() => triggerBatchGrading(selectedExamId)}
                            disabled={gradingExamId === selectedExamId}
                        >
                            {gradingExamId === selectedExamId ? '⏳ Grading...' : '🤖 Grade All Essays'}
                        </button>
                    </div>
                )}
            </div>

            {/* Error Display */}
            {error && (
                <div className="error-message">
                    ⚠️ {error}
                </div>
            )}

            {/* Loading State */}
            {isLoading ? (
                <div className="loading-state">Loading essay answers...</div>
            ) : essayAnswers.length === 0 ? (
                <div className="empty-state">
                    {selectedExamId ? 'No essay answers found for this exam.' : 'Select an exam to view essay answers.'}
                </div>
            ) : (
                <>
                    {/* Essay Answers Table */}
                    <div className="essay-answers-table-container">
                        <table className="essay-answers-table">
                            <thead>
                                <tr>
                                    <th>Student</th>
                                    <th>Question</th>
                                    <th>Status</th>
                                    <th>LLM Score</th>
                                    <th>Human Grade</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {essayAnswers.map((essay) => (
                                    <tr key={essay.id}>
                                        <td className="student-cell">
                                            <div className="student-name">{essay.examInProgress?.user?.name || 'Unknown'}</div>
                                            <div className="student-reg">{essay.examInProgress?.user?.registrationNumber || ''}</div>
                                        </td>
                                        <td className="question-cell" title={essay.question?.text}>
                                            {essay.question?.text?.substring(0, 60)}...
                                        </td>
                                        <td>
                                            <span className={`status-badge ${getStatusBadgeClass(essay.status)}`}>
                                                {getStatusIcon(essay.status)} {essay.status}
                                            </span>
                                        </td>
                                        <td className="score-cell">
                                            {essay.llmGrade !== null ? (
                                                <span className={`llm-score ${essay.llmGrade >= 70 ? 'good' : essay.llmGrade >= 50 ? 'average' : 'poor'}`}>
                                                    {essay.llmGrade.toFixed(1)}%
                                                </span>
                                            ) : (
                                                <span className="no-score">N/A</span>
                                            )}
                                        </td>
                                        <td className="score-cell">
                                            {essay.humanGrade !== null ? (
                                                <span className={`human-score ${essay.humanGrade >= 70 ? 'good' : essay.humanGrade >= 50 ? 'average' : 'poor'}`}>
                                                    {essay.humanGrade.toFixed(1)}%
                                                </span>
                                            ) : (
                                                <span className="no-grade">—</span>
                                            )}
                                        </td>
                                        <td className="actions-cell">
                                            <button 
                                                className="btn-view"
                                                onClick={() => openGradeOverride(essay)}
                                                title="View & Override Grade"
                                            >
                                                👁 View/Override
                                            </button>
                                            {essay.status === 'PENDING' && (
                                                <button 
                                                    className="btn-grade-single"
                                                    onClick={() => triggerSingleGrading(essay.id)}
                                                    title="Grade this essay"
                                                >
                                                    🤖 Grade
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="pagination">
                            <button 
                                disabled={page === 1}
                                onClick={() => setPage(p => p - 1)}
                            >
                                ← Previous
                            </button>
                            <span className="page-info">Page {page} of {totalPages}</span>
                            <button 
                                disabled={page === totalPages}
                                onClick={() => setPage(p => p + 1)}
                            >
                                Next →
                            </button>
                        </div>
                    )}
                </>
            )}

            {/* Grade Override Modal */}
            {selectedEssay && (
                <div className="modal-overlay" onClick={() => setSelectedEssay(null)}>
                    <div className="grade-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h4>📝 Review Essay Answer</h4>
                            <button className="close-btn" onClick={() => setSelectedEssay(null)}>×</button>
                        </div>

                        <div className="modal-body">
                            {/* Student & Question Info */}
                            <div className="info-section">
                                <p><strong>Student:</strong> {selectedEssay.examInProgress?.user?.name}</p>
                                <p><strong>Registration:</strong> {selectedEssay.examInProgress?.user?.registrationNumber || 'N/A'}</p>
                                <p><strong>Question:</strong> {selectedEssay.question?.text}</p>
                            </div>

                            {/* Student's Answer */}
                            <div className="answer-section">
                                <h5>Student's Answer:</h5>
                                <div className="student-answer" dangerouslySetInnerHTML={{ __html: selectedEssay.studentText }} />
                            </div>

                            {/* LLM Grading Results */}
                            {selectedEssay.llmGrade !== null && (
                                <div className="llm-results">
                                    <h5>🤖 LLM Grading:</h5>
                                    <div className="grade-display">
                                        <span className={`grade-value ${selectedEssay.llmGrade >= 70 ? 'good' : selectedEssay.llmGrade >= 50 ? 'average' : 'poor'}`}>
                                            {selectedEssay.llmGrade.toFixed(1)} / 100
                                        </span>
                                    </div>
                                    <p className="llm-feedback">{selectedEssay.llmFeedback}</p>
                                </div>
                            )}

                            {/* Human Grade Override */}
                            <div className="override-section">
                                <h5>✍️ Human Grade Override:</h5>
                                <div className="grade-input-group">
                                    <label htmlFor="human-grade">Grade (0-100):</label>
                                    <input 
                                        type="number" 
                                        id="human-grade"
                                        min="0" 
                                        max="100" 
                                        step="0.1"
                                        value={overrideGrade}
                                        onChange={(e) => setOverrideGrade(e.target.value)}
                                        placeholder="Enter grade"
                                    />
                                </div>
                                <div className="feedback-input-group">
                                    <label htmlFor="human-feedback">Feedback (optional):</label>
                                    <textarea 
                                        id="human-feedback"
                                        value={overrideFeedback}
                                        onChange={(e) => setOverrideFeedback(e.target.value)}
                                        placeholder="Add your feedback here..."
                                        rows="4"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="modal-footer">
                            <button 
                                className="btn-cancel"
                                onClick={() => setSelectedEssay(null)}
                            >
                                Cancel
                            </button>
                            <button 
                                className="btn-submit"
                                onClick={submitHumanGrade}
                                disabled={isSubmittingOverride || !overrideGrade}
                            >
                                {isSubmittingOverride ? '⏳ Submitting...' : '✅ Submit Human Grade'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Custom Styles */}
            <style>{`
                .essay-grading-review {
                    padding: 20px;
                }

                .essay-grading-review h3 {
                    margin-bottom: 20px;
                    color: #333;
                }

                .grading-controls {
                    display: flex;
                    gap: 16px;
                    align-items: flex-end;
                    margin-bottom: 20px;
                    flex-wrap: wrap;
                }

                .control-group {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }

                .control-group label {
                    font-size: 13px;
                    color: #666;
                    font-weight: 500;
                }

                .control-group select {
                    padding: 8px 12px;
                    border: 1px solid #ddd;
                    border-radius: 6px;
                    font-size: 14px;
                    min-width: 200px;
                }

                .btn-grade-all {
                    padding: 8px 16px;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 14px;
                    font-weight: 500;
                }

                .btn-grade-all:hover:not(:disabled) {
                    opacity: 0.9;
                }

                .btn-grade-all:disabled {
                    opacity: 0.6;
                    cursor: not-allowed;
                }

                .error-message {
                    padding: 12px;
                    background: #fff5f5;
                    border: 1px solid #feb2b2;
                    border-radius: 6px;
                    color: #c53030;
                    margin-bottom: 16px;
                }

                .loading-state, .empty-state {
                    text-align: center;
                    padding: 40px;
                    color: #666;
                }

                .essay-answers-table-container {
                    overflow-x: auto;
                }

                .essay-answers-table {
                    width: 100%;
                    border-collapse: collapse;
                    font-size: 14px;
                }

                .essay-answers-table th,
                .essay-answers-table td {
                    padding: 12px;
                    text-align: left;
                    border-bottom: 1px solid #eee;
                }

                .essay-answers-table th {
                    background: #f8f9fa;
                    font-weight: 600;
                    color: #333;
                    position: sticky;
                    top: 0;
                }

                .student-cell {
                    min-width: 150px;
                }

                .student-name {
                    font-weight: 500;
                }

                .student-reg {
                    font-size: 12px;
                    color: #666;
                }

                .question-cell {
                    max-width: 200px;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }

                .status-badge {
                    display: inline-block;
                    padding: 4px 10px;
                    border-radius: 12px;
                    font-size: 12px;
                    font-weight: 500;
                }

                .status-pending {
                    background: #fff3cd;
                    color: #856404;
                }

                .status-graded {
                    background: #d1ecf1;
                    color: #0c5460;
                }

                .status-reviewed {
                    background: #d4edda;
                    color: #155724;
                }

                .score-cell {
                    text-align: center;
                    min-width: 80px;
                }

                .llm-score, .human-score {
                    font-weight: 600;
                    padding: 4px 8px;
                    border-radius: 4px;
                }

                .llm-score.good, .human-score.good {
                    background: #d4edda;
                    color: #155724;
                }

                .llm-score.average, .human-score.average {
                    background: #fff3cd;
                    color: #856404;
                }

                .llm-score.poor, .human-score.poor {
                    background: #f8d7da;
                    color: #721c24;
                }

                .no-score, .no-grade {
                    color: #999;
                }

                .actions-cell {
                    white-space: nowrap;
                }

                .btn-view, .btn-grade-single {
                    padding: 6px 10px;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 12px;
                    margin-right: 4px;
                }

                .btn-view {
                    background: #e9ecef;
                    color: #333;
                }

                .btn-view:hover {
                    background: #dee2e6;
                }

                .btn-grade-single {
                    background: #667eea;
                    color: white;
                }

                .btn-grade-single:hover {
                    background: #5a6fd6;
                }

                /* Pagination */
                .pagination {
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    gap: 12px;
                    margin-top: 20px;
                }

                .pagination button {
                    padding: 8px 16px;
                    border: 1px solid #ddd;
                    background: white;
                    border-radius: 4px;
                    cursor: pointer;
                }

                .pagination button:hover:not(:disabled) {
                    background: #f8f9fa;
                }

                .pagination button:disabled {
                    opacity: 0.5;
                    cursor: not-allowed;
                }

                .page-info {
                    color: #666;
                    font-size: 14px;
                }

                /* Modal */
                .modal-overlay {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(0, 0, 0, 0.5);
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    z-index: 1000;
                }

                .grade-modal {
                    background: white;
                    border-radius: 12px;
                    width: 90%;
                    max-width: 700px;
                    max-height: 85vh;
                    overflow-y: auto;
                    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
                }

                .modal-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 16px 24px;
                    border-bottom: 1px solid #eee;
                }

                .modal-header h4 {
                    margin: 0;
                    color: #333;
                }

                .close-btn {
                    background: none;
                    border: none;
                    font-size: 24px;
                    cursor: pointer;
                    color: #666;
                    padding: 0 4px;
                }

                .close-btn:hover {
                    color: #333;
                }

                .modal-body {
                    padding: 24px;
                }

                .info-section p {
                    margin: 8px 0;
                    font-size: 14px;
                }

                .answer-section {
                    margin-top: 16px;
                    padding: 16px;
                    background: #f8f9fa;
                    border-radius: 8px;
                }

                .answer-section h5 {
                    margin: 0 0 12px 0;
                    color: #333;
                }

                .student-answer {
                    font-size: 14px;
                    line-height: 1.6;
                    white-space: pre-wrap;
                }

                .llm-results {
                    margin-top: 16px;
                    padding: 16px;
                    background: #f0f7ff;
                    border-radius: 8px;
                    border-left: 4px solid #667eea;
                }

                .llm-results h5 {
                    margin: 0 0 12px 0;
                    color: #333;
                }

                .grade-display {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    margin-bottom: 8px;
                }

                .grade-value {
                    font-size: 24px;
                    font-weight: 700;
                }

                .llm-feedback {
                    font-size: 13px;
                    color: #666;
                    margin: 8px 0 0 0;
                }

                .override-section {
                    margin-top: 20px;
                    padding-top: 20px;
                    border-top: 1px solid #eee;
                }

                .override-section h5 {
                    margin: 0 0 16px 0;
                    color: #333;
                }

                .grade-input-group, .feedback-input-group {
                    margin-bottom: 12px;
                }

                .grade-input-group label, .feedback-input-group label {
                    display: block;
                    font-size: 14px;
                    color: #333;
                    margin-bottom: 6px;
                    font-weight: 500;
                }

                .grade-input-group input {
                    width: 120px;
                    padding: 8px 12px;
                    border: 1px solid #ddd;
                    border-radius: 6px;
                    font-size: 14px;
                }

                .feedback-input-group textarea {
                    width: 100%;
                    padding: 10px 12px;
                    border: 1px solid #ddd;
                    border-radius: 6px;
                    font-size: 14px;
                    resize: vertical;
                }

                .modal-footer {
                    display: flex;
                    justify-content: flex-end;
                    gap: 12px;
                    padding: 16px 24px;
                    border-top: 1px solid #eee;
                    background: #f8f9fa;
                    border-radius: 0 0 12px 12px;
                }

                .btn-cancel, .btn-submit {
                    padding: 10px 20px;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 14px;
                    font-weight: 500;
                }

                .btn-cancel {
                    background: #e9ecef;
                    color: #333;
                }

                .btn-cancel:hover {
                    background: #dee2e6;
                }

                .btn-submit {
                    background: linear-gradient(135deg, #28a745 0%, #20c997 100%);
                    color: white;
                }

                .btn-submit:hover:not(:disabled) {
                    opacity: 0.9;
                }

                .btn-submit:disabled {
                    opacity: 0.6;
                    cursor: not-allowed;
                }
            `}</style>
        </div>
    );
};

export default EssayGradingReview;
