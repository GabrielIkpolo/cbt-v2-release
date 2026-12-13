import { useState, useEffect } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import './examStatusManagement.css';
import toast from 'react-hot-toast';

const PAGE_SIZE = 10;

const ExamStatusManagement = () => {
    const [exams, setExams] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filterActive, setFilterActive] = useState('ALL');

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        fetchExams();
    }, []);

    const fetchExams = async () => {
        setIsLoading(true);
        try {
            const { data } = await axiosInstance.get('/api/admin/exam-status/exams-with-status');
            setExams(data || []);
        } catch (error) {
            console.error('Error fetching exams:', error);
            toast.error('Failed to load exams');
        } finally {
            setIsLoading(false);
        }
    };

    const handleToggleStatus = async (examId, currentStatus) => {
        try {
            const newStatus = !currentStatus;
            const action = newStatus ? 'activate' : 'deactivate';
            
            if (!window.confirm(`Are you sure you want to ${action} this exam?`)) {
                return;
            }

            await axiosInstance.put('/api/admin/exam-status/exam-status', {
                examId,
                isActive: newStatus
            });

            // Update local state
            setExams(prevExams => 
                prevExams.map(exam => 
                    exam.id === examId ? { ...exam, isActive: newStatus } : exam
                )
            );

            toast.success(`Exam ${action}d successfully`);
        } catch (error) {
            console.error('Error toggling exam status:', error);
            toast.error(error.response?.data?.error || 'Failed to update exam status');
        }
    };

    const filteredExams = filterActive === 'ALL' 
        ? exams 
        : exams.filter(exam => exam.isActive === (filterActive === 'ACTIVE'));

    // Client-side pagination over the already-loaded exam list
    const totalPages = Math.max(1, Math.ceil(filteredExams.length / PAGE_SIZE));
    const safeCurrentPage = Math.min(currentPage, totalPages); // clamp after filter changes shrink the list
    const paginatedExams = filteredExams.slice(
        (safeCurrentPage - 1) * PAGE_SIZE,
        safeCurrentPage * PAGE_SIZE
    );

    return (
        <div className="examStatusContainer">
            <h2>📚 Exam Status Management</h2>
            <p className="subtitle">Activate or deactivate exams. Inactive exams are hidden from students.</p>

            {/* Filter */}
            <div className="filterSection">
                <select 
                    value={filterActive} 
                    onChange={(e) => { setFilterActive(e.target.value); setCurrentPage(1); }}
                    className="filterSelect"
                >
                    <option value="ALL">All Exams</option>
                    <option value="ACTIVE">Active Only</option>
                    <option value="INACTIVE">Inactive Only</option>
                </select>

                <div className="statsSummary">
                    <span className={`statItem active`}>
                        Active: <strong>{exams.filter(e => e.isActive).length}</strong>
                    </span>
                    <span className={`statItem inactive`}>
                        Inactive: <strong>{exams.filter(e => !e.isActive).length}</strong>
                    </span>
                </div>
            </div>

            {/* Exams Table */}
            {isLoading ? (
                <div className="loadingState">Loading exams...</div>
            ) : filteredExams.length === 0 ? (
                <div className="noResults">No exams found.</div>
            ) : (
                <div className="tableContainer">
                    <table className="statusTable">
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Exam Name</th>
                                <th>Status</th>
                                <th>Duration</th>
                                <th>Total Taken</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {paginatedExams.map((exam, index) => (
                                <tr key={exam.id} className={`statusRow ${index % 2 === 0 ? 'even' : 'odd'} ${!exam.isActive ? 'inactive-row' : ''}`}>
                                    <td>{(safeCurrentPage - 1) * PAGE_SIZE + index + 1}</td>
                                    <td className="nameCell">{exam.subject}</td>
                                    <td>
                                        <span className={`statusBadge ${exam.isActive ? 'active-badge' : 'inactive-badge'}`}>
                                            {exam.isActive ? '✅ Active' : '❌ Inactive'}
                                        </span>
                                    </td>
                                    <td>{exam.durationMinutes} min</td>
                                    <td>{exam.totalExamsTaken}</td>
                                    {/* FIX: removed stray empty <td>N/A</td> that shifted every column
                                        right — it made 'N/A' appear under the Action header and pushed
                                        the toggle button outside the table */}
                                    <td>
                                        <button
                                            onClick={() => handleToggleStatus(exam.id, exam.isActive)}
                                            className={`toggleBtn ${exam.isActive ? 'deactivate' : 'activate'}`}
                                        >
                                            {exam.isActive ? '🔒 Deactivate' : '🔓 Activate'}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                        <div className="paginationControls">
                            <button
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={safeCurrentPage === 1 || isLoading}
                                className="pageButton"
                            >
                                ← Previous
                            </button>
                            <span className="paginationInfo">
                                Page {safeCurrentPage} of {totalPages} ({filteredExams.length} exams)
                            </span>
                            <div className="paginationNumbers">
                                {Array.from({ length: totalPages }, (_, i) => (
                                    <button
                                        key={i}
                                        onClick={() => setCurrentPage(i + 1)}
                                        disabled={safeCurrentPage === i + 1}
                                        className={`pageButton ${safeCurrentPage === i + 1 ? 'active' : ''}`}
                                    >
                                        {i + 1}
                                    </button>
                                ))}
                            </div>
                            <button
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={safeCurrentPage === totalPages || isLoading}
                                className="pageButton"
                            >
                                Next →
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Info Box */}
            <div className="infoBox">
                <h4>ℹ️ How it works:</h4>
                <ul>
                    <li><strong>Active exams</strong> are visible to students on the Select Exam page</li>
                    <li><strong>Inactive exams</strong> are hidden from students but remain in the system</li>
                    <li>You can toggle status at any time — no data is deleted</li>
                    <li>All actions are logged in the Audit Log for accountability</li>
                </ul>
            </div>
        </div>
    );
};

export default ExamStatusManagement;
