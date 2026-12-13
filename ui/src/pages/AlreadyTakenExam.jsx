import React from 'react'
import "./alreadyTakenExam.css";
import usePreventNavigation from '../utils/usePreventNavigation.js';

const AlreadyTakenExam = () => {
    // Prevent back/forward navigation on the already-taken page
    usePreventNavigation(true);

    return (
        <div className='alreadyTakenExam'>
            You have already taken the Exam. Contact the Server Admin for more queries
        </div>
    )
}

export default AlreadyTakenExam