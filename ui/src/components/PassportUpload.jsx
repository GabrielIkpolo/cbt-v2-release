import React, { useState } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import toast from 'react-hot-toast';
import defaultAvatar from '../assets/img/newPic.png';
import './passportUpload.css';

const PassportUpload = ({ userId, currentPhoto, onUploadComplete }) => {
    const [uploading, setUploading] = useState(false);
    // Build initial preview URL — use server path if photo exists, otherwise null
    const [previewUrl, setPreviewUrl] = useState(
        currentPhoto ? `/api/passports/${currentPhoto}` : null
    );

    /**
     * Handle file selection and upload
     */
    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        
        if (!file) return;

        // Validate file type
        const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
        if (!allowedTypes.includes(file.type)) {
            toast.error('Invalid file type. Please upload JPEG, PNG, GIF, or WebP.');
            return;
        }

        // Validate file size (max 5MB)
        const maxSize = 5 * 1024 * 1024; // 5MB
        if (file.size > maxSize) {
            toast.error('File too large. Maximum size is 5MB.');
            return;
        }

        // Show local preview immediately for responsiveness
        const reader = new FileReader();
        reader.onloadend = () => {
            setPreviewUrl(reader.result);
        };
        reader.readAsDataURL(file);

        setUploading(true);

        try {
            const formData = new FormData();
            formData.append('passportPhoto', file);
            formData.append('userId', userId);
            
            console.log('[PASSPORT UPLOAD] ===== START UPLOAD =====');
            console.log('[PASSPORT UPLOAD] userId:', userId);
            console.log('[PASSPORT UPLOAD] file name:', file.name);
            console.log('[PASSPORT UPLOAD] file type:', file.type);
            console.log('[PASSPORT UPLOAD] file size:', file.size);
            console.log('[PASSPORT UPLOAD] currentPhoto in DB:', currentPhoto);

            // Match the working ImageUpload pattern — explicit Content-Type works fine with multer
            const response = await axiosInstance.post('/api/passport/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            
            console.log('[PASSPORT UPLOAD] ===== SERVER RESPONSE =====');
            console.log('[PASSPORT UPLOAD] status:', response.status);
            console.log('[PASSPORT UPLOAD] data:', JSON.stringify(response.data));

            toast.success('Passport photo uploaded successfully!');
            
            // Notify parent to refresh user data (updates AuthContext + localStorage)
            if (onUploadComplete) {
                await onUploadComplete();
            }
        } catch (error) {
            console.error('[PASSPORT UPLOAD] ===== ERROR =====');
            console.error('[PASSPORT UPLOAD] error:', error.message);
            console.error('[PASSPORT UPLOAD] response:', error.response?.data);
            console.error('[PASSPORT UPLOAD] status:', error.response?.status);
            toast.error(error.response?.data?.error || 'Failed to upload passport photo');
            // Revert to server-side URL on failure
            setPreviewUrl(currentPhoto ? `/api/passports/${currentPhoto}` : null);
        } finally {
            setUploading(false);
        }
    };

    /**
     * Handle photo deletion
     */
    const handleDelete = async () => {
        if (!window.confirm('Are you sure you want to delete your passport photo?')) return;

        try {
            await axiosInstance.delete('/api/passport/delete', { data: { userId } });
            
            setPreviewUrl(null);
            toast.success('Passport photo deleted successfully');
            
            // Notify parent to refresh user data
            if (onUploadComplete) {
                await onUploadComplete();
            }
        } catch (error) {
            console.error('Error deleting passport:', error);
            toast.error('Failed to delete passport photo');
        }
    };

    /**
     * Handle image load error — fallback to default avatar
     */
    const handleImageError = () => {
        setPreviewUrl(defaultAvatar);
    };

    return (
        <div className="passportUploadContainer">
            <h3>📷 Passport Photo</h3>
            
            {/* Photo Preview */}
            <div className="photoPreview">
                {previewUrl ? (
                    <>
                        <img 
                            src={previewUrl} 
                            alt="Passport" 
                            className="passportImage"
                            loading="lazy"
                            onError={handleImageError}
                        />
                        <button 
                            className="deletePhotoBtn" 
                            onClick={handleDelete}
                            disabled={uploading}
                        >
                            🗑️ Delete Photo
                        </button>
                    </>
                ) : (
                    <div className="noPhoto">
                        <span>No photo uploaded</span>
                    </div>
                )}
            </div>

            {/* Upload Button */}
            <div className="uploadControls">
                <label className="uploadLabel">
                    {uploading ? '⏳ Uploading...' : '📤 Choose Photo'}
                    <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        disabled={uploading}
                        style={{ display: 'none' }}
                    />
                </label>
                
                {previewUrl && (
                    <span className="photoHint">
                        Max 5MB • JPEG, PNG, GIF, WebP
                    </span>
                )}
            </div>
        </div>
    );
};

export default PassportUpload;
