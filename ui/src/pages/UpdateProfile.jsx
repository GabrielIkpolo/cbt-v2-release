import React, { useState, useEffect, useContext } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import toast from 'react-hot-toast';
import PassportUpload from '../components/PassportUpload.jsx';
import { AuthContext } from '../utils/AuthContext.jsx';

const UpdateProfile = () => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const { setUser: setAuthUser } = useContext(AuthContext);

    useEffect(() => {
        fetchUserProfile();
    }, []);

    const fetchUserProfile = async () => {
        try {
            // Get current user from localStorage (stored by AuthContext as 'userData')
            const storedUser = JSON.parse(localStorage.getItem('userData') || '{}');
            
            if (!storedUser?.id) {
                toast.error('Please log in to update your profile');
                return;
            }

            const { data } = await axiosInstance.get(`/api/the-users/${storedUser.id}`);
            setUser(data);
        } catch (error) {
            console.error('Error fetching user profile:', error);
            toast.error('Failed to load profile');
        } finally {
            setLoading(false);
        }
    };

    /**
     * Refresh user data from server and update AuthContext + localStorage
     */
    const refreshUser = async () => {
        try {
            const storedUser = JSON.parse(localStorage.getItem('userData') || '{}');
            if (!storedUser?.id) return;

            console.log('[UPDATE PROFILE] ===== REFRESH USER =====');
            console.log('[UPDATE PROFILE] userId from localStorage:', storedUser.id);
            console.log('[UPDATE PROFILE] current user.passportPhoto:', storedUser.passportPhoto);
            
            const { data } = await axiosInstance.get(`/api/the-users/${storedUser.id}`);
            
            console.log('[UPDATE PROFILE] ===== SERVER RESPONSE =====');
            console.log('[UPDATE PROFILE] Full user object:', JSON.stringify(data, null, 2));
            console.log('[UPDATE PROFILE] passportPhoto field:', data.passportPhoto);
            
            setUser(data);
            // Update AuthContext and localStorage so all pages reflect the new data
            setAuthUser(data);
            localStorage.setItem('userData', JSON.stringify(data));
            console.log('[UPDATE PROFILE] ===== REFRESH COMPLETE =====');
            toast.success('Profile updated successfully!');
        } catch (error) {
            console.error('[UPDATE PROFILE] Error refreshing user:', error.message);
            console.error('[UPDATE PROFILE] Full error:', error);
            toast.error('Failed to refresh profile after upload');
        }
    };

    if (loading) {
        return <div className="loadingContainer">Loading...</div>;
    }

    if (!user) {
        return <div className="errorContainer">No user data found. Please log in again.</div>;
    }

    return (
        <div className="updateProfilePage">
            <h2>👤 Update Profile</h2>
            
            <div className="profileContent">
                {/* Passport Photo Section */}
                <PassportUpload 
                    userId={user.id}
                    currentPhoto={user.passportPhoto}
                    onUploadComplete={refreshUser}
                />

                {/* User Info Display */}
                <div className="userInfoSection">
                    <h3>📋 Your Information</h3>
                    <div className="infoGrid">
                        <div className="infoItem">
                            <strong>Name:</strong> {user.name}
                        </div>
                        <div className="infoItem">
                            <strong>Email:</strong> {user.email}
                        </div>
                        <div className="infoItem">
                            <strong>Registration Number:</strong> {user.registrationNumber || 'N/A'}
                        </div>
                        <div className="infoItem">
                            <strong>School:</strong> {user.school?.name || 'Not assigned'}
                        </div>
                        <div className="infoItem">
                            <strong>Faculty:</strong> {user.faculty?.name || 'Not assigned'}
                        </div>
                        <div className="infoItem">
                            <strong>Department:</strong> {user.department?.name || 'Not assigned'}
                        </div>
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="profileActions">
                    <button 
                        className="backBtn"
                        onClick={() => window.history.back()}
                    >
                        ← Back
                    </button>
                </div>
            </div>
        </div>
    );
};

export default UpdateProfile;
