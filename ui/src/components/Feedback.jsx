import React, { useState, useEffect, useContext } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import toast from 'react-hot-toast';
import { AuthContext } from '../utils/AuthContext.jsx';
import './feedback.css';

const Feedback = () => {
    const [feedbackList, setFeedbackList] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    
    // Form state
    const [subject, setSubject] = useState('');
    const [category, setCategory] = useState('general');
    const [message, setMessage] = useState('');
    const [rating, setRating] = useState(5);
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    // Auth context
    const { user } = useContext(AuthContext);

    useEffect(() => {
        fetchFeedback();
    }, []);

    const fetchFeedback = async () => {
        try {
            setIsLoading(true);
            const { data } = await axiosInstance.get('/api/feedback');
            setFeedbackList(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Error fetching feedback:', error);
            // Don't show error on load — just empty state
        } finally {
            setIsLoading(false);
        }
    };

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
            
            // Refresh list
            fetchFeedback();
        } catch (error) {
            console.error('Error submitting feedback:', error);
            toast.error(error.response?.data?.error || 'Failed to submit feedback');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async (feedbackId) => {
        if (!window.confirm('Are you sure you want to delete this feedback?')) {
            return;
        }
        
        try {
            await axiosInstance.delete(`/api/feedback/${feedbackId}`);
            toast.success('Feedback deleted');
            fetchFeedback();
        } catch (error) {
            console.error('Error deleting feedback:', error);
            toast.error('Failed to delete feedback');
        }
    };

    const getCategoryBadge = (cat) => {
        const badges = {
            general: { label: 'General', color: '#4a90d9' },
            bug: { label: 'Bug Report', color: '#ef4444' },
            feature: { label: 'Feature Request', color: '#10b981' },
            suggestion: { label: 'Suggestion', color: '#f59e0b' },
            other: { label: 'Other', color: '#6b7280' }
        };
        return badges[cat] || badges.general;
    };

    const renderStars = (count, interactive = false) => {
        return (
            <div className="stars">
                {[1, 2, 3, 4, 5].map((star) => (
                    <button
                        key={star}
                        type={interactive ? 'button' : undefined}
                        className={`star ${star <= count ? 'filled' : ''}`}
                        onClick={() => interactive && setRating(star)}
                        disabled={!interactive}
                    >
                        ★
                    </button>
                ))}
            </div>
        );
    };

    return (
        <div className="feedbackContainer">
            {/* Header */}
            <div className="feedbackHeader">
                <h2>Feedback & Suggestions</h2>
                <p>Help us improve! Share your thoughts, report bugs, or suggest new features.</p>
            </div>

            {/* Feedback Form */}
            <div className="feedbackCard feedbackFormCard">
                <h3>Submit Your Feedback</h3>
                
                <form onSubmit={handleSubmit} className="feedbackForm">
                    <div className="formRow">
                        <div className="formGroup">
                            <label htmlFor="feedbackSubject">
                                <span className="labelIcon"> </span>
                                Subject
                            </label>
                            <input
                                id="feedbackSubject"
                                type="text"
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                placeholder="Brief summary of your feedback"
                                className="formInput"
                                required
                            />
                        </div>

                        <div className="formGroup">
                            <label htmlFor="feedbackCategory">
                                <span className="labelIcon"> </span>
                                Category
                            </label>
                            <select
                                id="feedbackCategory"
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="formInput selectInput"
                            >
                                <option value="general">General</option>
                                <option value="bug"> Bug Report</option>
                                <option value="feature"> Feature Request</option>
                                <option value="suggestion"> Suggestion</option>
                                <option value="other"> Other</option>
                            </select>
                        </div>
                    </div>

                    <div className="formGroup">
                        <label htmlFor="feedbackRating">
                            <span className="labelIcon">⭐</span>
                            Overall Rating
                        </label>
                        {renderStars(rating, true)}
                    </div>

                    <div className="formGroup">
                        <label htmlFor="feedbackMessage">
                            <span className="labelIcon"> </span>
                            Message
                        </label>
                        <textarea
                            id="feedbackMessage"
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="Tell us more about your feedback... Be as detailed as possible."
                            className="formInput textareaInput"
                            rows="5"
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
                            <>Submit Feedback</>
                        )}
                    </button>
                </form>
            </div>

            {/* Existing Feedback List */}
            <div className="feedbackCard">
                <div className="cardHeader">
                    <h3> Recent Feedback ({feedbackList.length})</h3>
                </div>

                {isLoading ? (
                    <div className="loadingState">
                        <span className="spinner"></span>
                        Loading feedback...
                    </div>
                ) : feedbackList.length === 0 ? (
                    <div className="emptyState">
                        <div className="emptyIcon"> </div>
                        <h4>No feedback yet</h4>
                        <p>Be the first to share your thoughts!</p>
                    </div>
                ) : (
                    <div className="feedbackList">
                        {feedbackList.map((fb) => {
                            const badge = getCategoryBadge(fb.category);
                            return (
                                <div key={fb.id} className="feedbackItem">
                                    <div className="feedbackItemHeader">
                                        <div className="feedbackMeta">
                                            <span 
                                                className="categoryBadge" 
                                                style={{ backgroundColor: badge.color }}
                                            >
                                                {badge.label}
                                            </span>
                                            <span className="feedbackAuthor">{fb.userName || 'Anonymous'}</span>
                                            <span className="feedbackDate">
                                                {new Date(fb.createdAt).toLocaleDateString()}
                                            </span>
                                        </div>
                                        <div className="feedbackItemActions">
                                            {renderStars(fb.rating)}
                                            {(user?.role === 'ADMIN') && (
                                                <button 
                                                    onClick={() => handleDelete(fb.id)}
                                                    className="deleteBtn"
                                                    title="Delete feedback"
                                                >
                                                    🗑️
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    
                                    <h4 className="feedbackSubject">{fb.subject}</h4>
                                    <p className="feedbackMessage">{fb.message}</p>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default Feedback;
