import React, { useState, useEffect, useRef } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import './examResultsTable.css';

const ExamResultsTable = () => {
  const [users, setUsers] = useState([]);
  const [allUsersData, setAllUsersData] = useState([]); // Store all data for export
  const [isLoading, setIsLoading] = useState(true);
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  
  // Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [examNameFilter, setExamNameFilter] = useState(''); // NEW: Filter by exam name
  
  // Debounced search — avoids firing a request per keystroke and the
  // resulting race conditions where an older response overwrites a newer page
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Guard against out-of-order responses (stale fetches overwriting fresh data)
  const requestIdRef = useRef(0);

  // Filter options state (for dropdowns)
  const [schools, setSchools] = useState([]);
  const [faculties, setFaculties] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [allExams, setAllExams] = useState([]); // For exam name filter dropdown

  // ============================================
  // FETCH DATA ON MOUNT AND WHEN FILTERS CHANGE
  // ============================================

  // Debounce the search box (350ms) before it hits the API
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    fetchPaginatedResults();
    fetchFilterOptions();
  }, [currentPage, pageSize, debouncedSearch, schoolId, facultyId, departmentId, examNameFilter]);

  const fetchPaginatedResults = async () => {
    // Sequence every request; only the latest one may update state.
    // This fixes "last page often returns blank" caused by overlapping
    // responses resolving out of order.
    const thisRequestId = ++requestIdRef.current;

    setIsLoading(true);
    try {
      const params = {
        page: currentPage,
        pageSize,
        search: debouncedSearch,
        ...(examNameFilter && { examName: examNameFilter }),
        ...(schoolId && { schoolId }),
        ...(facultyId && { facultyId }),
        ...(departmentId && { departmentId }),
      };

      const { data } = await axiosInstance.get('/api/user-exam-result/paginated-results', { params });

      if (thisRequestId !== requestIdRef.current) return; // stale response — discard

      setUsers(data.data);
      setTotalPages(data.totalPages);
      setTotalCount(data.total);
    } catch (error) {
      console.error('Error fetching results:', error);
    } finally {
      if (thisRequestId === requestIdRef.current) setIsLoading(false);
    }
  };

  const fetchFilterOptions = async () => {
    try {
      // Fetch schools for dropdown
      const { data: schoolsData } = await axiosInstance.get('/api/admin/settings/schools');
      setSchools(schoolsData);
      
      // Fetch all exams for exam name filter
      const { data: examsData } = await axiosInstance.get('/api/exams');
      if (Array.isArray(examsData)) {
        setAllExams(examsData);
      }
      
      // Always fetch ALL faculties and departments so dropdowns are populated on load
      // This allows filtering by faculty/department independently of school selection
      const { data: allFaculties } = await axiosInstance.get('/api/admin/settings/faculties');
      if (Array.isArray(allFaculties)) {
        setFaculties(allFaculties);
      }
      
      const { data: allDepartments } = await axiosInstance.get('/api/admin/settings/departments');
      if (Array.isArray(allDepartments)) {
        setDepartments(allDepartments);
      }
      
      // If a school is selected, also fetch its specific faculties for cascade filtering
      if (schoolId) {
        const { data: facultiesData } = await axiosInstance.get(`/api/admin/settings/faculties/school/${schoolId}`);
        setFaculties(facultiesData || []);
        
        // If a faculty is selected, fetch its departments
        if (facultyId) {
          const { data: deptsData } = await axiosInstance.get(`/api/admin/settings/departments/faculty/${facultyId}`);
          setDepartments(deptsData || []);
        }
      }
    } catch (error) {
      console.error('Error fetching filter options:', error);
    }
  };

  // Handle school change - independent filter (doesn't affect faculty/department dropdowns)
  const handleSchoolChange = async (e) => {
    const selectedSchoolId = e.target.value;
    setSchoolId(selectedSchoolId);
    setCurrentPage(1); // Reset to first page when filter changes
  };

  // Handle faculty change - independent filter (doesn't affect department dropdown)
  const handleFacultyChange = async (e) => {
    const selectedFacultyId = e.target.value;
    setFacultyId(selectedFacultyId);
    setCurrentPage(1); // Reset to first page when filter changes
  };

  // Handle exam name filter change
  const handleExamNameFilterChange = (e) => {
    setExamNameFilter(e.target.value);
    setCurrentPage(1);
  };

  // Handle page change
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
    }
  };

  // Reset all filters
  const resetFilters = () => {
    setSearchQuery('');
    setSchoolId('');
    setFacultyId('');
    setDepartmentId('');
    setExamNameFilter('');
    setCurrentPage(1);
  };

  // ============================================
  // EXPORT FUNCTIONS
  // ============================================

  /**
   * Flatten user exam results into individual rows for CSV export
   */
  const flattenResultsForExport = (usersData) => {
    const flatRows = [];
    
    usersData.forEach(user => {
      if (!user.examResults || user.examResults.length === 0) {
        // User with no exams - add single row
        flatRows.push({
          'Name': user.name,
          'Email': user.email,
          'Registration Number': user.registrationNumber || 'N/A',
          'School': user.school?.name || 'N/A',
          'Faculty': user.faculty?.name || 'N/A',
          'Department': user.department?.name || 'N/A',
          'Level': user.level || 'N/A',
          'Exam Name': 'No Exam Taken',
          'Score (%)': 'N/A',
          'Status': 'N/A',
          'Date': 'N/A'
        });
      } else {
        // One row per exam result
        user.examResults.forEach(result => {
          const score = typeof result.score === 'number' ? parseFloat(result.score).toFixed(1) : 'N/A';
          const isPassing = typeof result.score === 'number' && result.score >= 50;
          
          flatRows.push({
            'Name': user.name,
            'Email': user.email,
            'Registration Number': user.registrationNumber || 'N/A',
            'School': user.school?.name || 'N/A',
            'Faculty': user.faculty?.name || 'N/A',
            'Department': user.department?.name || 'N/A',
            'Level': user.level || 'N/A',
            'Exam Name': result.examName || result.exam?.subject || 'Unknown Exam',
            'Score (%)': score,
            'Status': isPassing ? 'PASSED ✓' : 'FAILED ✗',
            'Date': result.date ? new Date(result.date).toLocaleDateString() : 'N/A'
          });
        });
      }
    });
    
    return flatRows;
  };

  /**
   * Export currently filtered/visible results as CSV
   */
  const exportFilteredResults = () => {
    if (users.length === 0) {
      alert('No results to export');
      return;
    }

    const csvData = flattenResultsForExport(users);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    generateCSV(csvData, `exam_results_filtered_${timestamp}.csv`);
  };

  /**
   * Export ALL results from all pages as CSV
   */
  const exportAllResults = async () => {
    try {
      setIsLoading(true);
      
      // Fetch ALL users (no pagination) to ensure complete export
      const { data } = await axiosInstance.get('/api/user-exam-result/paginated-results', {
        params: { page: 1, pageSize: 10000 } // Large page size to get all
      });

      if (!data.data || data.data.length === 0) {
        alert('No results available to export');
        setIsLoading(false);
        return;
      }

      const csvData = flattenResultsForExport(data.data);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-'); // e.g., 2026-12-06T09-01-22-456Z
      generateCSV(csvData, `all_exam_results_${timestamp}.csv`);
      
    } catch (error) {
      console.error('Error exporting all results:', error);
      alert('Failed to export all results. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Generate and download CSV file
   */
  const generateCSV = (data, filename) => {
    if (!data || data.length === 0) return;

    // Get headers from first object keys
    const headers = Object.keys(data[0]);
    
    // Build CSV content
    const csvRows = [
      headers.join(','), // Header row
      ...data.map(row => 
        headers.map(header => {
          let value = row[header] || '';
          // Escape quotes and wrap in quotes if contains comma
          value = String(value).replace(/"/g, '""');
          return value.includes(',') ? `"${value}"` : value;
        }).join(',')
      )
    ];

    const csvContent = csvRows.join('\n');
    
    // Create blob and download link
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // NOTE: The exam-name filter is now applied SERVER-SIDE (examName param),
  // so pagination counts stay correct and pages never blank out.
  const filteredUsers = users;

  return (
    <div className="examResultsContainer">
      <h2>📊 Exam Results</h2>
      
      {/* Search and Filters Section */}
      <div className="filtersSection">
        <div className="searchBox">
          <input 
            type="text" 
            placeholder="🔍 Search by name, email, or registration number..." 
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
          />
        </div>
        
        <div className="filterDropdowns">
          {/* School Filter */}
          <select 
            value={schoolId} 
            onChange={handleSchoolChange}
            className="filterSelect"
          >
            <option value="">All Schools</option>
            {schools.map(school => (
              <option key={school.id} value={school.id}>{school.name}</option>
            ))}
          </select>

          {/* Faculty Filter */}
          <select 
            value={facultyId} 
            onChange={handleFacultyChange}
            className="filterSelect"
          >
            <option value="">All Faculties</option>
            {faculties.map(faculty => (
              <option key={faculty.id} value={faculty.id}>{faculty.name}</option>
            ))}
          </select>

          {/* Department Filter */}
          <select 
            value={departmentId} 
            onChange={(e) => { setDepartmentId(e.target.value); setCurrentPage(1); }}
            className="filterSelect"
          >
            <option value="">All Departments</option>
            {departments.map(dept => (
              <option key={dept.id} value={dept.id}>{dept.name}</option>
            ))}
          </select>

          {/* Exam Name Filter - NEW */}
          <select 
            value={examNameFilter} 
            onChange={handleExamNameFilterChange}
            className="filterSelect"
          >
            <option value="">All Exams</option>
            {allExams.map(exam => (
              <option key={exam.id} value={exam.subject}>
                {exam.subject}
              </option>
            ))}
          </select>

          {/* Reset Filters Button */}
          {(searchQuery || schoolId || facultyId || departmentId || examNameFilter) && (
            <button className="resetFiltersBtn" onClick={resetFilters}>
              ✖ Reset All
            </button>
          )}
        </div>
      </div>

      {/* Results Summary & Export Buttons */}
      <div className="resultsSummary">
        <span className="totalRecords">
          Showing {filteredUsers.length} of {totalCount} records
        </span>
        
        <div className="exportButtonsGroup">
          {/* Export Filtered Results (current page) */}
          {users.length > 0 && (
            <button 
              className="exportCsvBtn"
              onClick={exportFilteredResults}
              disabled={filteredUsers.length === 0}
            >
              📥 Export Filtered CSV
            </button>
          )}
          
          {/* Export ALL Results */}
          <button 
            className="exportAllBtn"
            onClick={exportAllResults}
            disabled={isLoading}
          >
            {isLoading ? '⏳ Loading...' : '📥 Export All Results'}
          </button>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && currentPage === 1 ? (
        <div className="loadingState">Loading results...</div>
      ) : filteredUsers.length === 0 ? (
        <div className="noResults">
          {examNameFilter 
            ? `No students found with exam matching "${examNameFilter}".`
            : 'No exam results found matching your criteria.'}
        </div>
      ) : (
        <>
          {/* Results Table - Individual Exam Scores */}
          <div className="tableContainer">
            <table className="resultsTable">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Reg. No.</th>
                  <th>School</th>
                  <th>Faculty</th>
                  <th>Department</th>
                  <th>Level</th>
                  <th>Exam Name</th>
                  <th>Score (%)</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user, userIndex) => 
                  user.examResults && user.examResults.length > 0
                    ? user.examResults.map((result, resultIndex) => {
                        const score = typeof result.score === 'number' ? parseFloat(result.score).toFixed(1) : 'N/A';
                        const isPassing = typeof result.score === 'number' && result.score >= 50;
                        
                        return (
                          <tr 
                            key={`${user.id}-${result.id || resultIndex}`} 
                            className={(userIndex + resultIndex) % 2 === 0 ? 'evenRow' : 'oddRow'}
                          >
                            {(resultIndex === 0) && (
                              <td rowSpan={user.examResults.length}>
                                {(currentPage - 1) * pageSize + userIndex + 1}
                              </td>
                            )}
                            {(resultIndex === 0) && (
                              <td className="nameCell" rowSpan={user.examResults.length}>
                                {user.name}
                              </td>
                            )}
                            {(resultIndex === 0) && (
                              <td rowSpan={user.examResults.length}>
                                {user.email}
                              </td>
                            )}
                            {(resultIndex === 0) && (
                              <td rowSpan={user.examResults.length}>
                                {user.registrationNumber || 'N/A'}
                              </td>
                            )}
                            {(resultIndex === 0) && (
                              <td rowSpan={user.examResults.length}>
                                {user.school?.name || '—'}
                              </td>
                            )}
                            {(resultIndex === 0) && (
                              <td rowSpan={user.examResults.length}>
                                {user.faculty?.name || '—'}
                              </td>
                            )}
                            {(resultIndex === 0) && (
                              <td rowSpan={user.examResults.length}>
                                {user.department?.name || '—'}
                              </td>
                            )}
                            {(resultIndex === 0) && (
                              <td rowSpan={user.examResults.length}>
                                {user.level || '—'}
                              </td>
                            )}
                            <td>{result.examName || result.exam?.subject || 'Unknown Exam'}</td>
                            <td className={`score-cell-individual ${isPassing ? 'pass-score' : 'fail-score'}`}>
                              {score}%
                            </td>
                            <td>
                              <span className={`status-badge-cell ${isPassing ? 'status-badge-pass' : 'status-badge-fail'}`}>
                                {isPassing ? '✓ PASSED' : '✗ FAILED'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    : (
                        // User with no exam results
                        <tr key={user.id} className={userIndex % 2 === 0 ? 'evenRow' : 'oddRow'}>
                          <td>{(currentPage - 1) * pageSize + userIndex + 1}</td>
                          <td className="nameCell">{user.name}</td>
                          <td>{user.email}</td>
                          <td>{user.registrationNumber || 'N/A'}</td>
                          <td>{user.school?.name || '—'}</td>
                          <td>{user.faculty?.name || '—'}</td>
                          <td>{user.department?.name || '—'}</td>
                          <td>{user.level || '—'}</td>
                          <td>No Exam Taken</td>
                          <td>N/A</td>
                          <td>—</td>
                        </tr>
                      )
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="paginationControls">
            <button 
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1 || isLoading}
              className="pageButton"
            >
              ← Previous
            </button>
            
            <span className="pageInfo">
              Page {currentPage} of {totalPages} ({totalCount} total)
            </span>
            
            <button 
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages || isLoading}
              className="pageButton"
            >
              Next →
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default ExamResultsTable;
