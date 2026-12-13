import React, { useState, useRef, useEffect } from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';


/**
 * RichTextEditor Component — Phase 5: Theory/Essay Questions with LLM Grading
 * 
 * A wrapper around react-quill for essay answer input during exams.
 * Features:
 * - Auto-save to localStorage (survives page refresh)
 * - Character/word counter
 * - Minimum length validation
 * - Exam-appropriate styling (no distractions)
 */

const RichTextEditor = ({
  value,
  onChange,
  questionId,
  examInProgressId,
  placeholder = 'Write your answer here...',
  minHeight = '200px',
  minLength = 50, // Minimum characters for a valid essay answer
  autoFocus = false,
  disabled = false,
}) => {
  const quillRef = useRef(null);
  const [charCount, setCharCount] = useState(0);
  const [wordCount, setWordCount] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState(''); // '', 'saved', 'saving'
  const autoSaveTimerRef = useRef(null);

  // Modules configuration for the editor
  const modules = {
    toolbar: [
      [{ header: [1, 2, 3, false] }],
      ['bold', 'italic', 'underline', 'strike'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      [{ indent: '-1' }, { indent: '+1' }],
      ['clean']
    ],
    history: {
      delay: 2000,
      maxStack: 500,
      userOnly: true
    }
  };

  // Formats allowed in the editor
  const formats = [
    'header',
    'bold', 'italic', 'underline', 'strike',
    'list', 'bullet',
    'indent',
  ];

  // Initialize character/word count from initial value
  useEffect(() => {
    if (value) {
      setCharCount(value.replace(/<[^>]*>/g, '').length); // Strip HTML tags for counting
      const text = value.replace(/<[^>]*>/g, '');
      setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
    }
  }, []);

  // Auto-save to localStorage and server
  useEffect(() => {
    if (!questionId || !examInProgressId) return;

    const saveToLocalStorage = () => {
      try {
        const storageKey = `cbt_essay_${examInProgressId}_${questionId}`;
        localStorage.setItem(storageKey, value);
        
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus(''), 2000);
      } catch (error) {
        console.error('Error saving essay to localStorage:', error);
      }
    };

    // Debounced auto-save every 15 seconds
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    setIsSaving(true);
    setSaveStatus('saving');

    autoSaveTimerRef.current = setTimeout(() => {
      saveToLocalStorage();
      setIsSaving(false);
    }, 15000);

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [value, questionId, examInProgressId]);

  // Load saved essay from localStorage on mount
  useEffect(() => {
    if (!questionId || !examInProgressId || value) return;

    try {
      const storageKey = `cbt_essay_${examInProgressId}_${questionId}`;
      const saved = localStorage.getItem(storageKey);
      if (saved && saved !== '<p><br></p>') {
        onChange(saved);
      }
    } catch (error) {
      console.error('Error loading essay from localStorage:', error);
    }
  }, [questionId, examInProgressId]);

  // Handle text change
  const handleChange = (content, delta, source, editor) => {
    // Strip HTML tags for counting
    const textContent = content.replace(/<[^>]*>/g, '');
    setCharCount(textContent.length);
    
    const words = textContent.trim().split(/\s+/).filter(word => word.length > 0);
    setWordCount(words.length);

    if (onChange) {
      onChange(content);
    }
  };

  // Check if answer meets minimum length
  const isTooShort = charCount < minLength;

  return (
    <div className="rich-text-editor-container">
      <div className="editor-header">
        <span className={`word-count ${isTooShort ? 'warning' : ''}`}>
          {wordCount} word{wordCount !== 1 ? 's' : ''} · {charCount} character{charCount !== 1 ? 's' : ''}
          {minLength > 0 && (
            <span className="minimum-requirement">
              (min. {minLength} chars)
            </span>
          )}
        </span>
        <span className={`save-status ${isSaving ? 'saving' : saveStatus}`}>
          {isSaving ? '⏳ Saving...' : saveStatus === 'saved' ? '✓ Saved' : ''}
        </span>
      </div>

      <div className="editor-wrapper">
        <ReactQuill
          ref={quillRef}
          theme="snow"
          value={value || ''}
          onChange={handleChange}
          modules={modules}
          formats={formats}
          placeholder={placeholder}
          readOnly={disabled}
          autoFocus={autoFocus}
          className={`rich-text-editor ${isTooShort ? 'too-short' : ''}`}
          style={{ minHeight }}
        />
      </div>

      {minLength > 0 && (
        <div className="editor-footer">
          <div className={`length-indicator ${isTooShort ? 'incomplete' : 'complete'}`}>
            {isTooShort ? (
              <>
                <span className="indicator-icon">⚠️</span>
                <span>{minLength - charCount} more characters needed for a complete answer</span>
              </>
            ) : (
              <>
                <span className="indicator-icon">✅</span>
                <span>Answer meets minimum length requirement</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Custom styles to override Quill defaults for exam context */}
      <style>{`
        .rich-text-editor-container {
          border: 1px solid #e0e0e0;
          border-radius: 8px;
          overflow: hidden;
          background: #fff;
        }

        .editor-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 8px 12px;
          background: #f8f9fa;
          border-bottom: 1px solid #e0e0e0;
          font-size: 13px;
        }

        .word-count {
          color: #6c757d;
          font-weight: 500;
        }

        .word-count.warning {
          color: #dc3545;
        }

        .minimum-requirement {
          margin-left: 8px;
          color: #adb5bd;
          font-size: 12px;
        }

        .save-status {
          font-size: 12px;
          opacity: 0.7;
        }

        .save-status.saving {
          animation: pulse 1s infinite;
        }

        @keyframes pulse {
          0%, 100% { opacity: 0.7; }
          50% { opacity: 1; }
        }

        .rich-text-editor {
          border: none !important;
          border-radius: 0 !important;
        }

        .rich-text-editor .ql-container {
          font-size: 16px;
          min-height: ${minHeight};
          padding: 12px;
        }

        .rich-text-editor .ql-editor {
          min-height: ${minHeight};
          line-height: 1.6;
        }

        .rich-text-editor.too-short .ql-editor {
          background: #fff5f5;
        }

        .editor-footer {
          padding: 8px 12px;
          border-top: 1px solid #e0e0e0;
          background: #fafafa;
        }

        .length-indicator {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 13px;
        }

        .length-indicator.incomplete {
          color: #dc3545;
        }

        .length-indicator.complete {
          color: #28a745;
        }

        /* Quill toolbar styling */
        .rich-text-editor .ql-toolbar {
          border: none !important;
          border-bottom: 1px solid #e0e0e0 !important;
          background: #f8f9fa;
          padding: 6px 12px;
        }

        .rich-text-editor .ql-toolbar button {
          padding: 4px 8px;
        }

        .rich-text-editor .ql-toolbar button:hover {
          background: #e9ecef;
        }

        .rich-text-editor .ql-toolbar .ql-stroke {
          stroke: #495057;
        }

        .rich-text-editor .ql-toolbar .ql-fill {
          fill: #495057;
        }

        .rich-text-editor .ql-toolbar .ql-active .ql-stroke {
          stroke: #0d6efd;
        }

        .rich-text-editor .ql-toolbar .ql-active .ql-fill {
          fill: #0d6efd;
        }
      `}</style>
    </div>
  );
};

export default RichTextEditor;
