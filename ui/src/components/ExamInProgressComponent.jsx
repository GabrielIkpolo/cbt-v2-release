import { useEffect, useRef, useState } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import './examInProgressComponent.css';

const ExamInProgressComponent = () => {
    const [examsInProgress, setExamsInProgress] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, _setPageSize] = useState(20); // eslint-disable-line no-unused-vars
    const [total, setTotal] = useState(0);

    // ============================================
    // FETCH DATA — with search and pagination support
    // ============================================
    const fetchExamsInProgress = async () => {
        setIsLoading(true);
        try {
            console.log('[ADMIN-FETCH] Making API call - page:', page, '| search:', searchQuery);
            const { data } = await axiosInstance.get('/api/all-exams-in-progress', {
                params: { page, pageSize, search: searchQuery },
            });

            let examData = [];
            let totalData = 0;

            if (Array.isArray(data)) {
                examData = data;
                totalData = data.length;
            } else if (data && typeof data === 'object') {
                examData = Array.isArray(data.data) ? data.data : [];
                totalData = data.total || examData.length;
            }

            console.log('[ADMIN-FETCH] Received', examData.length, 'exams in progress');
            examData.forEach(exam => {
                console.log('[ADMIN-FETCH] -', exam.examSubject, '| Score:', exam.score, '| Answered:', exam.answeredQuestionsCount, '/', exam.totalQuestions);
            });

            setExamsInProgress(examData);
            setTotal(totalData);
            setError(null);
        } catch (error) {
            console.error('Error fetching exams in progress:', error);
            setExamsInProgress([]);
            setTotal(0);
            const errorMsg = error.response?.data?.error || error.message || "Failed to load exam in progress";
            setError(errorMsg);
        } finally {
            setIsLoading(false);
        }
    };

    // ============================================
    // INITIAL LOAD + FILTER CHANGES
    // Re-fetch when page, pageSize, or search changes
    // ============================================
    useEffect(() => {
        fetchExamsInProgress();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, pageSize, searchQuery]);

    // ============================================
    // AUTO-REFRESH: Poll every 50 seconds for live updates
    // BUG FIX: the previous effect had NO dependency array, so it was
    // torn down and recreated on every render — resetting the timer each
    // time state changed. We now use a ref to always call the latest
    // fetch function from a single stable interval.
    // Polling pauses while the browser tab is hidden (saves DB load)
    // and resumes with an immediate refresh when the tab becomes visible.
    // ============================================
    const fetchRef = useRef(fetchExamsInProgress);
    fetchRef.current = fetchExamsInProgress;

    useEffect(() => {
        console.log('[ADMIN-POLL] Starting auto-refresh interval (50 seconds)');
        const interval = setInterval(() => {
            if (document.hidden) return; // skip polling while tab is in background
            console.log('[ADMIN-POLL] Fetching exam progress...');
            fetchRef.current();
        }, 50000); // Refresh every 50 seconds

        // Refresh immediately when the admin switches back to this tab
        const handleVisibility = () => {
            if (!document.hidden) fetchRef.current();
        };
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            console.log('[ADMIN-POLL] Stopping auto-refresh interval');
            clearInterval(interval);
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, []); // Empty deps: one stable interval for the component lifetime

    const handleSearch = (event) => {
        setSearchQuery(event.target.value);
        setPage(1); // Reset to the first page when search changes
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= Math.ceil(total / pageSize)) {
            setPage(newPage);
        }
    };

    const handleSubmit = async (userId, examId) => {
        if (window.confirm('Are you sure you want to submit this exam for the user?')) {
            try {
                await axiosInstance.post('/api/user-exam-result/submit-final-exam-result', { userId, examId });
                alert('Exam submitted successfully!');
                fetchExamsInProgress(); // Refresh the list
            } catch (error) {
                console.error('Error submitting exam:', error);
                alert('Failed to submit exam.');
            }
        }
    };

    const handleDelete = async (userId) => {
        if (window.confirm('Are you sure you want to delete this exam entry? This action cannot be undone.')) {
            try {
                await axiosInstance.delete(`/api/remove-user-exam-details/${userId}`);
                alert('Exam entry deleted successfully!');
                fetchExamsInProgress(); // Refresh the list
            } catch (error) {
                console.error('Error deleting exam in progress:', error);
                alert('Failed to delete exam entry.');
            }
        }
    };

    const totalPages = Math.ceil(total / pageSize);

    return (
        <div className="examInProgressView">
            <h1>📝 Exams in Progress</h1>
            
            {/* Search and Status Bar */}
            <div className="searchAndStatusContainer">
                <div className="searchBoxWrapper">
                    <input
                        type="text"
                        placeholder="🔍 Search by name, email, or registration number..."
                        value={searchQuery}
                        onChange={handleSearch}
                        className="searchBox"
                    />
                </div>
                <div className="liveStatusBadge">
                    🟢 Live updating (every 50s)
                </div>
                <button
                    onClick={() => fetchExamsInProgress()}
                    disabled={isLoading}
                    className="refreshNowButton"
                    title="Fetch the latest progress immediately"
                >
                    {isLoading ? '⏳ Refreshing…' : '↻ Refresh now'}
                </button>
            </div>

            {isLoading && examsInProgress.length === 0 ? (
                <div className="loadingState">Loading exam progress...</div>
            ) : error ? (
                <div className="errorState">
                    <p className="errorMessage">{error}</p>
                </div>
            ) : examsInProgress.length === 0 ? (
                <div className="noResultsState">
                    <p>No exams currently in progress</p>
                </div>
            ) : (
                <>
                    {/* Results Summary */}
                    <div className="resultsSummary">
                        <span className="totalRecords">
                            Showing {examsInProgress.length} of {total} students
                        </span>
                    </div>

                    {/* Exam Progress Table */}
                    <div className="tableContainer">
                        <table className="examInProgressTable">
                            <thead className="examInProgressTableHead">
                                <tr className="examInProgressTr">
                                    <th className="examInProgressTh">#</th>
                                    <th className="examInProgressTh">Student Name</th>
                                    <th className="examInProgressTh">Email</th>
                                    <th className="examInProgressTh">Exam Subject</th>
                                    <th className="examInProgressTh">Progress</th>
                                    <th className="examInProgressTh">Score (%)</th>
                                    <th className="examInProgressTh">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="examInProgressTableBody">
                                {examsInProgress.map((exam, index) => {
                                    if (!exam || !exam.id) return null;
                                    
                                    const progressPercent = parseFloat(exam.progressPercent) || 0;
                                    const isHighProgress = progressPercent >= 75;
                                    const isMediumProgress = progressPercent >= 50 && progressPercent < 75;
                                    
                                    return (
                                        <tr 
                                            className={`examInProgressTr ${index % 2 === 0 ? 'evenRow' : 'oddRow'}`} 
                                            key={exam.id}
                                        >
                                            <td className="examInProgressTd">{(page - 1) * pageSize + index + 1}</td>
                                            <td className="examInProgressTd studentNameCell">
                                                {exam.userEmail?.split('@')[0] || 'N/A'}
                                            </td>
                                            <td className="examInProgressTd">{exam.userEmail || 'N/A'}</td>
                                            <td className="examInProgressTd">{exam.examSubject || 'N/A'}</td>
                                            <td className="examInProgressTd">
                                                <div className="progressCell">
                                                    <span className="progressText">
                                                        {exam.answeredQuestionsCount}/{exam.totalQuestions}
                                                    </span>
                                                    <div className="progressBarWrapper">
                                                        <div
                                                            className={`miniProgressBar ${isHighProgress ? 'high' : isMediumProgress ? 'medium' : 'low'}`}
                                                            style={{ width: `${progressPercent}%` }}
                                                        />
                                                    </div>
                                                    <span className="progressPercent">{progressPercent.toFixed(0)}%</span>
                                                </div>
                                            </td>
                                            <td className="examInProgressTd">
                                                <span className={`scoreBadge ${parseFloat(exam.score) >= 50 ? 'passing' : 'failing'}`}>
                                                    {exam.liveScore || `${exam.score.toFixed(1)}%`}
                                                </span>
                                            </td>
                                            <td className="examInProgressTd actionCell">
                                                <button
                                                    onClick={() => handleSubmit(exam.userId, exam.examId)}
                                                    className="actionButton submitButton"
                                                    title="Submit exam for this user"
                                                >
                                                    ✓ Submit
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(exam.userId)}
                                                    className="actionButton deleteButton"
                                                    title="Remove this exam entry"
                                                >
                                                    ✕ Delete
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Controls */}
                    <div className="paginationControls">
                        <div className="paginationInfo">
                            Page {page} of {totalPages} ({total} total)
                        </div>
                        <div className="paginationButtons">
                            <button
                                onClick={() => handlePageChange(page - 1)}
                                disabled={page === 1 || isLoading}
                                className="pageButton"
                            >
                                ← Previous
                            </button>
                            
                            {/* Show page numbers with ellipsis for large page counts */}
                            {totalPages <= 7 ? (
                                Array.from({ length: totalPages }).map((_, index) => (
                                    <button
                                        key={index}
                                        onClick={() => handlePageChange(index + 1)}
                                        disabled={page === index + 1}
                                        className={`pageButton ${page === index + 1 ? 'active' : ''}`}
                                    >
                                        {index + 1}
                                    </button>
                                ))
                            ) : (
                                <>
                                    <button
                                        onClick={() => handlePageChange(1)}
                                        disabled={page === 1}
                                        className={`pageButton ${page === 1 ? 'active' : ''}`}
                                    >
                                        1
                                    </button>
                                    {page > 3 && <span className="ellipsis">...</span>}
                                    {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
                                        const pageNum = Math.max(2, page - 2) + i;
                                        if (pageNum <= totalPages) {
                                            return (
                                                <button
                                                    key={i}
                                                    onClick={() => handlePageChange(pageNum)}
                                                    disabled={page === pageNum}
                                                    className={`pageButton ${page === pageNum ? 'active' : ''}`}
                                                >
                                                    {pageNum}
                                                </button>
                                            );
                                        }
                                        return null;
                                    })}
                                    {page < totalPages - 2 && <span className="ellipsis">...</span>}
                                    <button
                                        onClick={() => handlePageChange(totalPages)}
                                        disabled={page === totalPages || isLoading}
                                        className={`pageButton ${page === totalPages ? 'active' : ''}`}
                                    >
                                        {totalPages}
                                    </button>
                                </>
                            )}
                            
                            <button
                                onClick={() => handlePageChange(page + 1)}
                                disabled={page === totalPages || isLoading}
                                className="pageButton"
                            >
                                Next →
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default ExamInProgressComponent;
