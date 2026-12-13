import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import "./examResult.css";
import axiosInstance from '../utils/AxiosInstance';
import { AuthContext } from '../utils/AuthContext.jsx';
import usePreventNavigation from '../utils/usePreventNavigation.js';

const ExamResult = () => {
  const navigate = useNavigate();
  const [score, setScore] = useState(0);
  const [data, setData] = useState({});
  const [examSubject, setExamSubject] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const { user, selectedExam } = useContext(AuthContext);

  // Prevent back/forward navigation on the result page
  usePreventNavigation(true);

  console.log('[RESULT] Loading exam result page for user:', user?.name);

  const fetchExamResult = async () => {
    try {
      console.log('[RESULT] Fetching exam result...', { userId: user.id, examId: selectedExam });

      // Use GET endpoint with userId and examId as path parameters
      const { data } = await axiosInstance.get(
        `/api/user-exam-result/get-user-exam-result/${user.id}/${selectedExam}`
      );

      console.log('[RESULT] Exam result received:', data);

      setData(data);

      // Extract exam subject from result data (primary source)
      if (data.exam && data.exam.subject) {
        setExamSubject(data.exam.subject);
        console.log('[RESULT] Exam subject from result:', data.exam.subject);
      }

      // FIX: Properly extract score from the response
      if (data && data.score !== undefined) {
        setScore(data.score);
      } else if (data && data.userExamResult && data.userExamResult.score !== undefined) {
        setScore(data.userExamResult.score);
      } else if (data && typeof data === 'number') {
        // Direct score value
        setScore(data);
      } else {
        console.warn('[RESULT] Could not extract score from response:', data);
        setError('Unable to load your exam result. Please contact the administrator.');
      }

      setLoading(false);
    } catch (error) {
      console.error("[RESULT] Error fetching exam result:", error);
      setError(error.response?.data?.Error || error.response?.data?.error || 'Failed to load exam result');
      setLoading(false);
    }
  };


  //fetchSelectedExam from the server by selectedExam id 
  const fetchSelectedExam = async () => {
    try {
      if (!selectedExam) {
        setError('No exam selected. Please select an exam first.');
        return;
      }
      const { data } = await axiosInstance.get(`/api/exams/${selectedExam}`);
      if (data.subject) {
        setExamSubject(data.subject);
        console.log('[RESULT] Exam subject loaded from exam API:', data.subject);
      }
    } catch (error) {
      console.error("[RESULT] Error fetching selected exam:", error);
      setError('Failed to load exam details');
    }
  }

  useEffect(() => {
    if (user && user.id && selectedExam) {
      fetchExamResult();
      fetchSelectedExam();
    } else {
      setLoading(false);
      setError('User information not available. Please log in again.');
    }
  }, []);

  // ============================================
  // HIGH STAKES EXAM LOGIC: Pass/Fail at 50%
  // ============================================
  const isPassing = score >= 50;

  const getStatusColor = () => {
    if (isPassing) return 'pass';      // Green for passing (≥50%)
    return 'fail';                       // Red for failing (<50%)
  };

  const getStatusText = () => {
    if (isPassing) return "PASSED ";
    return "FAILED ";
  };

  const getScoreMessage = () => {
    if (score >= 90) return "Outstanding performance";
    if (score >= 70) return "Excellent work ";
    if (score >= 50) return "Good effort";
    if (score >= 40) return "Below passing";
    return " There is room for improvement";
  };

  const getScoreColorClass = () => {
    if (isPassing) return 'pass';      // Green
    return 'fail';                       // Red
  };

  if (loading) {
    return (
      <div className='examResult loading'>
        <div className="spinner"></div>
        <p>Loading your results...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className='examResult error-state'>
        <h1>📋 Exam Result</h1>
        <div className="result-card error-card">
          <p className="error-message">{error}</p>
          <button className="back-btn" onClick={() => navigate('/select-exam')}>
            ← Back to Exams
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className='examResult'>
      <h1>📋 Exam Result</h1>

      <div className={`result-card ${getStatusColor()}`}>
        {/* Student Info */}
        <div className="student-info">
          <p className="student-name">{user?.name || 'Student'}</p>
          <p className="exam-subject">{examSubject || data.exam?.subject || 'Unknown Exam'}</p>
        </div>

        {/* Score Display with Pass/Fail */}
        <div className={`score-display ${getStatusColor()}`}>
          <div className="score-circle">
            <span className="score-value">{Number(score).toFixed(1)}</span>
            <span className="score-label">%</span>
          </div>

          {/* Pass/Fail Status Badge */}
          <div className={`status-badge ${getStatusColor()}`}>
            {getStatusText()}
          </div>

          <p className="score-message">{getScoreMessage()}</p>
        </div>

        {/* Progress Bar - Green if passing, Red if failing */}
        <div className="progress-bar-container">
          <div
            className={`progress-bar ${getStatusColor()}`}
            style={{ width: `${Math.min(Math.max(score, 0), 100)}%` }}
          >
            <span>{Number(score).toFixed(1)}%</span>
          </div>
        </div>

        {/* Detailed Results */}
        {data && (
          <div className="result-details">
            {data.exam && (
              <p><strong>Exam:</strong> {data.exam.subject || examSubject || 'Unknown Exam'}</p>
            )}
            {data.userResponses && Array.isArray(data.userResponses) && (
              <>
                <p><strong>Total Questions:</strong> {data.userResponses.length}</p>
                <p><strong>Correct Answers:</strong> {data.userResponses.filter(r => r.isCorrect).length}</p>
                <p><strong>Incorrect Answers:</strong> {data.userResponses.filter(r => !r.isCorrect).length}</p>
              </>
            )}
            {data.metadata && (
              <>
                <p><strong>Total Time Spent:</strong> {(data.metadata.totalTimeSpent / 60000).toFixed(1)} minutes</p>
                <p><strong>Questions Answered:</strong> {data.metadata.totalAnswered}</p>
                <p><strong>Submitted At:</strong> {new Date(data.metadata.submittedAt || data.createdAt).toLocaleString()}</p>
              </>
            )}
            {!data.metadata && data.createdAt && (
              <p><strong>Submitted At:</strong> {new Date(data.createdAt).toLocaleString()}</p>
            )}
          </div>
        )}

      </div>
    </div>
  );
};

export default ExamResult;
