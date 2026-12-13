import { useState, useEffect } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import './manualQuestionEntry.css';
import toast from 'react-hot-toast';

const ManualQuestionEntry = () => {
    const [exams, setExams] = useState([]);
    const [selectedExamId, setSelectedExamId] = useState('');
    const [questions, setQuestions] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    
    // Form state for new question
    const [questionType, setQuestionType] = useState('MCQ');
    const [questionText, setQuestionText] = useState('');
    const [options, setOptions] = useState(['', '', '']);
    const [correctAnswer, setCorrectAnswer] = useState('A');
    const [referenceAnswer, setReferenceAnswer] = useState('');
    const [questionImage, setQuestionImage] = useState('');

    // Form state for new exam
    const [showCreateExamForm, setShowCreateExamForm] = useState(false);
    const [newExamSubject, setNewExamSubject] = useState('');
    const [newExamDuration, setNewExamDuration] = useState(30);
    const [isCreatingExam, setIsCreatingExam] = useState(false);

    // Fetch exams on mount
    useEffect(() => {
        fetchExams();
    }, []);

    // Fetch questions when exam is selected
    useEffect(() => {
        if (selectedExamId) {
            fetchQuestions(selectedExamId);
        } else {
            setQuestions([]);
        }
    }, [selectedExamId]);

    const fetchExams = async () => {
        try {
            const { data } = await axiosInstance.get('/api/exams');
            if (Array.isArray(data)) {
                setExams(data);
            }
        } catch (error) {
            console.error('Error fetching exams:', error);
            toast.error('Failed to load exams');
        }
    };

    const fetchQuestions = async (examId) => {
        setIsLoading(true);
        try {
            const { data } = await axiosInstance.get(`/api/admin/questions/questions/${examId}`);
            setQuestions(data || []);
        } catch (error) {
            console.error('Error fetching questions:', error);
            toast.error('Failed to load questions');
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreateExam = async (e) => {
        e.preventDefault();

        if (!newExamSubject.trim()) {
            toast.error('Exam subject is required');
            return;
        }

        setIsCreatingExam(true);
        try {
            const { data } = await axiosInstance.post('/api/exams/create-without-questions', {
                subject: newExamSubject.trim(),
                durationMinutes: parseInt(newExamDuration),
                essayModuleEnabled: false,
                essayMaxScore: 0
            });

            toast.success(data.message || 'Exam created successfully');
            
            // Reset form
            setNewExamSubject('');
            setNewExamDuration(30);
            setShowCreateExamForm(false);
            
            // Refresh exams list and select the new exam
            await fetchExams();
            setSelectedExamId(data.exam.id);
        } catch (error) {
            console.error('Error creating exam:', error);
            toast.error(error.response?.data?.error || 'Failed to create exam');
        } finally {
            setIsCreatingExam(false);
        }
    };

    const handleAddOption = () => {
        if (options.length < 5) {
            setOptions([...options, '']);
        } else {
            toast.warning('Maximum 5 options allowed');
        }
    };

    const handleRemoveOption = (index) => {
        if (options.length > 2) {
            const newOptions = options.filter((_, i) => i !== index);
            setOptions(newOptions);
            // Update correct answer if it was the removed option
            const letters = ['A', 'B', 'C', 'D', 'E'];
            if (correctAnswer === letters[index]) {
                setCorrectAnswer('A');
            }
        } else {
            toast.warning('Minimum 2 options required');
        }
    };

    const handleOptionChange = (index, value) => {
        const newOptions = [...options];
        newOptions[index] = value;
        setOptions(newOptions);
    };

    const resetForm = () => {
        setQuestionText('');
        setOptions(['', '', '']);
        setCorrectAnswer('A');
        setReferenceAnswer('');
        setQuestionImage('');
        setQuestionType('MCQ');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Validation
        if (!selectedExamId) {
            toast.error('Please select an exam first');
            return;
        }

        if (!questionText.trim()) {
            toast.error('Question text is required');
            return;
        }

        if (questionType === 'MCQ') {
            const emptyOptions = options.filter(opt => !opt.trim()).length;
            if (emptyOptions > 0) {
                toast.error('All options must be filled');
                return;
            }
        } else {
            if (!referenceAnswer.trim()) {
                toast.error('Reference answer is required for essay questions');
                return;
            }
        }

        try {
            const questionData = {
                examId: selectedExamId,
                text: questionText.trim(),
                questionType
            };

            // Add image if provided (optional)
            if (questionImage && questionImage.trim()) {
                questionData.image = questionImage.trim();
            }

            if (questionType === 'MCQ') {
                questionData.options = options.map(opt => opt.trim());
                questionData.correctAnswer = correctAnswer;
            } else {
                questionData.referenceAnswer = referenceAnswer.trim();
            }

            const { data } = await axiosInstance.post('/api/admin/questions/questions', questionData);
            
            toast.success(data.message || 'Question added successfully');
            resetForm();
            fetchQuestions(selectedExamId); // Refresh questions list
        } catch (error) {
            console.error('Error adding question:', error);
            toast.error(error.response?.data?.error || 'Failed to add question');
        }
    };

    const handleDeleteQuestion = async (questionId) => {
        if (!window.confirm('Are you sure you want to delete this question?')) {
            return;
        }

        try {
            await axiosInstance.delete(`/api/admin/questions/questions/${questionId}`);
            toast.success('Question deleted successfully');
            fetchQuestions(selectedExamId); // Refresh questions list
        } catch (error) {
            console.error('Error deleting question:', error);
            toast.error('Failed to delete question');
        }
    };

    const getOptionLetters = () => ['A', 'B', 'C', 'D', 'E'].slice(0, options.length);

    return (
        <div className="questionEntryContainer">
            <h2>📝 Manual Question Entry</h2>
            <p className="subtitle">Create a new exam or add questions to an existing one</p>

            {/* Create New Exam Section */}
            {!showCreateExamForm ? (
                <button 
                    onClick={() => setShowCreateExamForm(true)}
                    className="createExamBtn"
                >
                    ➕ Create New Exam
                </button>
            ) : (
                <div className="createExamForm">
                    <h3>Create New Exam</h3>
                    <form onSubmit={handleCreateExam}>
                        <div className="formGroup">
                            <label htmlFor="newExamSubject">Exam Subject *</label>
                            <input
                                id="newExamSubject"
                                type="text"
                                value={newExamSubject}
                                onChange={(e) => setNewExamSubject(e.target.value)}
                                placeholder="e.g., Mathematics 101"
                                className="formInput"
                                required
                            />
                        </div>

                        <div className="formGroup">
                            <label htmlFor="newExamDuration">Duration (minutes) *</label>
                            <input
                                id="newExamDuration"
                                type="number"
                                value={newExamDuration}
                                onChange={(e) => setNewExamDuration(e.target.value)}
                                min="1"
                                className="formInput"
                                required
                            />
                        </div>

                        <div className="formActions">
                            <button 
                                type="button" 
                                onClick={() => setShowCreateExamForm(false)} 
                                className="cancelBtn"
                            >
                                Cancel
                            </button>
                            <button 
                                type="submit" 
                                className="submitBtn createExamSubmitBtn"
                                disabled={isCreatingExam}
                            >
                                {isCreatingExam ? 'Creating...' : '✅ Create Exam'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Exam Selection */}
            <div className="examSelectWrapper">
                <select
                    value={selectedExamId}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    className="examSelect"
                >
                    <option value="">-- Select an Exam --</option>
                    {exams.map(exam => (
                        <option key={exam.id} value={exam.id}>{exam.subject}</option>
                    ))}
                </select>
            </div>

            {/* Question Form */}
            <form onSubmit={handleSubmit} className="questionForm">
                <div className="formHeader">
                    <h3>Add New Question</h3>
                    <div className="questionTypeToggle">
                        <button
                            type="button"
                            className={`typeButton ${questionType === 'MCQ' ? 'active' : ''}`}
                            onClick={() => setQuestionType('MCQ')}
                        >
                            MCQ
                        </button>
                        <button
                            type="button"
                            className={`typeButton ${questionType === 'ESSAY' ? 'active' : ''}`}
                            onClick={() => setQuestionType('ESSAY')}
                        >
                            Essay (Optional)
                        </button>
                    </div>
                </div>

                {/* Question Text */}
                <div className="formGroup">
                    <label htmlFor="questionText">Question Text *</label>
                    <textarea
                        id="questionText"
                        value={questionText}
                        onChange={(e) => setQuestionText(e.target.value)}
                        placeholder="Enter your question here..."
                        rows={3}
                        className="formInput textarea"
                        required
                    />
                </div>

                {/* Question Image (Optional) */}
                <div className="formGroup">
                    <label htmlFor="questionImage">Question Image Filename</label>
                    <input
                        id="questionImage"
                        type="text"
                        value={questionImage}
                        onChange={(e) => setQuestionImage(e.target.value)}
                        placeholder="Enter image filename (e.g., diagram1.png) - Optional"
                        className="formInput"
                    />
                    <small className="fieldHint">Upload the image separately using the Upload Images section. Enter only the filename.</small>
                </div>

                {/* MCQ Options */}
                {questionType === 'MCQ' && (
                    <div className="optionsSection">
                        <label>Options *</label>
                        <div className="optionsList">
                            {getOptionLetters().map((letter, index) => (
                                <div key={index} className="optionRow">
                                    <span className="optionLetter">{letter}</span>
                                    <input
                                        type="text"
                                        value={options[index]}
                                        onChange={(e) => handleOptionChange(index, e.target.value)}
                                        placeholder={`Option ${letter}`}
                                        className="formInput optionInput"
                                        required
                                    />
                                    {options.length > 2 && (
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveOption(index)}
                                            className="removeOptionBtn"
                                        >
                                            ✕
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                        
                        {options.length < 5 && (
                            <button
                                type="button"
                                onClick={handleAddOption}
                                className="addOptionBtn"
                            >
                                + Add Option
                            </button>
                        )}

                        {/* Correct Answer Selection */}
                        <div className="correctAnswerSection">
                            <label>Correct Answer *</label>
                            <select
                                value={correctAnswer}
                                onChange={(e) => setCorrectAnswer(e.target.value)}
                                className="formInput select"
                            >
                                {getOptionLetters().map(letter => (
                                    <option key={letter} value={letter}>{letter}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                )}

                {/* Essay Reference Answer */}
                {questionType === 'ESSAY' && (
                    <div className="formGroup">
                        <label htmlFor="referenceAnswer">Reference Answer / Grading Guide *</label>
                        <textarea
                            id="referenceAnswer"
                            value={referenceAnswer}
                            onChange={(e) => setReferenceAnswer(e.target.value)}
                            placeholder="Enter the model answer or grading criteria..."
                            rows={4}
                            className="formInput textarea"
                            required
                        />
                    </div>
                )}

                {/* Form Actions */}
                <div className="formActions">
                    <button type="button" onClick={resetForm} className="cancelBtn">
                        Clear Form
                    </button>
                    <button type="submit" className="submitBtn">
                        ➕ Add Question
                    </button>
                </div>
            </form>

            {/* Questions List */}
            {selectedExamId && (
                <div className="questionsListSection">
                    <h3>
                        Existing Questions 
                        <span className="questionCount">{questions.length}</span>
                    </h3>

                    {isLoading ? (
                        <div className="loadingState">Loading questions...</div>
                    ) : questions.length === 0 ? (
                        <div className="noQuestions">No questions added yet. Use the form above to add your first question.</div>
                    ) : (
                        <div className="questionsList">
                            {questions.map((question, index) => (
                                <div key={question.id} className={`questionCard ${index % 2 === 0 ? 'even' : 'odd'}`}>
                                    <div className="questionHeader">
                                        <span className="questionNumber">Q{index + 1}</span>
                                        <span className={`questionTypeBadge ${question.questionType.toLowerCase()}`}>
                                            {question.questionType}
                                        </span>
                                        <button
                                            onClick={() => handleDeleteQuestion(question.id)}
                                            className="deleteQuestionBtn"
                                        >
                                            🗑️ Delete
                                        </button>
                                    </div>
                                    <div className="questionContent">
                                        {question.image && (
                                            <div className="questionImageContainer">
                                                <img 
                                                    src={`/api/images/${question.image}`} 
                                                    alt="Question" 
                                                    className="questionImage"
                                                    onError={(e) => {
                                                        e.target.style.display = 'none';
                                                        e.target.nextSibling.style.display = 'block';
                                                    }}
                                                />
                                                <div className="imageNotFound">⚠️ Image not found: {question.image}</div>
                                            </div>
                                        )}
                                        <p className="questionText">{question.text}</p>
                                    </div>
                                    
                                    {question.questionType === 'MCQ' && question.options && (
                                        <div className="mcqOptions">
                                            {Object.entries(question.options).map(([letter, text]) => (
                                                <div key={letter} className={`optionItem ${question.correctAnswer === letter ? 'correct' : ''}`}>
                                                    <span className="optionLetter">{letter}</span>
                                                    <span>{text}</span>
                                                    {question.correctAnswer === letter && <span className="correctIcon">✓</span>}
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {question.questionType === 'ESSAY' && question.referenceAnswer && (
                                        <div className="essayReference">
                                            <strong>Reference Answer:</strong>
                                            <p>{question.referenceAnswer}</p>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default ManualQuestionEntry;
