import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '../utils/AxiosInstance.jsx';
import './checkResult.css';

const CheckResult = () => {
    const navigate = useNavigate();
    
    // Search state
    const [registrationNumber, setRegistrationNumber] = useState('');
    const [examName, setExamName] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    
    // Available exams for filtering
    const [allExams, setAllExams] = useState([]);
    const [userResults, setUserResults] = useState(null);

    useEffect(() => {
        fetchAvailableExams();
    }, []);

    const fetchAvailableExams = async () => {
        try {
            const { data } = await axiosInstance.get('/api/exams');
            if (Array.isArray(data)) {
                setAllExams(data);
            }
        } catch (err) {
            console.error('Error fetching exams:', err);
        }
    };

    // Search for user results by registration number and optionally exam name
    const handleSearch = async () => {
        if (!registrationNumber.trim()) {
            setError('Please enter a Registration Number');
            return;
        }

        setIsLoading(true);
        setError(null);
        setSearchResults([]);

        try {
            // First, find the user by registration number
            const { data: users } = await axiosInstance.get('/api/the-users', {
                params: { search: registrationNumber.trim() }
            });

            if (!users || users.length === 0) {
                setError('No student found with this Registration Number');
                setIsLoading(false);
                return;
            }

            // Get the first matching user (registration numbers should be unique)
            const user = Array.isArray(users) ? users[0] : users;
            
            if (!user || !user.id) {
                setError('Invalid user data received');
                setIsLoading(false);
                return;
            }

            // Fetch this user's exam results with full details
            const { data: resultData } = await axiosInstance.get(
                `/api/user-exam-result/collate-single-user-result/${user.id}`
            );
            
            if (!resultData || !resultData.examResults || resultData.examResults.length === 0) {
                setError('No exam results found for this student');
                setIsLoading(false);
                return;
            }

            // Transform the data to match our expected format
            const transformedResults = resultData.examResults.map(r => ({
                id: r.id,
                score: r.score,
                examName: r.examName || r.exam?.subject || 'Unknown Exam',
                createdAt: r.createdAt,
                status: r.status
            }));

            // Filter by exam name if provided
            let filteredResults = transformedResults;
            if (examName.trim()) {
                const searchExam = examName.trim().toLowerCase();
                filteredResults = transformedResults.filter(result => 
                    result.examName?.toLowerCase().includes(searchExam)
                );
                
                if (filteredResults.length === 0) {
                    setError(`No results found for exam matching "${examName}"`);
                }
            }

            setSearchResults(filteredResults);
            setUserResults(user);
        } catch (err) {
            console.error('Search error:', err);
            setError(err.response?.data?.Error || err.response?.data?.error || 'Failed to search results');
        } finally {
            setIsLoading(false);
        }
    };

    // Export filtered results as CSV
    const exportToCSV = (results, filename) => {
        if (!results || results.length === 0) return;

        const headers = ['Student Name', 'Registration Number', 'Exam Name', 'Score (%)', 'Status', 'Date'];
        const rows = results.map(r => [
            userResults?.name || '',
            userResults?.registrationNumber || '',
            r.exam?.subject || 'Unknown Exam',
            typeof r.score === 'number' ? r.score.toFixed(1) : r.score,
            (typeof r.score === 'number' && r.score >= 50) ? 'PASSED' : 'FAILED',
            new Date(r.createdAt).toLocaleDateString()
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
    };

    // Calculate pass/fail status
    const getStatus = (score) => {
        if (typeof score === 'number') {
            return score >= 50 ? 'PASSED' : 'FAILED';
        }
        return 'N/A';
    };

    const getStatusClass = (score) => {
        if (typeof score === 'number') {
            return score >= 50 ? 'status-pass' : 'status-fail';
        }
        return '';
    };

    return (
        <div className="checkResultContainer">
            <h1>📋 Check Exam Result</h1>
            
            {/* Search Form */}
            <div className="searchCard">
                <h2>Search by Registration Number</h2>
                
                <div className="searchForm">
                    <div className="formGroup">
                        <label htmlFor="regNumber">Registration Number *</label>
                        <input
                            type="text"
                            id="regNumber"
                            placeholder="Enter registration number..."
                            value={registrationNumber}
                            onChange={(e) => setRegistrationNumber(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                        />
                    </div>

                    <div className="formGroup">
                        <label htmlFor="examName">Exam Name (Optional)</label>
                        <select
                            id="examName"
                            value={examName}
                            onChange={(e) => setExamName(e.target.value)}
                        >
                            <option value="">All Exams</option>
                            {allExams.map(exam => (
                                <option key={exam.id} value={exam.subject}>
                                    {exam.subject}
                                </option>
                            ))}
                        </select>
                    </div>

                    <button 
                        className="searchBtn" 
                        onClick={handleSearch}
                        disabled={isLoading}
                    >
                        {isLoading ? 'Searching...' : '🔍 Search Results'}
                    </button>
                </div>
            </div>

            {/* Error Display */}
            {error && (
                <div className="errorDisplay">
                    <p>{error}</p>
                </div>
            )}

            {/* Results Display */}
            {searchResults.length > 0 && userResults && (
                <div className="resultsCard">
                    <div className="studentHeader">
                        <h2>👤 Student Information</h2>
                        <div className="studentInfoGrid">
                            <div className="infoItem">
                                <strong>Name:</strong> {userResults.name}
                            </div>
                            <div className="infoItem">
                                <strong>Registration No.:</strong> {userResults.registrationNumber}
                            </div>
                        </div>
                    </div>

                    <div className="resultsHeader">
                        <h2>📊 Exam Results ({searchResults.length})</h2>
                        
                        {/* Export Button */}
                        <button 
                            className="exportBtn"
                            onClick={() => exportToCSV(
                                searchResults, 
                                `result_${userResults.registrationNumber}_${new Date().toISOString().split('T')[0]}.csv`
                            )}
                        >
                            📥 Export as CSV
                        </button>
                    </div>

                    <div className="resultsTableWrapper">
                        <table className="resultsTable">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Exam Name</th>
                                    <th>Score (%)</th>
                                    <th>Status</th>
                                    <th>Date Taken</th>
                                </tr>
                            </thead>
                            <tbody>
                                {searchResults.map((result, index) => (
                                    <tr key={result.id || index}>
                                        <td>{index + 1}</td>
                                        <td className="examNameCell">
                                            {result.exam?.subject || 'Unknown Exam'}
                                        </td>
                                        <td className={`scoreCell ${getStatusClass(result.score)}`}>
                                            {typeof result.score === 'number' ? result.score.toFixed(1) : 'N/A'}%
                                        </td>
                                        <td className={getStatusClass(result.score)}>
                                            {getStatus(result.score)}
                                        </td>
                                        <td>
                                            {result.createdAt 
                                                ? new Date(result.createdAt).toLocaleDateString() 
                                                : 'N/A'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Summary Stats */}
                    <div className="summaryStats">
                        <div className="statCard passed">
                            <span className="statValue">
                                {searchResults.filter(r => typeof r.score === 'number' && r.score >= 50).length}
                            </span>
                            <span className="statLabel">Passed</span>
                        </div>
                        <div className="statCard failed">
                            <span className="statValue">
                                {searchResults.filter(r => typeof r.score === 'number' && r.score < 50).length}
                            </span>
                            <span className="statLabel">Failed</span>
                        </div>
                        <div className="statCard total">
                            <span className="statValue">{searchResults.length}</span>
                            <span className="statLabel">Total Exams</span>
                        </div>
                    </div>
                </div>
            )}

            {/* No Results Yet */}
            {!isLoading && !error && searchResults.length === 0 && (
                <div className="noResults">
                    <p>Enter a registration number to search for exam results.</p>
                </div>
            )}
        </div>
    );
};

export default CheckResult;
