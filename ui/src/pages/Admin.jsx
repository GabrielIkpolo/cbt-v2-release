import React, { useContext, useEffect, useState } from 'react'
import "./admin.css";
import axiosInstance from '../utils/AxiosInstance';
import { AuthContext } from '../utils/AuthContext.jsx';
import toast from 'react-hot-toast';
import AnsweredQuestionsManager from '../components/AnsweredQuestionsManager.jsx';
import UploadCSV from './UploadCSV.jsx';
import ExamResultsTable from '../components/ExamResultsTable.jsx';
import ImageUpload from '../components/ImageUpload.jsx';
import DeleteUploadedExam from '../components/DeleteUploadedExam.jsx';
import DeleteUserComponent from '../components/DeleteUserComponent.jsx';
import SimpleButton from '../components/SimpleButton.jsx';
import ExamInProgressComponent from '../components/ExamInProgressComponent.jsx';
import EssayGradingReview from '../components/EssayGradingReview.jsx';
import FacultiesManagement from './FacultiesManagement.jsx';
import DepartmentsManagement from './DepartmentsManagement.jsx';
import SchoolsManagement from './SchoolsManagement.jsx';
import ResetExamProgress from '../components/ResetExamProgress.jsx';
import Feedback from '../components/Feedback.jsx';
import UserRolesManagement from '../components/UserRolesManagement.jsx';
import ManualQuestionEntry from '../components/ManualQuestionEntry.jsx';
import AuditLogViewer from '../components/AuditLogViewer.jsx';
import ExamStatusManagement from '../components/ExamStatusManagement.jsx';
import QuestionExport from '../components/QuestionExport.jsx';

// Menu items a LECTURER is allowed to see (limited role: question management + exam images)
const LECTURER_ALLOWED = ['fileUpload', 'imageUpload', 'manualQuestionEntry', 'questionExport'];

const Admin = () => {
    const { user } = useContext(AuthContext);
    const isLecturer = user?.role === 'LECTURER';

    const [users, setUsers] = useState([]);
    const [searchQuery, setSearchQuery] = useState("");
    // Lecturers land on Upload Exam; admins keep the default User Management view
    const [activeComponent, setActiveComponent] = useState(isLecturer ? "fileUpload" : "User Management");

    //Pagination functionality
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(50);
    const [totalPages, setTotalPages] = useState(1);

    // fetch all users when component mounts
    useEffect(() => {
        const fetchUsers = async () => {
            try {
                const { data } = await axiosInstance.get(`/api/the-users`);
                setUsers(data);
            } catch (error) {
                console.error("Error fetching users", error);
            }
        };

        fetchUsers();
    }, []);

    // Fetch all users in a paginated way
    useEffect(() => {
        const fetchPaginatedUsers = async () => {
            try {
                const { data } = await axiosInstance.get(`/api/paginated-users`, {
                    params: {
                        page: currentPage,
                        pageSize: pageSize,
                        search: searchQuery
                    }
                });
                setUsers(data.data);
                setTotalPages(data.totalPages);
            } catch (error) {
                console.error("Error fetching users", error);
            }
        };

        fetchPaginatedUsers();
    }, [currentPage, pageSize, searchQuery]);


    // Function to handle search input change 
    const handleSearchChange = (event) => {
        setSearchQuery(event.target.value);
        setCurrentPage(1); // Resets to the first page when search query changes
    }

    //Function to handle page change
    const handlePageChange = (newPage) => {
        setCurrentPage(newPage);
    };

    // Safety: ensure users is always an array
    const safeUsers = Array.isArray(users) ? users : [];
    
    // Filter Users based on search query 
    const filterdUsers = safeUsers.filter((user) =>
        user && user.email && user.email.toLowerCase().includes(searchQuery.toLocaleLowerCase())
    );

    // Function to reset takenExam value to 0 for a user
    const resetExam = async (userId) => {
        try {
            await axiosInstance.put(`/api/the-users/${userId}`, { takenExam: 0 });
            //Update the users state after resetting takenExam
            setUsers((prevUsers) =>
                prevUsers.map((user) => user.id === userId ? {
                    ...user,
                    takenExam: 0
                }
                    : user)
            );
            toast.success("Exam resetted for candidate — they can now retake the exam");

        } catch (error) {
            // FIX: previously this failed SILENTLY (console only), so a broken
            // request looked like "the Reset Exam button does nothing".
            console.error("Error resetting takenExam", error);
            toast.error(error.response?.data?.error || error.response?.data?.Error || "Failed to reset exam — check server connection");
        }
    }

    // function to enable user update 
    const enableUserUpdate = async (userId) => {
        try {
            await axiosInstance.put(`/api/the-users/${userId}`, { enableUpdate: true });

            // Updates the users state by mapping over the previous users (prevUsers) and 
            // replacing the user with the matching id with an updated object that sets enableUpdate to true.

            setUsers((prevUsers) =>
                prevUsers.map((user) => user.id === userId ? { ...user, enableUpdate: true } : user)
            );

            toast.success("User is enabled for update.");
        } catch (error) {
            console.error("Error enabling user for update", error);
            toast.error("Could not enable user for update");
        }
    }


    // Function to reset all 
    const resetAllExam = async () => {
        try {

            await axiosInstance.put(`/api/resetAllExam`, { takenExam: 0 });
            // update users state after resetting all exams
            setUsers((prevUsers) => prevUsers.map((user) => ({
                ...user,
                takenExam: 0,
                totalExamsTaken: 0,
            })));

            toast.success("All users' takenExam flags reset");
        } catch (error) {
            // FIX: surface failures instead of failing silently
            console.error("Error resseting all exams", error);
            toast.error(error.response?.data?.error || "Failed to reset all exams — check server connection");
        }
    }



    return (
        <>
            <div className='admin'>

                {/* Selection Section — Beautiful Sidebar */}
                <div className="selection">
                    <div className="selection__header">
                        <h2 className="selection__title">Admin Panel</h2>
                    </div>
                    <ul>
                        {/* Lecturers only see the items in LECTURER_ALLOWED (question management) */}
                        {(!isLecturer || LECTURER_ALLOWED.includes('User Management')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'User Management' && 'active'}`} onClick={() => setActiveComponent("User Management")}>
                                <span className="menuItem__icon">👥</span>
                                <span className="menuItem__text">User Management</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('answeredQuestionsReset')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'answeredQuestionsReset' && 'active'}`} onClick={() => setActiveComponent("answeredQuestionsReset")}>
                                <span className="menuItem__icon">🔄</span>
                                <span className="menuItem__text">Reset Answers</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('fileUpload')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'fileUpload' && 'active'}`} onClick={() => setActiveComponent("fileUpload")}>
                                <span className="menuItem__icon">📤</span>
                                <span className="menuItem__text">Upload Exam</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('examInProgress')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'examInProgress' && 'active'}`} onClick={() => setActiveComponent("examInProgress")}>
                                <span className="menuItem__icon">👁️</span>
                                <span className="menuItem__text">Exam In Progress</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('examResultsTable')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'examResultsTable' && 'active'}`} onClick={() => setActiveComponent("examResultsTable")}>
                                <span className="menuItem__icon">📊</span>
                                <span className="menuItem__text">Exam Results</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('imageUpload')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'imageUpload' && 'active'}`} onClick={() => setActiveComponent("imageUpload")}>
                                <span className="menuItem__icon">🖼️</span>
                                <span className="menuItem__text">Upload Images</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('delUploadedExam')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'delUploadedExam' && 'active'}`} onClick={() => setActiveComponent("delUploadedExam")}>
                                <span className="menuItem__icon">🗑️</span>
                                <span className="menuItem__text">Delete Exams</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('delUser')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'delUser' && 'active'}`} onClick={() => setActiveComponent("delUser")}>
                                <span className="menuItem__icon">❌</span>
                                <span className="menuItem__text">Delete User</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('schoolsManagement')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'schoolsManagement' && 'active'}`} onClick={() => setActiveComponent("schoolsManagement")}>
                                <span className="menuItem__icon">🏫</span>
                                <span className="menuItem__text">Manage Schools</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('facultiesManagement')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'facultiesManagement' && 'active'}`} onClick={() => setActiveComponent("facultiesManagement")}>
                                <span className="menuItem__icon">🎓</span>
                                <span className="menuItem__text">Manage Faculties</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('departmentsManagement')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'departmentsManagement' && 'active'}`} onClick={() => setActiveComponent("departmentsManagement")}>
                                <span className="menuItem__icon">🏛️</span>
                                <span className="menuItem__text">Manage Departments</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('essayGradingReview')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'essayGradingReview' && 'active'}`} onClick={() => setActiveComponent("essayGradingReview")}>
                                <span className="menuItem__icon">📝</span>
                                <span className="menuItem__text">Essay Grading</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('resetExamProgress')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'resetExamProgress' && 'active'}`} onClick={() => setActiveComponent("resetExamProgress")}>
                                <span className="menuItem__icon">⏱️</span>
                                <span className="menuItem__text">Reset Progress</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('feedback')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'feedback' && 'active'}`} onClick={() => setActiveComponent("feedback")}>
                                <span className="menuItem__icon">💬</span>
                                <span className="menuItem__text">Feedback & Suggestions</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('userRolesManagement')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'userRolesManagement' && 'active'}`} onClick={() => setActiveComponent("userRolesManagement")}>
                                <span className="menuItem__icon">👔</span>
                                <span className="menuItem__text">User Roles</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('manualQuestionEntry')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'manualQuestionEntry' && 'active'}`} onClick={() => setActiveComponent("manualQuestionEntry")}>
                                <span className="menuItem__icon">✏️</span>
                                <span className="menuItem__text">Manual Questions</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('questionExport')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'questionExport' && 'active'}`} onClick={() => setActiveComponent("questionExport")}>
                                <span className="menuItem__icon">📥</span>
                                <span className="menuItem__text">Export Questions</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('auditLogViewer')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'auditLogViewer' && 'active'}`} onClick={() => setActiveComponent("auditLogViewer")}>
                                <span className="menuItem__icon">📋</span>
                                <span className="menuItem__text">Audit Log</span>
                            </a>
                        </li>
                        )}

                        {(!isLecturer || LECTURER_ALLOWED.includes('examStatusManagement')) && (
                        <li>
                            <a className={`menuItem ${activeComponent === 'examStatusManagement' && 'active'}`} onClick={() => setActiveComponent("examStatusManagement")}>
                                <span className="menuItem__icon">📚</span>
                                <span className="menuItem__text">Exam Status</span>
                            </a>
                        </li>
                        )}

                    </ul>

                </div>

                <div className="mainContent">

                    {/* User management Section  */}
                    {activeComponent === 'User Management' && (
                        <div>
                            <div className="userManagement">
                                <h3>User Management</h3>

                                <input className='searchQuery' type="text" placeholder='Search by email' value={searchQuery}
                                    onChange={handleSearchChange}
                                />

                                <table>
                                    <thead>
                                        <tr>
                                            <th>Email</th>
                                            <th>Name</th>
                                            <th>Registration Number</th>
                                            <th>Action</th>
                                            <th>Enable Update</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {safeUsers.map((user) => (
                                            <tr key={user.id}>
                                                <td>{user.email}</td>
                                                <td>{user.name}</td>
                                                <td>{user.registrationNumber}</td>
                                                <td>
                                                    <button className='takenExamBtn' onClick={() => resetExam(user.id)}>
                                                        Reset Exam
                                                    </button>
                                                </td>

                                                <td>
                                                    <button className="takenExamBtn" onClick={() => enableUserUpdate(user.id)} >
                                                        Enable User Update
                                                    </button>
                                                </td>
                                            </tr>
                                        )
                                        )
                                        }
                                    </tbody>
                                </table>
                                <button className="resetAllBtn" onClick={resetAllExam} > Reset All Exam</button>
                                
                                {/* Button Pagination  */}
                                <div className="pagination">
                                    {Array.from({ length: totalPages }, (_, index) => (
                                        <button
                                            key={index}
                                            className={`pageButton ${currentPage === index + 1 ? 'active' : ''}`}
                                            onClick={() => handlePageChange(index + 1)}
                                        >
                                            {index + 1}
                                        </button>
                                    ))}
                                </div>

                            </div>
                        </div>
                    )}


                    {/*======== Answered Questions Reset option==========  */}
                    {activeComponent === 'answeredQuestionsReset' && (
                        <div className='answeredQuestionsReset'>
                            <h2>Answered Questions Reset Options</h2>
                            <AnsweredQuestionsManager />
                        </div>)
                    }


                    {/*=========== File Upload here========  */}

                    {activeComponent === 'fileUpload' &&
                        <div className="fileUpload">
                            <UploadCSV />
                        </div>
                    }

                    {/* ======The ExamResultsTable here =========   */}

                    {activeComponent === 'examResultsTable' &&
                        <div className='examResultsTable'>
                            <ExamResultsTable />
                        </div>
                    }

                    {/* ====The Image Upload here ===== */}

                    {activeComponent === 'imageUpload' &&
                        <div className="imageUpload">
                            <ImageUpload />
                        </div>
                    }

                    {/*==== Delete Uploaded Exam ========= */}

                    {activeComponent === 'delUploadedExam' &&
                        <div className="delUploadedExam">
                            <DeleteUploadedExam />
                        </div>
                    }

                    {/*==== Delete User ====== */}

                    {activeComponent === 'delUser' &&
                        <div className="delUser">
                            <DeleteUserComponent />
                        </div>
                    }

                    {/* =========Exam in Progress ====== */}

                    {activeComponent === 'examInProgress' &&
                        <div className='examInProgress'>
                            <ExamInProgressComponent />
                        </div>
                    }

                    {/* ======= Schools Management ======= */}

                    {activeComponent === 'schoolsManagement' && (
                        <SchoolsManagement />
                    )}

                    {/* ======= Faculties Management ======= */}

                    {activeComponent === 'facultiesManagement' && (
                        <FacultiesManagement />
                    )}

                    {/* ======= Departments Management ======= */}

                    {activeComponent === 'departmentsManagement' && (
                        <DepartmentsManagement />
                    )}

                    {activeComponent === 'essayGradingReview' && (
                        <EssayGradingReview />
                    )}

                    {/* ======= Reset Exam Progress ======= */}

                    {activeComponent === 'resetExamProgress' && (
                        <ResetExamProgress />
                    )}

                    {/* ======= Feedback & Suggestions ======= */}

                    {activeComponent === 'feedback' && (
                        <Feedback />
                    )}

                    {/* ======= User Roles Management ======= */}

                    {activeComponent === 'userRolesManagement' && (
                        <UserRolesManagement />
                    )}

                    {/* ======= Manual Question Entry ======= */}

                    {activeComponent === 'manualQuestionEntry' && (
                        <ManualQuestionEntry />
                    )}

                    {/* ======= Export Questions as CSV ======= */}

                    {activeComponent === 'questionExport' && (
                        <QuestionExport />
                    )}

                    {/* ======= Audit Log Viewer ======= */}

                    {activeComponent === 'auditLogViewer' && (
                        <AuditLogViewer />
                    )}

                    {/* ======= Exam Status Management ======= */}

                    {activeComponent === 'examStatusManagement' && (
                        <ExamStatusManagement />
                    )}

                </div>

                {/* Testing the disable button functionality */}
                {/* <SimpleButton /> */}

            </div>

        </>
    )
}

export default Admin;





