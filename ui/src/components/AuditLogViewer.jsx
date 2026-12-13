import { useState, useEffect } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import './auditLogViewer.css';
import toast from 'react-hot-toast';

const AuditLogViewer = () => {
    const [logs, setLogs] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filterAction, setFilterAction] = useState('ALL');
    
    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 20; // eslint-disable-line no-unused-vars
    const [totalPages, setTotalPages] = useState(1);
    const [totalCount, setTotalCount] = useState(0);

    useEffect(() => {
        fetchAuditLogs();
    }, [currentPage, pageSize, filterAction]);

    const fetchAuditLogs = async () => {
        setIsLoading(true);
        try {
            const params = { page: currentPage, pageSize };
            if (filterAction !== 'ALL') {
                params.filter = filterAction;
            }
            
            const { data } = await axiosInstance.get('/api/admin/user-roles/audit-logs', { params });
            setLogs(data.data || []);
            setTotalPages(data.totalPages || 1);
            setTotalCount(data.total || 0);
        } catch (error) {
            console.error('Error fetching audit logs:', error);
            toast.error('Failed to load audit logs');
        } finally {
            setIsLoading(false);
        }
    };

    const getActionBadgeClass = (action) => {
        switch (action) {
            case 'ROLE_CHANGED': return 'badge-role';
            case 'EXAM_ACTIVATED': return 'badge-activated';
            case 'EXAM_DEACTIVATED': return 'badge-deactivated';
            default: return '';
        }
    };

    const getActionIcon = (action) => {
        switch (action) {
            case 'ROLE_CHANGED': return '👔';
            case 'EXAM_ACTIVATED': return '✅';
            case 'EXAM_DEACTIVATED': return '❌';
            default: return '📋';
        }
    };

    const getActionDescription = (log) => {
        switch (log.action) {
            case 'ROLE_CHANGED':
                return `Changed ${log.userName || log.userEmail}'s role from ${log.oldRole} to ${log.newRole}`;
            case 'EXAM_ACTIVATED':
                return `Activated exam: ${log.examSubject}`;
            case 'EXAM_DEACTIVATED':
                return `Deactivated exam: ${log.examSubject}`;
            default:
                return 'Unknown action';
        }
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= totalPages) {
            setCurrentPage(newPage);
        }
    };

    return (
        <div className="auditLogContainer">
            <h2>📋 Audit Log</h2>
            <p className="subtitle">Track all admin actions for security and accountability</p>

            {/* Filter */}
            <div className="filterSection">
                <select 
                    value={filterAction} 
                    onChange={(e) => { setFilterAction(e.target.value); setCurrentPage(1); }}
                    className="filterSelect"
                >
                    <option value="ALL">All Actions</option>
                    <option value="ROLE_CHANGED">Role Changes Only</option>
                    <option value="EXAM_ACTIVATED">Exams Activated</option>
                    <option value="EXAM_DEACTIVATED">Exams Deactivated</option>
                </select>

                <div className="statsSummary">
                    <span className="statItem">Total: <strong>{totalCount}</strong></span>
                    <span className="statItem">Showing: <strong>{logs.length}</strong></span>
                </div>
            </div>

            {/* Logs List */}
            {isLoading ? (
                <div className="loadingState">Loading audit logs...</div>
            ) : logs.length === 0 ? (
                <div className="noResults">No audit logs found.</div>
            ) : (
                <>
                    <div className="logsList">
                        {logs.map((log, index) => (
                            <div key={log.id || index} className={`logCard ${index % 2 === 0 ? 'even' : 'odd'}`}>
                                <div className="logHeader">
                                    <span className="actionIcon">{getActionIcon(log.action)}</span>
                                    <span className={`actionBadge ${getActionBadgeClass(log.action)}`}>
                                        {log.action.replace(/_/g, ' ')}
                                    </span>
                                    <span className="timestamp">
                                        {new Date(log.timestamp).toLocaleString()}
                                    </span>
                                </div>
                                
                                <p className="actionDescription">{getActionDescription(log)}</p>
                                
                                <div className="logFooter">
                                    <span className="performedBy">
                                        Performed by: <strong>{log.performedByName}</strong>
                                    </span>
                                    {log.userEmail && (
                                        <span className="affectedUser">
                                            Affected user: {log.userEmail}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Pagination Controls */}
                    <div className="paginationControls">
                        <div className="paginationInfo">
                            Page {currentPage} of {totalPages} ({totalCount} total)
                        </div>
                        <div className="paginationButtons">
                            <button
                                onClick={() => handlePageChange(currentPage - 1)}
                                disabled={currentPage === 1 || isLoading}
                                className="pageButton"
                            >
                                ← Previous
                            </button>
                            
                            {totalPages <= 7 ? (
                                Array.from({ length: totalPages }).map((_, index) => (
                                    <button
                                        key={index}
                                        onClick={() => handlePageChange(index + 1)}
                                        disabled={currentPage === index + 1}
                                        className={`pageButton ${currentPage === index + 1 ? 'active' : ''}`}
                                    >
                                        {index + 1}
                                    </button>
                                ))
                            ) : (
                                <>
                                    <button
                                        onClick={() => handlePageChange(1)}
                                        disabled={currentPage === 1}
                                        className={`pageButton ${currentPage === 1 ? 'active' : ''}`}
                                    >
                                        1
                                    </button>
                                    {currentPage > 3 && <span className="ellipsis">...</span>}
                                    {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
                                        const pageNum = Math.max(2, currentPage - 2) + i;
                                        if (pageNum <= totalPages) {
                                            return (
                                                <button
                                                    key={i}
                                                    onClick={() => handlePageChange(pageNum)}
                                                    disabled={currentPage === pageNum}
                                                    className={`pageButton ${currentPage === pageNum ? 'active' : ''}`}
                                                >
                                                    {pageNum}
                                                </button>
                                            );
                                        }
                                        return null;
                                    })}
                                    {currentPage < totalPages - 2 && <span className="ellipsis">...</span>}
                                    <button
                                        onClick={() => handlePageChange(totalPages)}
                                        disabled={currentPage === totalPages || isLoading}
                                        className={`pageButton ${currentPage === totalPages ? 'active' : ''}`}
                                    >
                                        {totalPages}
                                    </button>
                                </>
                            )}
                            
                            <button
                                onClick={() => handlePageChange(currentPage + 1)}
                                disabled={currentPage === totalPages || isLoading}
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

export default AuditLogViewer;
