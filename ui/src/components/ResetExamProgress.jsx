import React, { useState } from 'react';
import axiosInstance from '../utils/AxiosInstance';
import toast from 'react-hot-toast';
import './resetExamProgress.css';

const ResetExamProgress = () => {
    const [resetMode, setResetMode] = useState('user'); // 'user' or 'all'
    const [userId, setUserId] = useState('');
    const [userEmail, setUserEmail] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    const handleResetUser = async (e) => {
        e.preventDefault();
        
        if (!userId && !userEmail) {
            toast.error('Please enter either User ID or Email');
            return;
        }

        if (!window.confirm('Are you sure you want to reset this user\'s exam progress? This will:\n- Clear all their answered questions\n- Reset their exam score\n- Allow them to retake the exam')) {
            return;
        }

        try {
            setIsProcessing(true);
            const payload = {};
            if (userId) payload.userId = userId.trim();
            if (userEmail) payload.userEmail = userEmail.trim();

            const { data } = await axiosInstance.post('/api/reset-user-exam-progress', payload);
            toast.success(data.message || 'User exam progress reset successfully');
            
            setUserId('');
            setUserEmail('');
        } catch (error) {
            console.error('Error resetting user exam progress:', error);
            toast.error(error.response?.data?.error || 'Failed to reset user exam progress');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleResetAll = async () => {
        if (!window.confirm('⚠️ WARNING: This will reset ALL users\' exam progress!\n\nThis will:\n- Clear all answered questions for all users\n- Reset all exam scores\n- Allow all users to retake exams\n\nAre you absolutely sure?')) {
            return;
        }

        if (!window.confirm('⚠️ FINAL WARNING: This action cannot be undone. Proceed?')) {
            return;
        }

        try {
            setIsProcessing(true);
            const { data } = await axiosInstance.post('/api/reset-all-exam-progress');
            toast.success(data.message || 'All exam progress reset successfully');
        } catch (error) {
            console.error('Error resetting all exam progress:', error);
            toast.error(error.response?.data?.error || 'Failed to reset all exam progress');
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="resetProgressContainer">
            <div className="resetProgressHeader">
                <h2>🔄 Reset Exam Progress</h2>
                <p>Manage and reset exam progress for individual users or all users in the system.</p>
            </div>

            {/* Mode Selector Tabs */}
            <div className="resetModeTabs">
                <button 
                    className={`modeTab ${resetMode === 'user' ? 'active' : ''}`}
                    onClick={() => setResetMode('user')}
                >
                    <span className="tabIcon">👤</span>
                    <span className="tabText">Single User</span>
                </button>
                <button 
                    className={`modeTab ${resetMode === 'all' ? 'active' : ''}`}
                    onClick={() => setResetMode('all')}
                >
                    <span className="tabIcon">👥</span>
                    <span className="tabText">All Users</span>
                </button>
            </div>

            {/* Single User Reset Form */}
            {resetMode === 'user' && (
                <div className="resetCard">
                    <div className="cardHeader">
                        <h3>Reset Individual User Progress</h3>
                        <span className="cardBadge">Targeted Action</span>
                    </div>
                    
                    <form onSubmit={handleResetUser} className="resetForm">
                        <div className="formRow">
                            <div className="formGroup">
                                <label htmlFor="userId">
                                    <span className="labelIcon">🔑</span>
                                    User ID (Optional)
                                </label>
                                <input
                                    id="userId"
                                    type="text"
                                    value={userId}
                                    onChange={(e) => setUserId(e.target.value)}
                                    placeholder="e.g., 6b06cf8a1fec5a4e9dc884d1"
                                    className="formInput"
                                />
                            </div>
                            
                            <div className="formGroup">
                                <label htmlFor="userEmail">
                                    <span className="labelIcon">📧</span>
                                    User Email (Optional)
                                </label>
                                <input
                                    id="userEmail"
                                    type="email"
                                    value={userEmail}
                                    onChange={(e) => setUserEmail(e.target.value)}
                                    placeholder="e.g., john@example.com"
                                    className="formInput"
                                />
                            </div>
                        </div>

                        <p className="helpText">
                            💡 Enter either User ID or Email (or both). At least one is required.
                        </p>

                        <button 
                            type="submit" 
                            disabled={isProcessing || (!userId && !userEmail)} 
                            className={`resetBtn ${(!userId && !userEmail) ? 'disabled' : ''}`}
                        >
                            {isProcessing ? (
                                <>
                                    <span className="spinner"></span>
                                    Resetting Progress...
                                </>
                            ) : (
                                <>🔄 Reset User Exam Progress</>
                            )}
                        </button>
                    </form>
                </div>
            )}

            {/* All Users Reset */}
            {resetMode === 'all' && (
                <div className="resetCard resetCard--danger">
                    <div className="cardHeader cardHeader--danger">
                        <h3>⚠️ Reset ALL User Progress</h3>
                        <span className="cardBadge cardBadge--danger">Destructive Action</span>
                    </div>
                    
                    <div className="warningBox">
                        <div className="warningIcon">🚨</div>
                        <div className="warningContent">
                            <h4>This will affect ALL users in the system</h4>
                            <ul>
                                <li>Clear all answered questions for every user</li>
                                <li>Reset all exam scores to zero</li>
                                <li>Allow all users to retake any exam</li>
                                <li>This action cannot be undone</li>
                            </ul>
                        </div>
                    </div>

                    <button 
                        onClick={handleResetAll} 
                        disabled={isProcessing} 
                        className={`resetAllBtn ${isProcessing ? 'disabled' : ''}`}
                    >
                        {isProcessing ? (
                            <>
                                <span className="spinner"></span>
                                Processing...
                            </>
                        ) : (
                            <>🗑️ Reset All Exam Progress</>
                        )}
                    </button>
                </div>
            )}

            {/* Info Card */}
            <div className="infoCard">
                <h4>ℹ️ About Resetting Progress</h4>
                <p>Resetting exam progress allows users to retake exams. Their previous scores and answers will be cleared from the system. Use this feature when:</p>
                <ul>
                    <li>A user needs to retake an exam after technical issues</li>
                    <li>An exam was administered incorrectly and needs to be redone</li>
                    <li>Administrative corrections are required</li>
                </ul>
            </div>
        </div>
    );
};

export default ResetExamProgress;
