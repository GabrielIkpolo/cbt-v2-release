import React, { useState, useRef, useEffect } from 'react';
import './webcamCapture.css';

const WebcamCapture = ({ onCapture }) => {
    const [stream, setStream] = useState(null);
    const [error, setError] = useState(null);
    const [capturedImage, setCapturedImage] = useState(null);
    const [isCameraActive, setIsCameraActive] = useState(false);
    const [facingMode, setFacingMode] = useState('user'); // 'user' for front camera, 'environment' for back
    
    const videoRef = useRef(null);
    const canvasRef = useRef(null);

    // Start the webcam
    const startCamera = async () => {
        try {
            setError(null);
            
            const constraints = {
                video: {
                    facingMode: facingMode,
                    width: { ideal: 640 },
                    height: { ideal: 640 }
                },
                audio: false
            };

            const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
            setStream(mediaStream);
            setIsCameraActive(true);
            
            if (videoRef.current) {
                videoRef.current.srcObject = mediaStream;
            }
        } catch (err) {
            console.error('Error accessing webcam:', err);
            setError(getCameraErrorMessage(err));
        }
    };

    // Stop the webcam completely
    const stopCamera = () => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            setStream(null);
            setIsCameraActive(false);
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    };

    // Capture the photo from webcam
    const capturePhoto = () => {
        if (!videoRef.current || !canvasRef.current) return;

        const video = videoRef.current;
        const canvas = canvasRef.current;
        
        // Set canvas dimensions to match video
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        const ctx = canvas.getContext('2d');
        
        // Mirror the image for front camera (selfie mode)
        if (facingMode === 'user') {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
        }
        
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        // Convert to blob and file
        canvas.toBlob((blob) => {
            if (blob) {
                const file = new File([blob], `passport_${Date.now()}.jpg`, { type: 'image/jpeg' });
                
                // Get data URL for preview
                const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
                
                setCapturedImage(dataUrl);
                
                // Stop the camera after capture
                stopCamera();
                
                // Notify parent component
                onCapture?.(file, dataUrl);
            }
        }, 'image/jpeg', 0.85);
    };

    // Retake the photo - restart camera
    const retakePhoto = () => {
        setCapturedImage(null);
        startCamera();
    };

    // Switch between front and back camera
    const switchCamera = () => {
        const newMode = facingMode === 'user' ? 'environment' : 'user';
        setFacingMode(newMode);
        
        if (stream) {
            stopCamera();
            setTimeout(() => startCamera(), 300);
        }
    };

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            stopCamera();
        };
    }, []);

    // Auto-start camera on mount
    useEffect(() => {
        startCamera();
    }, []);

    // Helper: Get user-friendly error message
    const getCameraErrorMessage = (err) => {
        if (err.name === 'NotAllowedError') {
            return 'Camera access denied. Please allow camera permissions and try again.';
        } else if (err.name === 'NotFoundError') {
            return 'No camera found on this device.';
        } else if (err.name === 'NotReadableError') {
            return 'Camera is in use by another application. Please close other apps using the camera.';
        }
        return `Unable to access camera: ${err.message}`;
    };

    return (
        <div className="webcam-capture-container">
            {/* Camera View / Captured Image */}
            <div className="webcam-viewport">
                {!capturedImage ? (
                    <>
                        {isCameraActive && !error ? (
                            <>
                                <video 
                                    ref={videoRef}
                                    autoPlay 
                                    playsInline
                                    muted
                                    className="webcam-video"
                                />
                                
                                {/* Guide overlay for proper positioning */}
                                <div className="face-guide">
                                    <div className="face-oval"></div>
                                    <p className="guide-text">Position your face within the oval</p>
                                </div>
                            </>
                        ) : (
                            !error && (
                                <div className="camera-loading">
                                    <p>Starting camera...</p>
                                </div>
                            )
                        )}
                    </>
                ) : (
                    <img 
                        src={capturedImage} 
                        alt="Captured passport photo" 
                        className="captured-preview"
                    />
                )}
            </div>

            {/* Error Display */}
            {error && (
                <div className="camera-error">
                    <p>{error}</p>
                    <button onClick={startCamera} className="retry-btn">Retry</button>
                </div>
            )}

            {/* Controls */}
            <div className="webcam-controls">
                {!capturedImage ? (
                    <>
                        {isCameraActive && !error && (
                            <>
                                <button 
                                    onClick={capturePhoto} 
                                    className="capture-btn"
                                    title="Take Photo"
                                >
                                    📷 Take Photo
                                </button>
                                
                                <button 
                                    onClick={switchCamera} 
                                    className="switch-btn"
                                    title="Switch Camera"
                                >
                                    🔄 Switch Camera
                                </button>
                            </>
                        )}
                    </>
                ) : (
                    <>
                        <button 
                            onClick={retakePhoto} 
                            className="retake-btn"
                        >
                            📷 Retake Photo
                        </button>
                        
                        {onCapture && (
                            <span className="capture-success">✓ Photo captured!</span>
                        )}
                    </>
                )}
            </div>

            {/* Hidden canvas for capturing */}
            <canvas ref={canvasRef} style={{ display: 'none' }} />
        </div>
    );
};

export default WebcamCapture;
