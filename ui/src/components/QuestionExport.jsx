import { useEffect, useState } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import toast from 'react-hot-toast';
import './questionExport.css';

/**
 * QuestionExport — Admin/Lecturer tool
 * Exports all questions of a selected exam as a CSV file in the same
 * format the importer expects (see exam-question-format.txt), so the
 * exported file can be re-uploaded without manual editing.
 */
const QuestionExport = () => {
    const [exams, setExams] = useState([]);
    const [selectedExamId, setSelectedExamId] = useState('');
    const [isLoadingExams, setIsLoadingExams] = useState(true);
    const [isExporting, setIsExporting] = useState(false);

    // Fetch the exam list for the dropdown
    useEffect(() => {
        const fetchExams = async () => {
            try {
                const { data } = await axiosInstance.get('/api/exams/');
                // Backend returns { Error: "..." } when no exams exist
                if (Array.isArray(data)) {
                    setExams(data);
                } else {
                    setExams([]);
                }
            } catch (error) {
                console.error('Error fetching exams for export:', error);
                toast.error('Failed to load exam list');
                setExams([]);
            } finally {
                setIsLoadingExams(false);
            }
        };
        fetchExams();
    }, []);

    const handleExport = async () => {
        if (!selectedExamId) {
            toast.error('Please select an exam first');
            return;
        }

        const selectedExam = exams.find(e => e.id === selectedExamId);
        if (selectedExam && (!selectedExam.questions || selectedExam.questions.length === 0)) {
            toast.error('This exam has no questions to export');
            return;
        }

        setIsExporting(true);
        try {
            const response = await axiosInstance.get(
                `/api/admin/questions/export/${selectedExamId}`,
                { responseType: 'blob' }
            );

            // Derive filename from Content-Disposition header, with a fallback
            let filename = `${selectedExam?.subject || 'exam'}-questions.csv`;
            const disposition = response.headers['content-disposition'];
            if (disposition) {
                const match = disposition.match(/filename="?([^"]+)"?/);
                if (match && match[1]) filename = match[1];
            }

            // Trigger browser download
            const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', filename);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            toast.success(`Exported ${selectedExam?.questions?.length ?? ''} questions`.trim());
        } catch (error) {
            console.error('Error exporting questions:', error);
            const msg = error.response?.data?.error || 'Failed to export questions';
            toast.error(typeof msg === 'string' ? msg : 'Failed to export questions');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <div className="questionExport">
            <h2>📥 Export Questions as CSV</h2>
            <p className="questionExport__hint">
                Select an exam to download all of its questions as a CSV file.
                The exported file uses the same format as the importer, so it can be re-uploaded directly.
            </p>

            <div className="questionExport__controls">
                <select
                    className="questionExport__select"
                    value={selectedExamId}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    disabled={isLoadingExams || isExporting}
                >
                    <option value="">
                        {isLoadingExams ? 'Loading exams...' : '-- Select an exam --'}
                    </option>
                    {exams.map((exam) => (
                        <option key={exam.id} value={exam.id}>
                            {exam.subject} ({exam.questions?.length ?? 0} questions, {exam.durationMinutes} min)
                        </option>
                    ))}
                </select>

                <button
                    className="questionExport__button"
                    onClick={handleExport}
                    disabled={isLoadingExams || isExporting || !selectedExamId}
                >
                    {isExporting ? 'Exporting…' : '⬇ Export CSV'}
                </button>
            </div>

            {!isLoadingExams && exams.length === 0 && (
                <p className="questionExport__empty">No exams found. Upload an exam first.</p>
            )}
        </div>
    );
};

export default QuestionExport;