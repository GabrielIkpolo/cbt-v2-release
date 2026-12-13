import React, { useEffect, useContext } from 'react';
import toast from 'react-hot-toast';
import './screenSecurity.css';
import { AuthContext } from '../utils/AuthContext';
import { useNavigate } from 'react-router-dom';

const ScreenSecurityWrapper = ({ children }) => {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();

    useEffect(() => {
        // --- Deterrent 1: Detect when the user leaves the tab ---
        const handleVisibilityChange = () => {
            if (document.hidden) {
                toast.error("Leaving the exam tab is not allowed and has been logged.", { duration: 6000 });
                // In a real scenario, you might want to automatically submit the exam here.
                // For example: endExam();
            }
        };

        // --- Deterrent 2: Prevent right-clicking ---
        const handleContextMenu = (e) => {
            e.preventDefault();
            toast.error("Right-click is disabled during the exam.");
        };

        // --- Deterrent 3: Block common screenshot key combinations ---
        const handleKeyDown = (e) => {
            // Block Print Screen, Ctrl+Shift+I (Dev Tools), F12 (Dev Tools)
            if (e.key === 'PrintScreen' || (e.ctrlKey && e.shiftKey && e.key === 'I') || e.key === 'F12') {
                e.preventDefault();
                toast.error("This action is not allowed during the exam.");
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        document.addEventListener('contextmenu', handleContextMenu);
        document.addEventListener('keydown', handleKeyDown);

        // Cleanup function to remove listeners when the component unmounts
        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            document.removeEventListener('contextmenu', handleContextMenu);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [navigate, user]);

    return (
        // This 'secure-content' class is our CSS deterrent
        <div className="secure-content">
            {children}
        </div>
    );
};

export default ScreenSecurityWrapper;