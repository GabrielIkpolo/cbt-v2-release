import React, { createContext, useState, useContext, useEffect } from "react";
import axiosInstance from './AxiosInstance.jsx';

export const AuthContext = createContext({
    token: null,
    user: null,
    setToken: () => { },
    setUser: (userData) => { },

    handleLogin: () => { },
    handleLogout: () => { },

    // Add more global variables 
    selectedExam: null,
    setSelectedExam: (examId) => { }

});

export const AuthProvider = ({ children }) => {

    const [token, setToken] = useState(localStorage.getItem("token"));
    const [user, setUser] = useState(
        JSON.parse(localStorage.getItem("userData")) || null);

    const [selectedExam, setSelectedExam] = useState(
        sessionStorage.getItem("selectedExam") ? JSON.parse(sessionStorage.getItem("selectedExam")) : null
    );


    const handleLogin = (newToken, userData) => {
        setToken(newToken);
        setUser(userData);
        localStorage.setItem("token", newToken);
        localStorage.setItem("userData", JSON.stringify(userData));
    }

    const handleLogout = async () => {
        // ============================================
        // STEP 1: Notify server about active exam before logging out
        // This ensures the admin dashboard updates in real-time
        // and preserves all answers saved via checkpoints
        // ============================================
        const currentUserId = user?.id;
        const currentSelectedExam = selectedExam;
        
        if (currentUserId && currentSelectedExam) {
            try {
                console.log('[AUTH] Notifying server of logout during active exam...');
                await axiosInstance.post('/api/exam-in-progress/student-logout', {
                    userId: currentUserId,
                    examId: currentSelectedExam
                });
                console.log('[AUTH] Server notified successfully');
            } catch (error) {
                // Don't block logout if server call fails
                console.warn('[AUTH] Failed to notify server of logout:', error.message);
            }
        }
        
        // STEP 2: Clear all state and storage
        setToken(null);
        setUser(null);
        setSelectedExam(null);
        
        // Clear all authentication data
        localStorage.removeItem("token");
        localStorage.removeItem("userData");
        
        // Clear session data
        sessionStorage.removeItem("selectedExam");
        sessionStorage.removeItem("timeRemaining");
        
        // ============================================
        // CRITICAL FIX: Clear ALL exam-related localStorage data
        // This prevents answered questions from persisting across users
        // ============================================
        const examStorageKeys = [
            'cbt_exam_answers',           // MCQ answers cache
            'cbt_essay_answers',          // Essay answers cache
            'cbt_exam_checkpoint',        // Checkpoint data
            'cbt_exam_state',             // Exam state (timer, progress)
            'cbt_user_responses',         // Legacy answer storage
            'cbt_essay_response',         // Legacy essay storage
        ];
        
        examStorageKeys.forEach(key => {
            localStorage.removeItem(key);
        });
        
        console.log('[AUTH] All exam data cleared from localStorage on logout');
    }

    

    useEffect(() => {
        sessionStorage.setItem("selectedExam", JSON.stringify(selectedExam));
    }, [selectedExam]);

    const value = { token, user, handleLogin, handleLogout, selectedExam, setSelectedExam, setUser }

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    )
}
