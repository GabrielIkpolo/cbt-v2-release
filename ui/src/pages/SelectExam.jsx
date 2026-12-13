import React, { useState, useEffect } from 'react';
import { AuthContext } from "../utils/AuthContext.jsx";
import { useContext } from 'react';
import "./selectExam.css";
import defaultPic from "../assets/img/defaultPic.png";
import axiosInstance from '../utils/AxiosInstance.jsx';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useDebouncedCallback } from 'use-debounce';

// Helper to build avatar URL with fallback
const getAvatarUrl = (user) => {
    if (!user?.passportPhoto) return defaultPic;
    // If it's already a full HTTP(S) URL, use as-is; otherwise build relative path
    return user.passportPhoto.startsWith('http')
        ? user.passportPhoto
        : `/api/passports/${user.passportPhoto}`;
};

const SelectExam = () => {
    const navigate = useNavigate();

    const { user, setSelectedExam, setUser } = useContext(AuthContext); // Access selectedexam from AuthContext.
    const [exams, setExams] = useState([]);
    const [selectedValue, setSelectedValue] = useState("");
    const [examInfo, setExamInfo] = useState({ totalQuestions: 0, durationMinutes: 0 });
    const [isBtnDisabled, setIsBtnDisabled] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);

    const handleExamSelection = (event) => {
        const value = event.target.value;
        setSelectedValue(value);

        if (!value) {
            setExamInfo({ totalQuestions: 0, durationMinutes: 0 });
            return;
        }

        // Defensive: ensure exams is an array before searching
        const examList = Array.isArray(exams) ? exams : [];
        const selectedExam = examList.find((exam) => exam && exam.id === value);

        if (selectedExam && Array.isArray(selectedExam.questions)) {
            setExamInfo({
                totalQuestions: selectedExam.questions.length,
                durationMinutes: selectedExam.durationMinutes || 0
            });
        } else {
            setExamInfo({ totalQuestions: 0, durationMinutes: 0 });
        }
    }

    useEffect(() => {
        const fetchExams = async () => {
            try {
                setIsLoading(true);
                setFetchError(null);
                const { data, status } = await axiosInstance.get("/api/exams");

                // Validate response: backend may return { Error: "..." } instead of an array
                if (status >= 400) {
                    throw new Error(data?.Error || `HTTP ${status}: Failed to fetch exams`);
                }

                if (!data || typeof data !== 'object') {
                    throw new Error('Invalid response format from server');
                }

                // Check for error object from backend (e.g., { Error: "No Exam was found" })
                if (data.Error) {
                    setExams([]);
                    setFetchError(data.Error || 'No exams available');
                    toast.error(data.Error || 'No exams available');
                    return;
                }

                // Ensure data is an array before setting state
                const examArray = Array.isArray(data) ? data : [];
                setExams(examArray);

                if (examArray.length === 0) {
                    setFetchError('No exams available at this time');
                }
            } catch (error) {
                const errorMessage = error?.response?.data?.Error || error?.message || 'Failed to fetch exams';
                console.error("Error fetching exams", error);
                setExams([]);
                setFetchError(errorMessage);
                toast.error(errorMessage);
            } finally {
                setIsLoading(false);
            }
        };

        fetchExams();
    }, []);

    // const startExam = async () => {
    //     if (selectedValue) {
    //         setSelectedExam(selectedValue); // updates selectedExam state
    //         // console.log("This is the selected Exam==>",selectedValue);

    //         //    Check if the loggedin user have tried to write the exam before 
    //         try {
    //             const { data } = await axiosInstance.get(`/api/the-users/${user.id}`);

    //             if (!data) {
    //                 console.log("presentUserExamStatus detail not found");
    //             }

    //             if (data?.takenExam === 1) {
    //                 navigate("/contact-server-admin");
    //                 return;
    //             }

    //         } catch (error) {
    //             console.error(error);
    //         }

    //         // Update the user for takenExam to be 1 so we can track them
    //         try {
    //             await axiosInstance.put(`/api/the-users/${user.id}`, { takenExam: 1 });
    //         } catch (error) {
    //             console.error(error);
    //         }

    //         // send a request to create examInprogressRecord
    //         try {
    //             const response = await axiosInstance.post("/api/exam-in-progress", {
    //                 userId: user.id,
    //                 examId: selectedValue,
    //                 currentQuestionIndex: 1, // if the initial question index is 0
    //             });
    //             console.log(response.data);
    //         } catch (error) {
    //             console.log("Error creating Exam in progress", error)
    //         }

    //         navigate("/exam");
    //     } else {
    //         toast.error("You have to select an exam");
    //     }
    // }


    // const startExam = async (e) => {
    //     e.preventDefault();
    //     e.target.disabled = true;

    //     if (selectedValue) {
    //         setSelectedExam(selectedValue); // updates selectedExam state
    //         // console.log("This is the selected Exam==>",selectedValue);

    //         //    Check if the loggedin user have tried to write the exam before 
    //         try {
    //             const { data } = await axiosInstance.get(`/api/the-users/${user.id}`);

    //             if (!data) {
    //                 console.log("presentUserExamStatus detail not found");
    //             }

    //             if (data?.takenExam === 1) {
    //                 navigate("/contact-server-admin");
    //                 return;
    //             }

    //         } catch (error) {
    //             console.error(error);
    //             e.target.disabled = false;
    //         }

    //         // Update the user for takenExam to be 1 so we can track them
    //         try {
    //             await axiosInstance.put(`/api/the-users/${user.id}`, { takenExam: 1 });
    //         } catch (error) {
    //             console.error(error);
    //             e.target.disabled = false;
    //         }

    //         // send a request to create examInprogressRecord
    //         try {
    //             const response = await axiosInstance.post("/api/exam-in-progress", {
    //                 userId: user.id,
    //                 examId: selectedValue,
    //                 currentQuestionIndex: 1, // if the initial question index is 0
    //             });
    //             console.log(response.data);
    //         } catch (error) {
    //             console.log("Error creating Exam in progress", error)
    //             e.target.disabled = false;
    //         }

    //         navigate("/exam");
    //     } else {
    //         toast.error("You have to select an exam");
    //         e.target.disabled = false;
    //     }
    // }

    const startExam = async (e) => {
        e?.preventDefault?.();
        if (isBtnDisabled) return;
        setIsBtnDisabled(true);
        e?.target?.disabled && (e.target.disabled = true);

        // Guard: validate user exists
        if (!user || !user.id) {
            toast.error("User information not available. Please log in again.");
            navigate('/login');
            setIsBtnDisabled(false);
            return;
        }

        // Guard: validate exam selected
        if (!selectedValue) {
            toast.error("You have to select an exam");
            setIsBtnDisabled(false);
            e?.target?.disabled && (e.target.disabled = false);
            return;
        }

        setSelectedExam(selectedValue);

        // ============================================
        // CHECK: Has this user already taken THIS exam?
        // ============================================
        try {
            const { data } = await axiosInstance.get(`/api/the-users/${user.id}`);

            // BUG FIX #1: use >= 1 so the flag blocks even if it ever drifts above 1
            // (legacy code incremented it on every submission, producing 2, 3, ...)
            if (Number(data?.takenExam) >= 1) {
                toast.error("You have already taken an exam. Contact admin to retake.");
                navigate("/contact-server-admin");
                setIsBtnDisabled(false);
                e?.target?.disabled && (e.target.disabled = false);
                return;
            }

        } catch (error) {
            console.error("Error checking user exam status:", error);
            toast.error("Failed to verify exam eligibility. Please try again.");
            setIsBtnDisabled(false);
            e?.target?.disabled && (e.target.disabled = false);
            return;
        }

        // ============================================
        // STEP 1: Create ExamInProgress record FIRST
        // This locks the exam for this user
        // ============================================
        let examInProgressId = null;
        try {
            const response = await axiosInstance.post("/api/exam-in-progress", {
                userId: user.id,
                examId: selectedValue,
                currentQuestionIndex: 0,
            });
            examInProgressId = response.data?.id || response.data?._id;
            console.log('[SELECT] Exam in progress created:', examInProgressId);
        } catch (error) {
            console.error("Error creating Exam in progress:", error);
            toast.error("Failed to start exam. You may have already started this exam.");
            setIsBtnDisabled(false);
            e?.target?.disabled && (e.target.disabled = false);
            return;
        }

        // ============================================
        // STEP 2: Set takenExam flag to prevent retakes
        // ============================================
        try {
            await axiosInstance.put(`/api/the-users/${user.id}`, { takenExam: 1 });
            console.log('[SELECT] User marked as takenExam = 1');
        } catch (error) {
            console.error("Error updating user exam status:", error);
            // Don't block navigation - the examInProgress record exists
        }

        // ============================================
        // STEP 3: Navigate to exam page
        // ============================================
        navigate("/exam");
    }


    // const debouncedStartExam = useDebouncedCallback(startExam, 1000);
    const debouncedStartExam = useDebouncedCallback((e) => startExam(e), 500);

    // console.log(user.name, "The selected exam");

    // Guard: show loading state while fetching exams
    if (isLoading) {
        return (
            <div className='selectExam'>
                <div className="loading-container">
                    <div className="spinner"></div>
                    <p>Loading exams...</p>
                </div>
            </div>
        );
    }

    // Guard: show error state if fetch failed
    if (fetchError) {
        return (
            <div className='selectExam'>
                <div className="error-container">
                    <p className="error-message">{fetchError}</p>
                    <button className='startBtn' onClick={() => window.location.reload()}>
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    // Guard: protect against missing user data
    if (!user || !user.name) {
        return (
            <div className='selectExam'>
                <div className="error-container">
                    <p className="error-message">User information not available. Please log in again.</p>
                    <button className='startBtn' onClick={() => navigate('/login')}>
                        Go to Login
                    </button>
                </div>
            </div>
        );
    }

    return (<>
        <div className='selectExam'>
            <div className='userDetails'>
                Welcome, {user.name}
                <img 
                    className='userPassport' 
                    src={getAvatarUrl(user)} 
                    alt="User passport"
                    loading="lazy"
                    onError={(e) => { e.target.src = defaultPic; }}
                />
            </div>

            <div className='examDescription'>
                <div className='examTitle'>
                    {selectedValue
                        ? (() => {
                            const examList = Array.isArray(exams) ? exams : [];
                            const found = examList.find((exam) => exam && exam.id === selectedValue);
                            return found?.subject || "Exam Title";
                        })()
                        : "Exam Title"
                    }
                </div>
                <div className='examInstruction'>
                    Answer all questions. Click on the check box the most that appropriately
                    answers the questions. And click on the next button to navigate to the next
                    question. On completion of the exam, click on the "End Exam" button.

                    <p>Note. Once you click on "start Exam" button, you are not allowed to  refresh the page or use the browser's
                        back and forward button. If you do, your scores will be submitted immediately, and you cannot
                        take the exam again untill you contact the Server Admin.
                    </p>
                </div>
            </div>

            <div className='examOptions'>
                <select className='customSelectOptions' defaultValue={selectedValue}
                    onChange={handleExamSelection}
                    placeholder="Select Exam"
                >
                    <option value="">Select Exam</option>
                    {Array.isArray(exams) && exams.length > 0 ? (
                        exams.map((exam) => {
                            // Defensive: skip invalid exam entries
                            if (!exam || !exam.id) {
                                console.warn('Skipping invalid exam entry:', exam);
                                return null;
                            }
                            return (
                                <option key={exam.id} value={exam.id}>
                                    {exam.subject || `Exam #${exam.id}`}
                                </option>
                            );
                        })
                    ) : (
                        <option disabled>No exams available</option>
                    )}
                </select>

                {/* Exam detail notification  */}
                <div className="timeAndNumber">
                    <div>
                        To Take Questions: <span>{examInfo.totalQuestions}</span>
                    </div>
                    <div>
                        Duration in Minutes: <span>{examInfo.durationMinutes}</span>
                    </div>
                </div>

            </div>
        </div>

        <div className='startExam'>
            {/* <button className='startBtn' onClick={(e) => startExam(e)} >Start Exam</button> */}
            {/* <button className='startBtn' onClick={debouncedStartExam} >Start Exam</button> */}
            <button className='startBtn' onClick={debouncedStartExam} disabled={isBtnDisabled} >
                {isBtnDisabled ? "Processing" : "Start Exam"}
            </button>
        </div>

    </>
    );
};

export default SelectExam;
