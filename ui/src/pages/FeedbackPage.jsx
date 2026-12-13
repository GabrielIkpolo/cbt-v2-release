import React, { useState, useContext } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import toast from 'react-hot-toast';
import './feedbackPage.css';
import { AuthContext } from '../utils/AuthContext.jsx';

const FeedbackPage = () => {
    const [subject, setSubject] = useState('');
    const [category, setCategory] = useState('general');
    const [message, setMessage] = useState('');
    const [rating, setRating] = useState(5);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitSuccess, setSubmitSuccess] = useState(false);
    
    const { user } = useContext(AuthContext);

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        if (!subject.trim() || !message.trim()) {
            toast.error('Please fill in subject and message');
            return;
        }

        try {
            setIsSubmitting(true);
            await axiosInstance.post('/api/feedback', {
                userId: user?.id,
                userName: user?.name,
                userEmail: user?.email,
                subject: subject.trim(),
                category,
                message: message.trim(),
                rating
            });
            
            toast.success('Feedback submitted successfully! Thank you for your input.');
            
            // Reset form
            setSubject('');
            setCategory('general');
            setMessage('');
            setRating(5);
            setSubmitSuccess(true);
            
            setTimeout(() => setSubmitSuccess(false), 5000);
        } catch (error) {
            console.error('Error submitting feedback:', error);
            toast.error(error.response?.data?.error || 'Failed to submit feedback');
        } finally {
            setIsSubmitting(false);
        }
    };

    const renderStars = () => {
        return (
            <div className="stars">
                {[1, 2, 3, 4, 5].map((star) => (
                    <button
                        key={star}
                        type="button"
                        className={`star ${star <= rating ? 'filled' : ''}`}
                        onClick={() => setRating(star)}
                    >
                        ★
                    </button>
                ))}
            </div>
        );
    };

    return (
        <div className="feedbackPageContainer">
            {/* Success Message */}
            {submitSuccess && (
                <div className="successBanner">
                    ✅ Thank you! Your feedback has been submitted successfully.
                </div>
            )}

            {/* Header */}
            <div className="feedbackPageHeader">
                <h2> Send Us Feedback</h2>
                <p>Your input helps us improve the exam experience for everyone.</p>
            </div>

            {/* Feedback Form Card */}
            <div className="feedbackFormCard">
                <form onSubmit={handleSubmit} className="feedbackForm">
                    <div className="formRow">
                        <div className="formGroup">
                            <label htmlFor="fbSubject">
                                <span className="labelIcon"> </span>
                                Subject *
                            </label>
                            <input
                                id="fbSubject"
                                type="text"
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                placeholder="Brief summary of your feedback"
                                className="formInput"
                                required
                            />
                        </div>

                        <div className="formGroup">
                            <label htmlFor="fbCategory">
                                <span className="labelIcon"> </span>
                                Category
                            </label>
                            <select
                                id="fbCategory"
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="formInput selectInput"
                            >
                                <option value="general">General</option>
                                <option value="bug">  Bug Report</option>
                                <option value="feature">  Feature Request</option>
                                <option value="suggestion">  Suggestion</option>
                                <option value="other"> Other</option>
                            </select>
                        </div>
                    </div>

                    <div className="formGroup">
                        <label>
                            <span className="labelIcon">⭐</span>
                            Overall Rating
                        </label>
                        {renderStars()}
                    </div>

                    <div className="formGroup">
                        <label htmlFor="fbMessage">
                            <span className="labelIcon"> </span>
                            Message *
                        </label>
                        <textarea
                            id="fbMessage"
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="Tell us more about your feedback... Be as detailed as possible."
                            className="formInput textareaInput"
                            rows="6"
                            required
                        />
                    </div>

                    <button 
                        type="submit" 
                        disabled={isSubmitting} 
                        className={`submitBtn ${isSubmitting ? 'disabled' : ''}`}
                    >
                        {isSubmitting ? (
                            <>
                                <span className="spinner"></span>
                                Submitting...
                            </>
                        ) : (
                            <> Submit Feedback</>
                        )}
                    </button>
                </form>
            </div>

            {/* Info Card */}
            <div className="infoCard">
                <h4>ℹ️ What We Accept</h4>
                <ul>
                    <li> <strong>Bug Reports</strong> — Technical issues, errors, or unexpected behavior</li>
                    <li> <strong>Feature Requests</strong> — New features or improvements you'd like to see</li>
                    <li> <strong>Suggestions</strong> — Ideas for enhancing the exam experience</li>
                    <li> <strong>General Feedback</strong> — Any other thoughts or comments</li>
                </ul>
            </div>
        </div>
    );
};

export default FeedbackPage;
