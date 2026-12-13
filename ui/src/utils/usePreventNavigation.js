import { useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

/**
 * Custom hook to prevent browser back/forward navigation.
 * 
 * When mounted, it:
 * 1. Pushes the current URL onto history (so there's nothing to go back to)
 * 2. Intercepts popstate events and re-pushes the current URL
 * 3. On unmount, restores normal browser behavior
 * 
 * This prevents users from navigating away via back/forward buttons.
 * 
 * @param {boolean} enabled - Whether navigation prevention is active (default: true)
 */
const usePreventNavigation = (enabled = true) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isMountedRef = useRef(true);

  useEffect(() => {
    if (!enabled) return;

    // Mark component as mounted
    isMountedRef.current = true;

    // Push the current URL so there's no previous history to go back to
    window.history.pushState(null, '', location.pathname + location.search);

    const handlePopState = () => {
      if (!isMountedRef.current) return;
      
      // Prevent navigation — push current state again
      window.history.pushState(null, '', location.pathname + location.search);
      
      // If we're on the result page or already-taken page, redirect to select-exam
      // This prevents accessing exam pages via back button
      if (location.pathname === '/exam-result' || location.pathname === '/contact-server-admin') {
        navigate('/select-exam', { replace: true });
      } else if (location.pathname === '/exam') {
        // If on exam page, stay there but block navigation
        window.history.pushState(null, '', location.pathname + location.search);
      }
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      isMountedRef.current = false;
      window.removeEventListener('popstate', handlePopState);
    };
  }, [enabled, navigate, location]);
};

export default usePreventNavigation;
