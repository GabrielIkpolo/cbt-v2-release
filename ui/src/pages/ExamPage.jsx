import { useEffect, useCallback, useRef, useState } from "react";
import "./examPage.css";
import axiosInstance from "../utils/AxiosInstance.jsx";
import defaultAvatar from "../assets/img/newPic.png";
import { useContext } from "react";
import { AuthContext } from "../utils/AuthContext.jsx";
import { useNavigate } from "react-router-dom";
import toast from 'react-hot-toast';
import RichTextEditor from '../components/RichTextEditor.jsx';

// ============================================
// Hybrid Answer Caching System
// - Answers stored in localStorage (survives refresh)
// - Debounced auto-save every 10 seconds
// - Checkpoint sync every 5 minutes
// - Final submit sends complete answer set
// ============================================

const STORAGE_KEY_ANSWERS = 'cbt_exam_answers';
const STORAGE_KEY_CHECKPOINT = 'cbt_exam_checkpoint';
const STORAGE_KEY_EXAM_STATE = 'cbt_exam_state';
const STORAGE_KEY_ESSAY_ANSWERS = 'cbt_essay_answers';
const AUTO_SAVE_INTERVAL = 10000; // 10 seconds
const CHECKPOINT_INTERVAL = 60000; // 1 minute (60 seconds)

// Utility function to shuffle an array
const shuffleArray = (array) => {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
};

// Debounce utility function
const debounce = (func, wait) => {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
};

const ExamPage = () => {
  const navigate = useNavigate();
  const { user, selectedExam } = useContext(AuthContext);
  
  // Core state
  const [examDetail, setExamDetail] = useState({});
  const [mcqQuestions, setMcqQuestions] = useState([]);
  const [essayQuestions, setEssayQuestions] = useState([]);
  const [currentSection, setCurrentSection] = useState('MCQ'); // 'MCQ' or 'ESSAY'
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [userResponses, setUserResponses] = useState({});
  const [essayAnswers, setEssayAnswers] = useState({}); // For ESSAY questions
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [selectedOption, setSelectedOption] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  
  // Refs for interval management
  const autoSaveTimerRef = useRef(null);
  const checkpointTimerRef = useRef(null);
  const examStartTimeRef = useRef(null);
  // Wall-clock anchor for the throttle-proof auto-submit guard (see timer effect).
  // Set when questions load; also restored from sessionStorage on page refresh.
  const examStartWallTimeRef = useRef(null);
  const lastLoggedProgress = useRef(0);

  // ============================================
  // SECURITY STATE — Anti-Cheat Tracking
  // ============================================
  const [securityEvents, setSecurityEvents] = useState([]);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [securityWarnings, setSecurityWarnings] = useState([]);
  const securityEventBufferRef = useRef([]);
  const SECURITY_EVENT_FLUSH_INTERVAL = 15000; // Flush to server every 15s
  const MAX_TAB_SWITCHES_BEFORE_WARNING = 2;
  const MAX_TAB_SWITCHES_BEFORE_AUTO_SUBMIT = 5;

  // ============================================
  // HELPERS: Get current questions based on section
  // ============================================
  
  /** Returns the active question array based on current section */
  const getCurrentQuestions = () => {
    return currentSection === 'MCQ' ? mcqQuestions : essayQuestions;
  };

  /** Total number of questions across all sections */
  const getTotalQuestionCount = () => {
    return mcqQuestions.length + essayQuestions.length;
  };

  /** Get the overall question index (across both sections) */
  const getOverallIndex = () => {
    if (currentSection === 'MCQ') return currentQuestionIndex;
    return mcqQuestions.length + currentQuestionIndex;
  };

  // ============================================
  // LOCAL STORAGE HELPERS
  // ============================================

  /** Save all answers to localStorage */
  const saveAnswersToStorage = useCallback((responses) => {
    try {
      localStorage.setItem(STORAGE_KEY_ANSWERS, JSON.stringify(responses));
    } catch (error) {
      console.error('Error saving answers to localStorage:', error);
    }
  }, []);

  /** Load answers from localStorage */
  const loadAnswersFromStorage = useCallback(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_ANSWERS);
      return stored ? JSON.parse(stored) : {};
    } catch (error) {
      console.error('Error loading answers from localStorage:', error);
      return {};
    }
  }, []);

  /** Save checkpoint to localStorage */
  const saveCheckpointToStorage = useCallback((checkpointData) => {
    try {
      localStorage.setItem(STORAGE_KEY_CHECKPOINT, JSON.stringify(checkpointData));
    } catch (error) {
      console.error('Error saving checkpoint:', error);
    }
  }, []);

  /** Save exam state to localStorage */
  const saveExamStateToStorage = useCallback((stateData) => {
    try {
      localStorage.setItem(STORAGE_KEY_EXAM_STATE, JSON.stringify(stateData));
    } catch (error) {
      console.error('Error saving exam state:', error);
    }
  }, []);

  /** Load exam state from localStorage */
  const loadExamStateFromStorage = useCallback(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_EXAM_STATE);
      return stored ? JSON.parse(stored) : null;
    } catch (error) {
      console.error('Error loading exam state:', error);
      return null;
    }
  }, []);

  // ============================================
  // ESSAY ANSWER LOCAL STORAGE HELPERS
  // ============================================

  /** Save essay answers to localStorage */
  const saveEssayAnswersToStorage = useCallback((essayResponses) => {
    try {
      localStorage.setItem(STORAGE_KEY_ESSAY_ANSWERS, JSON.stringify(essayResponses));
      console.log('[STORAGE] Essay answers saved to localStorage:', Object.keys(essayResponses).length, 'answers');
    } catch (error) {
      console.error('Error saving essay answers to localStorage:', error);
    }
  }, []);

  /** Load essay answers from localStorage */
  const loadEssayAnswersFromStorage = useCallback(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_ESSAY_ANSWERS);
      if (stored) {
        console.log('[STORAGE] Essay answers loaded from localStorage:', Object.keys(JSON.parse(stored)).length, 'answers');
      }
      return stored ? JSON.parse(stored) : {};
    } catch (error) {
      console.error('Error loading essay answers from localStorage:', error);
      return {};
    }
  }, []);

  /** Clear all exam data from localStorage */
  const clearExamStorage = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY_ANSWERS);
      localStorage.removeItem(STORAGE_KEY_ESSAY_ANSWERS);
      localStorage.removeItem(STORAGE_KEY_CHECKPOINT);
      localStorage.removeItem(STORAGE_KEY_EXAM_STATE);
      sessionStorage.removeItem('timeRemaining');
      console.log('[STORAGE] All exam data cleared from localStorage');
    } catch (error) {
      console.error('Error clearing exam storage:', error);
    }
  }, []);

  // ============================================
  // FETCH EXAM DATA & RESTORE STATE
  // ============================================

  useEffect(() => {
    const fetchQuestions = async () => {
      try {
        console.log('[EXAM] Loading exam:', selectedExam);
        const { data } = await axiosInstance.get(`/api/exams/${selectedExam}`);
        setExamDetail(data);

        // Separate MCQ and Essay questions
        const allQuestions = data.questions || [];
        const mcqList = allQuestions.filter(q => q.questionType === 'MCQ');
        const essayList = allQuestions.filter(q => q.questionType === 'ESSAY');
        
        // Shuffle each type independently for randomization
        const shuffledMcq = shuffleArray([...mcqList]);
        const shuffledEssay = shuffleArray([...essayList]);
        
        setMcqQuestions(shuffledMcq);
        setEssayQuestions(shuffledEssay);
        
        console.log('[EXAM] Questions loaded and separated:');
        console.log('  - MCQ questions:', shuffledMcq.length, '(shuffled)');
        console.log('  - Essay questions:', shuffledEssay.length, '(shuffled)');
        console.log('  - Essay module enabled:', data.essayModuleEnabled);
        console.log('  - Total:', allQuestions.length);
        
        // Record exam start time (wall-clock anchor for the auto-submit guard)
        examStartTimeRef.current = Date.now();
        examStartWallTimeRef.current = Date.now();

        setTimeRemaining(data.durationMinutes * 60);
        setIsLoading(false);
        console.log('[EXAM] Exam started - Duration:', data.durationMinutes, 'minutes');
      } catch (error) {
        console.error("[EXAM] Error fetching questions", error);
        toast.error("Failed to load exam. Please try again.");
        navigate("/select-exam");
      }
    };

    fetchQuestions();
  }, [selectedExam, navigate]);

  // Restore answers from localStorage if exam was interrupted
  useEffect(() => {
    if (isLoading) return;

    const storedAnswers = loadAnswersFromStorage();
    const storedEssays = loadEssayAnswersFromStorage();
    const storedState = loadExamStateFromStorage();
    
    let hasRestored = false;
    
    if (storedAnswers && Object.keys(storedAnswers).length > 0) {
      console.log('[RESTORE] Restoring MCQ answers from localStorage:', Object.keys(storedAnswers).length, 'answers');
      setUserResponses(storedAnswers);
      hasRestored = true;
    }
    
    if (storedEssays && Object.keys(storedEssays).length > 0) {
      console.log('[RESTORE] Restoring essay answers from localStorage:', Object.keys(storedEssays).length, 'answers');
      setEssayAnswers(storedEssays);
      hasRestored = true;
    }
    
    if (hasRestored && storedState) {
      // Determine which section they were in based on the restored index
      const restoredIndex = storedState.currentQuestionIndex || 0;
      
      if (restoredIndex < mcqQuestions.length) {
        setCurrentSection('MCQ');
        setCurrentQuestionIndex(restoredIndex);
        setSelectedOption(storedAnswers[restoredIndex] || "");
        console.log('[RESTORE] Restored to MCQ section, question', restoredIndex + 1);
      } else if (essayQuestions.length > 0) {
        const essayIndex = restoredIndex - mcqQuestions.length;
        setCurrentSection('ESSAY');
        setCurrentQuestionIndex(Math.min(essayIndex, essayQuestions.length - 1));
        console.log('[RESTORE] Restored to Essay section, question', essayIndex + 1);
      } else {
        setCurrentQuestionIndex(0);
      }
      
      // FIX: Fetch actual remaining time from server instead of using stale localStorage value
      // This ensures the timer continues from where it stopped after a page refresh
      const fetchRemainingTime = async () => {
        try {
          const { data } = await axiosInstance.get('/api/all-exams-in-progress', {
            params: { search: user?.email || '' }
          });
          
          let examsList = [];
          if (Array.isArray(data)) {
            examsList = data;
          } else if (data && data.data) {
            examsList = Array.isArray(data.data) ? data.data : [];
          }
          
          const activeExam = examsList.find(ex => ex.userId === user?.id && ex.examId === selectedExam);
          
          if (activeExam && examDetail.durationMinutes) {
            // Fetch the actual ExamInProgress record to get server-side startTime
            const { data: examProgressData } = await axiosInstance.get(`/api/exams-in-progress/user/${user?.id}/${selectedExam}`);
            
            if (examProgressData && examProgressData.startTime) {
              const durationMs = examDetail.durationMinutes * 60 * 1000;
              const elapsedMs = Date.now() - new Date(examProgressData.startTime).getTime();
              let remainingSeconds = Math.max(0, Math.floor((durationMs - elapsedMs) / 1000));
              
              // Use the server-calculated time if it's less than stored (meaning time has passed)
              const storedTime = storedState.timeRemaining || (examDetail.durationMinutes * 60);
              if (remainingSeconds < storedTime) {
                setTimeRemaining(remainingSeconds);
                console.log('[RESTORE] Timer calibrated from server:', remainingSeconds, 'seconds remaining');
              } else {
                setTimeRemaining(storedState.timeRemaining || examDetail.durationMinutes * 60);
              }
            } else {
              // Fallback to stored time if no server record found
              setTimeRemaining(storedState.timeRemaining || examDetail.durationMinutes * 60);
            }
          } else {
            setTimeRemaining(storedState.timeRemaining || examDetail.durationMinutes * 60);
          }
        } catch (error) {
          console.warn('[RESTORE] Could not fetch remaining time from server, using stored value:', error.message);
          // Fallback to stored time
          setTimeRemaining(storedState.timeRemaining || examDetail.durationMinutes * 60);
        }
      };
      
      fetchRemainingTime();
      
      toast.success("Your previous answers have been restored from auto-save");
    } else if (!hasRestored && mcqQuestions.length > 0) {
      // Fresh start - begin with MCQ section
      setCurrentSection('MCQ');
      setCurrentQuestionIndex(0);
    }
  }, [isLoading, loadAnswersFromStorage, loadEssayAnswersFromStorage, loadExamStateFromStorage, mcqQuestions.length, essayQuestions.length, user?.id, user?.email, selectedExam, examDetail.durationMinutes]);

  // ============================================
  // TIMER MANAGEMENT
  // NOTE: When restoring from localStorage, the restore effect above fetches
  // server-calibrated time. This timer effect only sets initial time for fresh starts.
  // The restore effect's async call will override this if needed.
  // ============================================

  useEffect(() => {
    if (isLoading) return;

    const storedTimeRemaining = sessionStorage.getItem("timeRemaining");
    const hasRestoredState = loadExamStateFromStorage();
    
    // For fresh starts (no restored state), use full duration or sessionStorage value
    if (!hasRestoredState || Object.keys(hasRestoredState).length === 0) {
      if (storedTimeRemaining) {
        setTimeRemaining(parseInt(storedTimeRemaining));
      } else {
        setTimeRemaining(examDetail.durationMinutes * 60 || 0);
      }
    }
    // If there IS restored state, the restore effect will set the correct time
    // via server-calculated remaining seconds

    const timer = setInterval(() => {
      setTimeRemaining(prevTime => {
        if (prevTime <= 0) {
          clearInterval(timer);
          console.log('[TIMER] Exam time expired - auto-submitting');
          endExamWithoutEvent();
          return 0;
        }
        // Log warnings at key intervals
        if (prevTime === 300) console.warn('[TIMER] 5 minutes remaining!');
        if (prevTime === 60) console.warn('[TIMER] 1 minute remaining!');
        if (prevTime === 30) console.error('[TIMER] 30 seconds remaining - URGENT!');
        // Save time to sessionStorage periodically
        if (prevTime % 10 === 0) {
          sessionStorage.setItem("timeRemaining", prevTime.toString());
        }
        return prevTime - 1;
      });
    }, 1000);

    // THROTTLE SAFETY NET: the interval above can be frozen by Chrome's intensive
    // timer throttling (pages running >5min without focus get ~1 wake/min, and in
    // some contexts timers stop entirely). A wall-clock check on every user
    // interaction guarantees auto-submit still fires at time-out even if the
    // interval never ticked. Event handlers are NEVER throttled by Chrome.
    const wallClockGuard = () => {
      // Only active once the exam start time is known (questions loaded)
      if (!examStartWallTimeRef.current) return;
      setTimeRemaining(prev => {
        if (prev <= 0) return prev;
        const elapsed = Math.floor((Date.now() - examStartWallTimeRef.current) / 1000);
        const trueRemaining = Math.max(0, (examDetail.durationMinutes * 60 || 0) - elapsed);
        if (trueRemaining <= 0) {
          console.log('[TIMER] Wall-clock guard: time expired — auto-submitting');
          clearInterval(timer);
          endExamWithoutEvent();
          return 0;
        }
        // Keep the displayed countdown honest even while throttled
        return trueRemaining < prev ? trueRemaining : prev;
      });
    };
    window.addEventListener('click', wallClockGuard);
    window.addEventListener('keydown', wallClockGuard);

    return () => {
      clearInterval(timer);
      window.removeEventListener('click', wallClockGuard);
      window.removeEventListener('keydown', wallClockGuard);
    };
  }, [examDetail.durationMinutes]);

  // ============================================
  // DATABASE CHECKPOINT SYSTEM — Every 20 seconds
  // CRITICAL FIX: This sends answers to the database so admin can see live scores!
  // Uses refs to avoid dependency loops that kill the timer.
  // ============================================

  const lastCheckpointTimeRef = useRef(0);
  const CHECKPOINT_DB_INTERVAL = 20000; // 20 seconds — send to database every 20 sec

  // Refs to hold current state values (avoids useEffect dependency loops)
  const userResponsesRef = useRef(userResponses);
  const essayAnswersRef = useRef(essayAnswers);
  const currentQuestionIndexRef = useRef(currentQuestionIndex);
  const timeRemainingRef = useRef(timeRemaining);
  const selectedExamRef = useRef(selectedExam);
  const userIdRef = useRef(user?.id);

  // Keep refs in sync with state
  useEffect(() => { userResponsesRef.current = userResponses; }, [userResponses]);
  useEffect(() => { essayAnswersRef.current = essayAnswers; }, [essayAnswers]);
  useEffect(() => { currentQuestionIndexRef.current = currentQuestionIndex; }, [currentQuestionIndex]);
  useEffect(() => { timeRemainingRef.current = timeRemaining; }, [timeRemaining]);
  useEffect(() => { selectedExamRef.current = selectedExam; }, [selectedExam]);
  useEffect(() => { userIdRef.current = user?.id; }, [user?.id]);

  /** Send all current answers to the database — uses refs, never changes reference */
  const sendCheckpointToDatabase = useCallback(async () => {
    const examId = selectedExamRef.current;
    const userId = userIdRef.current;
    
    if (!examId || !userId) {
      console.log('[CHECKPOINT-DB] Skipping - missing exam or user');
      return;
    }

    const mcqAnswerCount = Object.keys(userResponsesRef.current).length;
    const essayAnswerCount = Object.keys(essayAnswersRef.current).length;
    
    if (mcqAnswerCount === 0 && essayAnswerCount === 0) {
      console.log('[CHECKPOINT-DB] No answers yet, skipping');
      return;
    }

    // Prevent duplicate checkpoints within 15 seconds
    const now = Date.now();
    if (now - lastCheckpointTimeRef.current < 15000) {
      console.log('[CHECKPOINT-DB] Too soon since last checkpoint, skipping');
      return;
    }

    lastCheckpointTimeRef.current = now;

    try {
      console.log('[CHECKPOINT-DB] ===== SENDING CHECKPOINT TO DATABASE =====');
      console.log('[CHECKPOINT-DB] User ID:', userId?.substring(0, 8));
      console.log('[CHECKPOINT-DB] Exam ID:', examId?.substring(0, 8));
      console.log('[CHECKPOINT-DB] MCQ Answers count:', mcqAnswerCount);
      console.log('[CHECKPOINT-DB] Essay Answers count:', essayAnswerCount);
      if (Object.keys(userResponsesRef.current).length > 0) {
        const sampleKeys = Object.keys(userResponsesRef.current).slice(0, 3);
        console.log('[CHECKPOINT-DB] Sample answer keys:', sampleKeys);
        sampleKeys.forEach(key => {
          console.log('[CHECKPOINT-DB] Key type check -', key, '| is ObjectId?', /^[0-9a-fA-F]{24}$/.test(key), '| is numeric?', /^\d+$/.test(key));
        });
      }
      
      const response = await axiosInstance.post('/api/checkpoint', {
        userId: userId,
        examId: examId,
        mcqAnswers: { ...userResponsesRef.current },
        essayAnswers: { ...essayAnswersRef.current },
        currentQuestionIndex: currentQuestionIndexRef.current,
        timeRemaining: timeRemainingRef.current
      });

      console.log('[CHECKPOINT-DB] ✓ Successfully saved to database:', response.data);
    } catch (error) {
      console.error('[CHECKPOINT-DB] ✗ Failed to save to database:', error.response?.data || error.message);
    }
  }, []); // ← NO DEPENDENCIES — uses refs instead!

  /** Start the checkpoint timer — runs every 20 seconds */
  useEffect(() => {
    if (isLoading) return;

    console.log('[CHECKPOINT-DB] Starting database checkpoint timer - sending every', CHECKPOINT_DB_INTERVAL / 1000, 'seconds');

    // Send first checkpoint after 5 seconds
    const initialTimeout = setTimeout(() => {
      console.log('[CHECKPOINT-DB] Initial checkpoint (5s) - sending to database...');
      sendCheckpointToDatabase();
    }, 5000);

    // Then send every 20 seconds — this timer will NOT be killed!
    checkpointTimerRef.current = setInterval(() => {
      console.log('[CHECKPOINT-DB] Timer tick - sending to database...');
      const mcqCount = Object.keys(userResponsesRef.current).length;
      const essayCount = Object.keys(essayAnswersRef.current).length;
      console.log('[CHECKPOINT-DB] Current answers - MCQ:', mcqCount, 'Essay:', essayCount);
      sendCheckpointToDatabase();
    }, CHECKPOINT_DB_INTERVAL);

    return () => {
      clearTimeout(initialTimeout);
      clearInterval(checkpointTimerRef.current);
      console.log('[CHECKPOINT-DB] Stopped checkpoint timer');
    };
  }, [isLoading]); // ← Only re-runs when isLoading changes (NOT sendCheckpointToDatabase!)

  // ============================================
  // THROTTLE-PROOF CHECKPOINTS — THE REAL LIVE-UPDATE FIX
  // --------------------------------------------
  // Chrome throttles ALL setInterval/setTimeout callbacks on pages that have
  // been running >5 minutes without focus ("intensive throttling": max ~1 wake
  // per minute, and in some contexts timers stop entirely). That is why the
  // admin table only updated at exam START (first checkpoint fires seconds after
  // load) and at END (button click = event handler, never throttled), but NEVER
  // mid-exam: the 20s checkpoint interval was frozen by the browser.
  //
  // Fix: make checkpoints EVENT-DRIVEN. Every answer change schedules a send via
  // setTimeout — user interaction always resets Chrome's throttle budget, so an
  // active student's answers reach the DB within seconds regardless of throttling.
  // The interval above remains as a best-effort fallback for idle periods.
  // ============================================
  const checkpointDebounceRef = useRef(null);

  /** Schedule a debounced checkpoint send (fires ~2.5s after last change) */
  const scheduleCheckpoint = useCallback(() => {
    if (checkpointDebounceRef.current) clearTimeout(checkpointDebounceRef.current);
    checkpointDebounceRef.current = setTimeout(() => {
      console.log('[CHECKPOINT-DB] Event-driven checkpoint (answer changed)');
      sendCheckpointToDatabase();
    }, 2500);
  }, [sendCheckpointToDatabase]);



  // ============================================
  // OPTION HANDLING
  // ============================================

  const handleOptionChange = (event) => {
    const newSelectedOption = event.target.value;
    setSelectedOption(newSelectedOption);
    
    console.log('[ANSWER] MCQ option selected - Question:', currentQuestionIndex + 1, 'Answer:', newSelectedOption);
    
    // CRITICAL FIX: Use question ID as key (not index) to handle shuffled questions
    const currentQuestions = getCurrentQuestions();
    const currentQuestion = currentQuestions[currentQuestionIndex];
    if (!currentQuestion) {
      console.error('[ANSWER] No current question found');
      return;
    }
    
    // Update responses immediately (stored in localStorage via useEffect)
    setUserResponses(prev => ({
      ...prev,
      [currentQuestion.id]: newSelectedOption  // ← Use QUESTION ID, not index
    }));

    // THROTTLE FIX: push this answer to the DB right away (debounced) instead of
    // waiting for the 20s interval that Chrome may have frozen.
    scheduleCheckpoint();
  };

  // ============================================
  // ESSAY ANSWER HANDLING
  // ============================================

  const handleEssayAnswerChange = (newText) => {
    console.log('[ESSAY] Answer typed - Question:', currentQuestionIndex + 1, 'Chars:', newText.length);
    
    // CRITICAL FIX: Use question ID as key (not index) to handle shuffled questions
    const currentQuestions = getCurrentQuestions();
    const currentQuestion = currentQuestions[currentQuestionIndex];
    if (!currentQuestion) {
      console.error('[ESSAY] No current question found');
      return;
    }
    
    setEssayAnswers(prev => ({
      ...prev,
      [currentQuestion.id]: newText  // ← Use QUESTION ID, not index
    }));

    // THROTTLE FIX: essay answers also reach the DB promptly (debounced)
    scheduleCheckpoint();
  };

  // ============================================
  // HELPER: Check if essay module is enabled for this exam
  // ============================================
  
  const isEssayModuleEnabled = () => {
    return examDetail.essayModuleEnabled === true && essayQuestions.length > 0;
  };

  // ============================================
  // NAVIGATION - No server call needed!
  // Answers are cached locally
  // Handles section transitions (MCQ → Essay) — only if essay module enabled
  // ============================================

  const goToNextQuestion = (e) => {
    const currentQuestions = getCurrentQuestions();
    
    if (currentSection === 'MCQ' && currentQuestionIndex >= mcqQuestions.length - 1) {
      // Last MCQ question → transition to Essay section ONLY if essay module is enabled
      if (isEssayModuleEnabled()) {
        console.log('[NAVIGATE] Transitioning from MCQ to Essay section');
        setCurrentSection('ESSAY');
        setCurrentQuestionIndex(0);
        setSelectedOption("");
        e.target.disabled = false;
        return;
      }
    }
    
    if (currentQuestionIndex < currentQuestions.length - 1) {
      const newIndex = currentQuestionIndex + 1;
      const nextQuestion = currentQuestions[newIndex];
      console.log(`[NAVIGATE] ${currentSection} question:`, newIndex + 1, 'of', currentQuestions.length);
      setCurrentQuestionIndex(newIndex);
      // FIX: Look up answer by QUESTION ID (not index) to match how answers are stored
      setSelectedOption(userResponses[nextQuestion.id] || "");
      e.target.disabled = false;
    }
  };

  const goToPreviousQuestion = (e) => {
    // If on first essay question and MCQ section exists, go back to last MCQ
    if (currentSection === 'ESSAY' && currentQuestionIndex === 0 && mcqQuestions.length > 0) {
      console.log('[NAVIGATE] Transitioning from Essay back to MCQ section');
      setCurrentSection('MCQ');
      const prevMcqQuestion = mcqQuestions[mcqQuestions.length - 1];
      setCurrentQuestionIndex(mcqQuestions.length - 1);
      // FIX: Look up answer by QUESTION ID (not index)
      setSelectedOption(userResponses[prevMcqQuestion.id] || "");
      e.target.disabled = false;
      return;
    }

    if (currentQuestionIndex > 0) {
      const newIndex = currentQuestionIndex - 1;
      const prevQuestion = currentQuestions[newIndex];
      console.log(`[NAVIGATE] ${currentSection} question:`, newIndex + 1, 'of', getCurrentQuestions().length);
      setCurrentQuestionIndex(newIndex);
      // FIX: Look up answer by QUESTION ID (not index) to match how answers are stored
      setSelectedOption(userResponses[prevQuestion.id] || "");
      e.target.disabled = false;
    }
  };

  const handleQuestionNavigation = (e, direction) => {
    e.target.disabled = true;
    if (direction === "next") {
      goToNextQuestion(e);
    } else if (direction === "previous") {
      goToPreviousQuestion(e);
    }
  };

  // ============================================
  // FINAL SUBMIT - Send COMPLETE answer set
  // ============================================

  /** Get all answers, merging localStorage with current state (MCQ + Essay) */
  const getAllAnswers = () => {
    const storedAnswers = loadAnswersFromStorage();
    const storedEssays = loadEssayAnswersFromStorage();
    
    return {
      mcqResponses: { ...storedAnswers, ...userResponses },
      essayResponses: { ...storedEssays, ...essayAnswers }
    };
  };

  const endExamWithoutEvent = async () => {
    try {
      // Submit the final exam result with ALL answers from localStorage
      const allAnswers = getAllAnswers();
      
      console.log('[SUBMIT] Final exam submission:', {
        mcqCount: Object.keys(allAnswers.mcqResponses).length,
        essayCount: Object.keys(allAnswers.essayResponses).length,
        totalAnswered: Object.keys(allAnswers.mcqResponses).length + Object.keys(allAnswers.essayResponses).length
      });
      
      await axiosInstance.post('/api/user-exam-result/submit-final-exam-result', {
        userId: user?.id,
        examId: selectedExam,
        mcqResponses: allAnswers.mcqResponses,
        essayResponses: allAnswers.essayResponses,
        totalAnswered: Object.keys(allAnswers.mcqResponses).length + Object.keys(allAnswers.essayResponses).length,
        totalTimeSpent: Date.now() - (examStartTimeRef.current || Date.now())
      });

      toast.success('Final result submitted successfully');
      
      // Clear all cached data
      clearExamStorage();
      
      setTimeRemaining(0);
      navigate("/exam-result");
    } catch (error) {
      console.error("Error submitting final result", error);
      toast.error("Failed to submit final result. Please contact admin.");
    }
  };

  const endExam = async (e) => {
    e.target.disabled = true;

    try {
      // Submit the final exam result with ALL answers from localStorage
      const allAnswers = getAllAnswers();
      
      console.log('[SUBMIT] Final exam submission:', {
        mcqCount: Object.keys(allAnswers.mcqResponses).length,
        essayCount: Object.keys(allAnswers.essayResponses).length,
        totalAnswered: Object.keys(allAnswers.mcqResponses).length + Object.keys(allAnswers.essayResponses).length
      });
      
      await axiosInstance.post('/api/user-exam-result/submit-final-exam-result', {
        userId: user?.id,
        examId: selectedExam,
        mcqResponses: allAnswers.mcqResponses,
        essayResponses: allAnswers.essayResponses,
        totalAnswered: Object.keys(allAnswers.mcqResponses).length + Object.keys(allAnswers.essayResponses).length,
        totalTimeSpent: Date.now() - (examStartTimeRef.current || Date.now())
      });

      toast.success('Final result submitted successfully');
      
      // Clear all cached data
      clearExamStorage();
      
      setTimeRemaining(0);
      navigate("/exam-result");

      e.target.disabled = false;
    } catch (error) {
      console.error("Error submitting final result", error);
      toast.error("Failed to submit final result. Please contact admin.");
      e.target.disabled = false;
    }
  };

  // ============================================
  // SECURITY & RECOVERY HANDLERS
  // ============================================

  /**
   * Record a security event and optionally report to server
   */
  const recordSecurityEvent = useCallback((eventType, details = {}) => {
    const event = {
      type: eventType,
      timestamp: Date.now(),
      timeRemaining,
      ...details
    };
    
    setSecurityEvents(prev => [...prev.slice(-50), event]); // Keep last 50 events
    securityEventBufferRef.current.push(event);
    
    const eventKey = `${eventType}-${Date.now()}`;
    setSecurityWarnings(prev => {
      const exists = prev.find(w => w.key === eventKey);
      if (exists) return prev;
      return [...prev, { key: eventKey, message: details.message || eventType, time: Date.now() }];
    });
    
    // Auto-remove toast warnings after 5 seconds
    setTimeout(() => {
      setSecurityWarnings(prev => prev.filter(w => w.key !== eventKey));
    }, 5000);
    
    console.log(`[SECURITY] ${eventType}`, details);
  }, [timeRemaining]);

  /**
   * Flush security events buffer to server periodically
   */
  useEffect(() => {
    const flushSecurityEvents = async () => {
      if (securityEventBufferRef.current.length === 0 || !user?.id || !selectedExam) return;
      
      try {
        await axiosInstance.post('/api/security-events', {
          userId: user.id,
          examId: selectedExam,
          events: securityEventBufferRef.current.slice(-20)
        });
        securityEventBufferRef.current = [];
      } catch (error) {
        console.error('[SECURITY] Failed to flush events to server:', error);
      }
    };

    const interval = setInterval(flushSecurityEvents, SECURITY_EVENT_FLUSH_INTERVAL);
    return () => clearInterval(interval);
  }, [user?.id, selectedExam]);

  // ============================================
  // THROTTLE FIX: flush pending answers when the tab becomes visible again.
  // If Chrome froze the checkpoint interval while the student switched tabs,
  // this guarantees the latest answers hit the DB the moment they return —
  // so the admin table is never more than one tab-switch behind.
  // ============================================
  useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden) {
        console.log('[CHECKPOINT-DB] Tab visible again — flushing answers to DB');
        sendCheckpointToDatabase();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [sendCheckpointToDatabase]);

  // Handle page refresh - warn user but allow recovery
  useEffect(() => {
    const handleBeforeUnload = (event) => {
      if (timeRemaining > 0 && getTotalQuestionCount() > 0) {
        recordSecurityEvent('TAB_CLOSE_ATTEMPT', { message: 'User attempted to close/tabs exam tab' });
        event.preventDefault();
        event.returnValue = "You are in the middle of an exam. Leaving will lose your progress unless auto-saved.";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [timeRemaining, getTotalQuestionCount, recordSecurityEvent]);

  // Comprehensive keyboard shortcut blocking
  useEffect(() => {
    const handleKeyDown = (event) => {
      // Block refresh shortcuts
      if ((event.ctrlKey && event.key === "r") || event.key === "F5" || 
          (event.ctrlKey && event.key === "R")) {
        recordSecurityEvent('REFRESH_ATTEMPT', { message: 'Refresh shortcut detected' });
        event.preventDefault();
        toast.error("Refreshing the page is not allowed during the exam.");
        return;
      }

      // Block PrintScreen (screen capture attempt)
      if (event.key === 'PrintScreen') {
        recordSecurityEvent('SCREEN_CAPTURE_ATTEMPT', { message: 'PrintScreen key pressed' });
        event.preventDefault();
        toast.error("Screen capture is not allowed during the exam.");
        // Clear clipboard as extra precaution
        navigator.clipboard?.writeText('').catch(() => {});
      }

      // Block copy/paste/cut in essay areas and general exam area
      if (event.ctrlKey && event.shiftKey && ['c', 'v', 'x'].includes(event.key.toLowerCase())) {
        recordSecurityEvent('COPY_PASTE_ATTEMPT', { 
          message: `Copy/Paste/Cut attempted (Ctrl+Shift+${event.key})`,
          key: event.key
        });
        event.preventDefault();
        toast.error("Copy, paste, and cut are disabled during the exam.");
        return;
      }

      // Block Ctrl+C and Ctrl+V specifically (without Shift)
      if (event.ctrlKey && ['c', 'v'].includes(event.key.toLowerCase())) {
        event.preventDefault();
        toast.error("Copy and paste are disabled during the exam.");
        return;
      }

      // Block F12 (DevTools) and Ctrl+Shift+I/J/C
      if (event.key === 'F12' || 
          (event.ctrlKey && event.shiftKey && ['i', 'j', 'c'].includes(event.key.toLowerCase()))) {
        recordSecurityEvent('DEVTOOLS_ATTEMPT', { message: `DevTools shortcut detected: ${event.key}` });
        event.preventDefault();
        toast.error("Developer tools are not accessible during the exam.");
      }

      // Block Alt+Tab, Alt+F4 on Windows (limited effectiveness but deterrent)
      if (event.altKey && (event.key === 'Tab' || event.key === 'F4')) {
        recordSecurityEvent('ALT_SHORTCUT_ATTEMPT', { message: `Alt+${event.key} detected` });
        // Can't prevent Alt+Tab fully, but we log it
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [recordSecurityEvent]);

  // Prevent back/forward button navigation during exam
  useEffect(() => {
    // Replace current history entry so there's nothing to go back to
    history.replaceState(null, null, location.href);
    
    const handlePopState = () => {
      recordSecurityEvent('NAVIGATION_ATTEMPT', { message: 'Browser back/forward navigation attempted' });
      // Replace state again to block navigation
      history.replaceState(null, null, location.href);
      toast.error("Cannot navigate away from the exam page.");
    };
    
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [recordSecurityEvent]);

  // Detect tab visibility changes (user switching tabs) — WITH PENALTY TRACKING
  useEffect(() => {
    let lastVisibilityChange = Date.now();
    
    const handleVisibilityChange = () => {
      if (document.hidden && timeRemaining > 0) {
        const switchTime = Date.now() - lastVisibilityChange;
        const newCount = tabSwitchCount + 1;
        setTabSwitchCount(newCount);
        
        recordSecurityEvent('TAB_SWITCH', { 
          message: `Tab switch detected (count: ${newCount}/${MAX_TAB_SWITCHES_BEFORE_AUTO_SUBMIT})`,
          count: newCount
        });

        if (newCount <= MAX_TAB_SWITCHES_BEFORE_WARNING) {
          toast.error(`⚠️ Warning: Tab switch #${newCount}. Continuing to monitor.`);
        } else if (newCount < MAX_TAB_SWITCHES_BEFORE_AUTO_SUBMIT) {
          toast.error(`🚨 CRITICAL: Tab switch #${newCount}! ${MAX_TAB_SWITCHES_BEFORE_AUTO_SUBMIT - newCount} warning(s) remaining before auto-submit.`);
        } else {
          // Auto-submit on exceeding max tab switches
          recordSecurityEvent('MAX_TAB_SWITCHES_EXCEEDED', { 
            message: `Auto-submitting due to ${newCount} tab switches`,
            count: newCount
          });
          toast.error("Exam auto-submitted due to excessive tab switching.");
          endExamWithoutEvent();
        }
      } else {
        lastVisibilityChange = Date.now();
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [timeRemaining, tabSwitchCount, recordSecurityEvent, endExamWithoutEvent]);

  // DevTools detection via window size heuristic
  useEffect(() => {
    let devtoolsOpen = false;
    const checkDevTools = () => {
      // Heuristic: DevTools typically changes window dimensions
      const widthThreshold = window.outerWidth - window.innerWidth > 200;
      const heightThreshold = window.outerHeight - window.innerHeight > 200;
      
      if (widthThreshold || heightThreshold) {
        if (!devtoolsOpen) {
          devtoolsOpen = true;
          recordSecurityEvent('DEVTOOLS_DETECTED', { message: 'Developer tools likely opened (window size change)' });
          toast.error("⚠️ Developer tools detected. This activity is being logged.");
        }
      } else {
        devtoolsOpen = false;
      }
    };

    // Check periodically
    const interval = setInterval(checkDevTools, 2000);
    
    // Also check on resize
    window.addEventListener('resize', checkDevTools);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('resize', checkDevTools);
    };
  }, [recordSecurityEvent]);

  // Disable right-click context menu during exam
  useEffect(() => {
    const handleContextMenu = (event) => {
      event.preventDefault();
      recordSecurityEvent('RIGHT_CLICK', { message: 'Right-click context menu attempted' });
    };

    document.addEventListener('contextmenu', handleContextMenu);
    return () => document.removeEventListener('contextmenu', handleContextMenu);
  }, [recordSecurityEvent]);

  // Cleanup on unmount - save final state
  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
      if (checkpointTimerRef.current) clearInterval(checkpointTimerRef.current);
      
      // Final save before leaving
      if (Object.keys(userResponses).length > 0) {
        saveAnswersToStorage(userResponses);
        saveExamStateToStorage({
          currentQuestionIndex,
          timeRemaining,
          timestamp: Date.now()
        });
      }
    };
  }, [userResponses, currentQuestionIndex, timeRemaining, 
      saveAnswersToStorage, saveExamStateToStorage]);

  if (isLoading) {
    return <div className="loadingContainer">Loading exam...</div>;
  }

  // ============================================
  // HELPER: Check if current section is Essay
  // ============================================
  
  const isEssaySection = () => {
    return currentSection === 'ESSAY';
  };

  // ============================================
  // HELPER: Render Options in Column Layout (MCQ only)
  // Supports both OLD (array) and NEW (JSON object) formats
  // ============================================
  
  const renderOptions = () => {
    if (!currentQuestion?.options || currentQuestion.options.length === 0) return null;
    
    const options = currentQuestion.options;
    
    // Check if options is in NEW format (object with A/B/C/D/E keys) or OLD format (array)
    const isNewFormat = !Array.isArray(options);
    
    let optionEntries = [];
    
    if (isNewFormat) {
      // NEW FORMAT: {"A": "Option A text", "B": "Option B text"}
      optionEntries = Object.entries(options).map(([label, text]) => ({
        label,
        value: `${label}: ${text}`,
        displayText: <><strong>{label}.</strong> {text}</>
      }));
    } else {
      // OLD FORMAT: ["A: Option A text", "B: Option B text"]
      optionEntries = options.map((option, index) => {
        const label = String.fromCharCode(65 + index); // A, B, C, D...
        return {
          label,
          value: option,
          displayText: <><strong>{label}.</strong> {option}</>
        };
      });
    }
    
    return (
      <>
        {/* Column-based layout for options */}
        <div className="optionsGrid">
          {optionEntries.map((opt, index) => (
            <div 
              key={index} 
              className={`optionColumn ${selectedOption === opt.value ? 'selected' : ''}`}
              onClick={() => handleOptionChange({ target: { value: opt.value } })}
            >
              <input
                type="radio"
                id={`option-${opt.label}`}
                name="examOption"
                value={opt.value}
                checked={selectedOption === opt.value}
                onChange={handleOptionChange}
              />
              <label htmlFor={`option-${opt.label}`}>
                {opt.displayText}
              </label>
            </div>
          ))}
        </div>
      </>
    );
  };

  // ============================================
  // HELPER: Render Essay Answer Area
  // ============================================
  
  const renderEssayAnswer = () => {
    const currentEssayText = essayAnswers[currentQuestionIndex] || '';
    
    return (
      <RichTextEditor
        value={currentEssayText}
        onChange={handleEssayAnswerChange}
        questionId={currentQuestion?.id}
        examInProgressId={selectedExam}
        placeholder="Write your detailed answer here. Be thorough and explain your reasoning..."
        minHeight="250px"
        minLength={50}
      />
    );
  };

  // ============================================
  // RENDER
  // ============================================

  const currentQuestions = getCurrentQuestions();
  const currentQuestion = currentQuestions[currentQuestionIndex];
  const mcqAnsweredCount = Object.keys(userResponses).length;
  const essayAnsweredCount = Object.keys(essayAnswers).length;
  const totalQuestions = getTotalQuestionCount();

  // Avatar URL — use uploaded passport photo if available, otherwise default
  const avatarUrl = user?.passportPhoto
    ? (user.passportPhoto.startsWith('http') ? user.passportPhoto : `/api/passports/${user.passportPhoto}`)
    : defaultAvatar;
  // Count total answered (MCQ + Essay, avoiding double-count)
  const allQuestionIds = new Set([...Object.keys(userResponses), ...Object.keys(essayAnswers)]);
  const answeredCount = allQuestionIds.size;
  const overallIndex = getOverallIndex();
  const progressPercent = totalQuestions > 0 ? ((answeredCount / totalQuestions) * 100).toFixed(0) : 0;

  // Log progress periodically (every 25%)
  if (progressPercent % 25 === 0 && progressPercent > 0 && progressPercent !== lastLoggedProgress.current) {
    console.log(`[PROGRESS] ${progressPercent}% complete - MCQ: ${mcqAnsweredCount}, Essay: ${essayAnsweredCount}`);
    lastLoggedProgress.current = progressPercent;
  }

  return (
    <div className="theExam">
      {/* ============================================ */}
      {/* TOP BAR — Timer top-right, progress left     */}
      {/* ============================================ */}
      <div className="examTopBar">
        <div className="examTopBar__left">
          <span className="examTopBar__questionInfo">
            Question {overallIndex + 1} of {totalQuestions}
          </span>
          <span className="examTopBar__badge">
             {answeredCount}/{totalQuestions} Answered
          </span>
        </div>
        <div className="examTopBar__right">
          <div className="examTopBar__user">
            <img 
              className="examTopBar__avatar" 
              src={avatarUrl} 
              alt="User avatar"
              loading="lazy"
              onError={(e) => { e.target.src = defaultAvatar; }}
            />
            <div style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start'}}>
              <span className="examTopBar__userName">{user?.name}</span>
              <span className="examTopBar__roleBadge">
                {user?.role === 'ADMIN' ? 'Admin' : user?.role === 'LECTURER' ? 'Lecturer' : 'Student'}
              </span>
            </div>
          </div>
          {/* Timer — Top Right */}
          <div className={`timerContainer ${timeRemaining < 300 ? 'redTimer' : ""}`}>
            <span className="timerIcon">⏱</span>
            <span className="timerText">
              {Math.floor(timeRemaining / 60)}:{('0' + (timeRemaining % 60)).slice(-2)}
            </span>
          </div>
        </div>
      </div>

      {/* ============================================ */}
      {/* SECTION BANNER — Consistent dark gradient    */}
      {/* ============================================ */}
      {currentSection === 'MCQ' && mcqQuestions.length > 0 && (
        <div className="sectionIndicator">
          <span className="sectionIndicator__icon">📝</span>
          Multiple Choice Questions
        </div>
      )}
      {isEssayModuleEnabled() && currentSection === 'ESSAY' && (
        <div className="sectionIndicator sectionIndicator--essay">
          <span className="sectionIndicator__icon">📄</span>
          Essay Questions (Optional)
        </div>
      )}
      
      {/* Info banner when essay module is disabled */}
      {essayQuestions.length > 0 && !isEssayModuleEnabled() && currentSection === 'MCQ' && (
        <div className="sectionIndicator sectionIndicator--info">
          ℹ️ Essay module is not enabled for this exam.
        </div>
      )}

      {/* Main exam area */}
      <div className="mainExam">
        <div className="examSubject">{examDetail.subject}</div>
        
        {currentQuestion?.image && (
          <img 
            className="examImage"
            src={currentQuestion.image.startsWith('http') ? currentQuestion.image : `/api/images/${currentQuestion.image}`}
            alt="Exam image" 
          />
        )}

        {/* Question text */}
        <div className="question">
          <p className="theQuestion">{currentQuestion?.text}</p>
          
          {/* 
            Question Type Detection:
            - MCQ questions: Render column-based options (Phase 2)
            - ESSAY questions: Render rich text editor (Phase 5)
          */}
          {isEssaySection() ? (
            <div className="essayAnswerArea">
              <p className="essayHint">💡 Tip: Provide a detailed, well-structured answer. Include key concepts and examples where applicable.</p>
              {renderEssayAnswer()}
            </div>
          ) : (
            <form onSubmit={(e) => e.preventDefault()}>
              {renderOptions()}
            </form>
          )}
        </div>

        {/* Navigation buttons */}
        <div className="navigationButtons">
          {currentQuestionIndex > 0 || (currentSection === 'ESSAY' && mcqQuestions.length > 0) ? (
            <button 
              className="prev" 
              onClick={(e) => handleQuestionNavigation(e, "previous")}
            >
              ← Previous
            </button>
          ) : (
            <div></div> /* Spacer for flex layout */
          )}
          {currentQuestionIndex < currentQuestions.length - 1 ? (
            <button 
              className="next" 
              onClick={(e) => handleQuestionNavigation(e, "next")}
            >
              Next →
            </button>
          ) : currentSection === 'MCQ' && isEssayModuleEnabled() ? (
            <button 
              className="next" 
              onClick={(e) => handleQuestionNavigation(e, "next")}
            >
              Go to Essay Questions →
            </button>
          ) : null}
        </div>

        {/* End exam button */}
        <div className="endExam">
          <button className="endExamBtn" onClick={endExam}>
            End Exam & Submit
          </button>
        </div>

        {/* Progress bar */}
        <div className="progressBarContainer">
          <div 
            className={`progressBar ${progressPercent >= 75 ? 'high' : progressPercent >= 50 ? 'medium' : 'low'}`}
            style={{ width: `${progressPercent}%` }}
          >
            {progressPercent}%
          </div>
        </div>
      </div>


    </div>
  );
};

export default ExamPage;
