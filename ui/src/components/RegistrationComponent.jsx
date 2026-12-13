import React, { useState, useEffect, useRef } from 'react';
import axiosInstance from '../utils/AxiosInstance';
import toast from 'react-hot-toast';
import './registrationComponent.css';
import WebcamCapture from './WebcamCapture.jsx';
import { NavLink } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';

const RegistrationComponent = () => {
    const navigate = useNavigate();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [registrationNumber, setRegistrationNumber] = useState('');
    
    // NEW: Hierarchical department structure (cascade dropdowns)
    const [schoolId, setSchoolId] = useState("");
    const [facultyId, setFacultyId] = useState("");
    const [departmentId, setDepartmentId] = useState("");
    
    // Legacy field for backward compatibility
    const [departmentLegacy, setDepartmentLegacy] = useState("");
    
    // Cascade data from API
    const [schools, setSchools] = useState([]);
    const [faculties, setFaculties] = useState([]);
    const [departmentsList, setDepartmentsList] = useState([]);
    
    const [level, setLevel] = useState("");
    const [levels, setLevels] = useState(["100L", "200L", "300L", "400L", "500L", "600L", "Other"]);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);
    
    // ============================================
    // PASSPORT PHOTO: Dual Input Support
    // - Webcam capture (live camera)
    // - File input (upload from device)
    // ============================================
    const [passportFile, setPassportFile] = useState(null);
    const [passportPreviewUrl, setPassportPreviewUrl] = useState(null);
    const [useWebcam, setUseWebcam] = useState(false); // Toggle between webcam and file input
    const [registrationSuccess, setRegistrationSuccess] = useState(false);
    const webcamCaptureRef = useRef(null);

    const [showPassword, setShowPassword] = useState(false);

    const [isRegister, setIsResgister] = useState(true);

    const handleTogglePasswordVisibility = () => {
        setShowPassword(!showPassword);
    };

    // ============================================
    // FETCH CASCADE DATA ON MOUNT
    // ============================================
    useEffect(() => {
        fetchCascadeData();
    }, []);

    const fetchCascadeData = async () => {
        try {
            console.log('[REGISTRATION] Fetching cascade data from /api/admin/settings/schools/cascade');
            const { data } = await axiosInstance.get('/api/admin/settings/schools/cascade');
            console.log('[REGISTRATION] Cascade data received:', data);
            
            if (Array.isArray(data) && data.length > 0) {
                setSchools(data);
                
                // If there's only one school, auto-select it for convenience
                if (data.length === 1) {
                    const firstSchool = data[0];
                    setSchoolId(firstSchool.id);
                    const faculties = firstSchool.faculties || [];
                    setFaculties(faculties);
                    
                    if (faculties.length > 0) {
                        const firstFaculty = faculties[0];
                        setFacultyId(firstFaculty.id);
                        setDepartmentsList(firstFaculty.departments || []);
                    }
                }
            } else {
                console.warn('[REGISTRATION] No schools found in cascade data');
            }
        } catch (error) {
            console.error('Error fetching cascade data:', error);
            // Fallback: if API fails, keep the legacy dropdown working
            toast.error('Could not load school/faculty/department options. Please contact admin.');
        }
    };

    // Handle school change - fetch faculties for that school
    const handleSchoolChange = async (schoolIdValue) => {
        setSchoolId(schoolIdValue);
        setFacultyId("");
        setDepartmentId("");
        
        if (!schoolIdValue) {
            setFaculties([]);
            setDepartmentsList([]);
            return;
        }
        
        const selectedSchool = schools.find(s => s.id === schoolIdValue);
        if (selectedSchool) {
            setFaculties(selectedSchool.faculties || []);
            if ((selectedSchool.faculties || []).length > 0) {
                setFacultyId(selectedSchool.faculties[0].id);
                setDepartmentsList(selectedSchool.faculties[0].departments || []);
            } else {
                setDepartmentsList([]);
            }
        }
    };

    // Handle faculty change - fetch departments for that faculty
    const handleFacultyChange = async (facultyIdValue) => {
        setFacultyId(facultyIdValue);
        setDepartmentId("");
        
        if (!facultyIdValue) {
            setDepartmentsList([]);
            return;
        }
        
        const selectedFaculty = faculties.find(f => f.id === facultyIdValue);
        if (selectedFaculty) {
            setDepartmentsList(selectedFaculty.departments || []);
        }
    };

    // Handle department change
    const handleDepartmentChange = (deptId) => {
        setDepartmentId(deptId);
    };

    // ============================================
    // PASSPORT PHOTO HANDLERS
    // ============================================
    
    // Handle webcam capture - receives File and data URL from WebcamCapture component
    const handleWebcamCapture = (file, dataUrl) => {
        setPassportFile(file);
        setPassportPreviewUrl(dataUrl);
        toast.success('Photo captured successfully!');
    };

    // Handle file input change
    const handleFileInputChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            // Validate file type
            if (!file.type.startsWith('image/')) {
                toast.error('Please select an image file');
                return;
            }
            
            // Validate file size (max 5MB)
            if (file.size > 5 * 1024 * 1024) {
                toast.error('File too large. Maximum size is 5MB.');
                return;
            }
            
            setPassportFile(file);
            
            // Create preview URL
            const reader = new FileReader();
            reader.onloadend = () => {
                setPassportPreviewUrl(reader.result);
            };
            reader.readAsDataURL(file);
            
            toast.success('Photo uploaded successfully!');
        }
    };

    // Clear the passport photo
    const clearPassportPhoto = () => {
        setPassportFile(null);
        setPassportPreviewUrl(null);
    };

    // Toggle between webcam and file input
    const togglePhotoInputMethod = (useWebcamMode) => {
        setUseWebcam(useWebcamMode);
        clearPassportPhoto();
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            let data;
            
            // Always use FormData when passport photo is provided (webcam or file input)
            if (passportFile) {
                const formData = new FormData();
                formData.append('name', name);
                formData.append('email', email);
                formData.append('password', password);
                formData.append('registrationNumber', registrationNumber);
                formData.append('schoolId', schoolId || '');
                formData.append('facultyId', facultyId || '');
                formData.append('departmentId', departmentId || '');
                formData.append('department', departmentLegacy || '');
                formData.append('level', level || '');
                formData.append('passportPhoto', passportFile);

                // Match the working ImageUpload pattern — explicit Content-Type works fine with multer
                const response = await axiosInstance.post('/api/register', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
                data = response.data;
            } else {
                // Regular JSON submission (no passport photo)
                const response = await axiosInstance.post('/api/the-users', {
                    name,
                    email,
                    password,
                    registrationNumber,
                    schoolId: schoolId || null,
                    facultyId: facultyId || null,
                    departmentId: departmentId || null,
                    department: departmentLegacy || null,
                    level,
                });
                data = response.data;
            }

            if (data.Error || data.error) {
                const errorMsg = data.Error || data.error;
                setError(errorMsg);
                toast.error(errorMsg);
                setTimeout(() => {
                    setError(null);
                }, 6000);
            } else {
                setRegistrationSuccess(true);
                toast.success("Successfully registered");
            }
        } catch (error) {
            console.error('Registration error:', error);
            const errorMsg = error.response?.data?.Error || error.response?.data?.error || 'Failed to register. Please try again.';
            setError(errorMsg);
            toast.error(errorMsg);
        } finally {
            setLoading(false);
        }
    };


    const handleUpdate = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            // Get user ID from email address
            const { data: user } = await axiosInstance.get(`/api/get-the-users/by-email?email=${email}`);

            if (!user || !user.id) {
                toast.error("User not found");
                setError("User not found");
                setTimeout(()=>{ 
                    setError(null)
                }, 5000);
                return;
            }

            if(user.enableUpdate === false){
                toast.error(("Contact Server Admin to enable this operation"));
                setError("Contact Server Admin to enable this operation");
                setTimeout(()=>{
                    setError(null);
                }, 6000);
                return;

            }

            const userId = user.id;

            // Update the user with the supplied details
            const { data } = await axiosInstance.put(`/api/the-users/${userId}`, {
                name,
                email,
                password,
                registrationNumber,
                // NEW: Hierarchical fields (primary)
                schoolId: schoolId || null,
                facultyId: facultyId || null,
                departmentId: departmentId || null,
                // Legacy field for backward compatibility
                department: departmentLegacy || null,
                level,
                enableUpdate: false,
            });

            if (data.error) {
                setError(data.error);
                toast.error(data.error);
                setTimeout(() => {
                    setError(null);
                }, 6000);
            } else {
                toast.success('User updated successfully redirecting to Login Page');
                setTimeout(() => {
                    navigate('/');
                }, 6000);
            }

        } catch (error) {
            console.error(error);
            setError('Failed to update user');
        } finally {
            setLoading(false);
        }
    };

    return (
        < div >
            <h2 className='selectionMode'>
                <NavLink className="theNavLink1" onClick={() => setIsResgister(true)}>Register/</NavLink>
                <NavLink className="theNavLink2" onClick={() => setIsResgister(false)}>Update Details</NavLink>
            </h2>

            {
                isRegister ? (
                    <div>
                        {<h2>User Registration</h2>}

                        {
                            registrationSuccess ? (
                                <div className='sucessfulDivNotification'>
                                    <p>Registration successful!</p>
                                    <button className="registerAnother" onClick={() => setRegistrationSuccess(false)}>
                                        Register another user
                                    </button>
                                </div>
                            ) : (

                                <form className='registerForm' onSubmit={handleSubmit}>
                                    {error && <p>{error}</p>}

                                    <input className='registerInputes'
                                        type="text" placeholder='Enter Full name ... Eg. John Smith'
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                    />

                                    <input className='registerInputes'
                                        type="email" placeholder='Enter email'
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                    />

                                    <input className='registerInputes'
                                        type={showPassword ? 'text' : 'password'}
                                        placeholder="Enter password..."
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        onContextMenu={handleTogglePasswordVisibility} // for rightclick
                                    />

                                    <input className='registerInputes'
                                        type="text" placeholder='Enter Matriculation Number or Registration Number ...'
                                        value={registrationNumber}
                                        onChange={(e) => setRegistrationNumber(e.target.value)}
                                    />

                                    {/* School Dropdown */}
                                    <select className='selectOption' value={schoolId}
                                        onChange={(e) => handleSchoolChange(e.target.value)}>
                                        <option value="">Select School</option>
                                        {schools.map(school => (
                                            <option key={school.id} value={school.id}>{school.name}</option>
                                        ))}
                                    </select>

                                    {/* Faculty Dropdown */}
                                    <select className='selectOption' value={facultyId}
                                        onChange={(e) => handleFacultyChange(e.target.value)}
                                        disabled={!schoolId}>
                                        <option value="">Select Faculty</option>
                                        {faculties.map(faculty => (
                                            <option key={faculty.id} value={faculty.id}>{faculty.name}</option>
                                        ))}
                                    </select>

                                    {/* Department Dropdown */}
                                    <select className='selectOption' value={departmentId}
                                        onChange={(e) => handleDepartmentChange(e.target.value)}
                                        disabled={!facultyId}>
                                        <option value="">Select Department</option>
                                        {departmentsList.map(dept => (
                                            <option key={dept.id} value={dept.id}>{dept.name}</option>
                                        ))}
                                    </select>

                                    <select className='selectOption' value={level}
                                        onChange={e => setLevel(e.target.value)} >
                                        <option value="">Select Level</option>
                                        {levels.map((l) => (
                                            <option key={l} value={l}>{l}</option>
                                        ))}
                                    </select>

                                    {/* ============================================ */}
                                    {/* PASSPORT PHOTO UPLOAD - Dual Input Support   */}
                                    {/* ============================================ */}
                                    <div className="passportUploadSection">
                                        <h4>📷 Passport Photo (Optional)</h4>
                                        
                                        {/* Toggle between Webcam and File Upload */}
                                        <div className="photoInputToggle">
                                            <button
                                                type="button"
                                                className={`toggleBtn ${useWebcam ? 'active' : ''}`}
                                                onClick={() => togglePhotoInputMethod(true)}
                                            >
                                                📸 Webcam Capture
                                            </button>
                                            <button
                                                type="button"
                                                className={`toggleBtn ${!useWebcam ? 'active' : ''}`}
                                                onClick={() => togglePhotoInputMethod(false)}
                                            >
                                                📁 File Upload Toggle
                                            </button>
                                        </div>

                                        {/* Webcam Capture Option */}
                                        {useWebcam && (
                                            <div className="webcamOption">
                                                <WebcamCapture onCapture={handleWebcamCapture} />
                                            </div>
                                        )}

                                        {/* File Upload Option */}
                                        {!useWebcam && (
                                            <div className="fileUploadOption">
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleFileInputChange}
                                                    style={{ display: 'none' }}
                                                    id="passportInput"
                                                />
                                                <label htmlFor="passportInput" className="fileUploadLabel">
                                                    {passportFile ? `✅ ${passportFile.name}` : '📤 Click to Upload Photo'}
                                                </label>
                                            </div>
                                        )}

                                        {/* Preview and Clear */}
                                        {passportPreviewUrl && (
                                            <div className="photoPreviewContainer">
                                                <img 
                                                    src={passportPreviewUrl} 
                                                    alt="Passport preview" 
                                                    className="passportPreviewImg"
                                                />
                                                <button 
                                                    type="button"
                                                    className="clearPhotoBtn"
                                                    onClick={clearPassportPhoto}
                                                >
                                                    ✕ Remove Photo
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    <button className='registerBtn' type="submit" disabled={loading}>
                                        Register
                                    </button>
                                </form>
                            )
                        }
                    </div>) : (
                    <div>
                        {
                            <h2>Update Details</h2>
                        }
                        {
                            registrationSuccess ? (
                                <div className='sucessfulDivNotification'>
                                    <p>Update successful!</p>
                                    <button className="registerAnother" onClick={() => setRegistrationSuccess(false)}>
                                        Register another user
                                    </button>
                                </div>
                            ) : (

                                <form className='registerForm' onSubmit={handleUpdate}>
                                    {error && <p>{error}</p>}

                                    <input className='registerInputes'
                                        type="text" placeholder='Enter Full name ... Eg. John Smith'
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                    />

                                    <input className='registerInputes'
                                        type="email" placeholder='Enter email'
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                    />

                                    <input className='registerInputes'
                                        type={showPassword ? 'text' : 'password'}
                                        placeholder="Enter password..."
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        onContextMenu={handleTogglePasswordVisibility} // for rightclick
                                    />

                                    <input className='registerInputes'
                                        type="text" placeholder='Enter Matriculation Number or Registration Number ...'
                                        value={registrationNumber}
                                        onChange={(e) => setRegistrationNumber(e.target.value)}
                                    />

                                    {/* School Dropdown */}
                                    <select className='selectOption' value={schoolId}
                                        onChange={(e) => handleSchoolChange(e.target.value)}>
                                        <option value="">Select School</option>
                                        {schools.map(school => (
                                            <option key={school.id} value={school.id}>{school.name}</option>
                                        ))}
                                    </select>

                                    {/* Faculty Dropdown */}
                                    <select className='selectOption' value={facultyId}
                                        onChange={(e) => handleFacultyChange(e.target.value)}
                                        disabled={!schoolId}>
                                        <option value="">Select Faculty</option>
                                        {faculties.map(faculty => (
                                            <option key={faculty.id} value={faculty.id}>{faculty.name}</option>
                                        ))}
                                    </select>

                                    {/* Department Dropdown */}
                                    <select className='selectOption' value={departmentId}
                                        onChange={(e) => handleDepartmentChange(e.target.value)}
                                        disabled={!facultyId}>
                                        <option value="">Select Department</option>
                                        {departmentsList.map(dept => (
                                            <option key={dept.id} value={dept.id}>{dept.name}</option>
                                        ))}
                                    </select>

                                    <select className='selectOption' value={level}
                                        onChange={e => setLevel(e.target.value)} >
                                        <option value="">Select Level</option>
                                        {levels.map((l) => (
                                            <option key={l} value={l}>{l}</option>
                                        ))}
                                    </select>


                                      {/* ============================================ */}
                                    {/* PASSPORT PHOTO UPLOAD - Dual Input Support   */}
                                    {/* ============================================ */}
                                    <div className="passportUploadSection">
                                        <h4>📷 Passport Photo (Optional)</h4>
                                        
                                        {/* Toggle between Webcam and File Upload */}
                                        <div className="photoInputToggle">
                                            <button
                                                type="button"
                                                className={`toggleBtn ${useWebcam ? 'active' : ''}`}
                                                onClick={() => togglePhotoInputMethod(true)}
                                            >
                                                📸 Webcam Capture
                                            </button>
                                            <button
                                                type="button"
                                                className={`toggleBtn ${!useWebcam ? 'active' : ''}`}
                                                onClick={() => togglePhotoInputMethod(false)}
                                            >
                                                📁 File Upload Toggle
                                            </button>
                                        </div>

                                        {/* Webcam Capture Option */}
                                        {useWebcam && (
                                            <div className="webcamOption">
                                                <WebcamCapture onCapture={handleWebcamCapture} />
                                            </div>
                                        )}

                                        {/* File Upload Option */}
                                        {!useWebcam && (
                                            <div className="fileUploadOption">
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleFileInputChange}
                                                    style={{ display: 'none' }}
                                                    id="passportInput"
                                                />
                                                <label htmlFor="passportInput" className="fileUploadLabel">
                                                    {passportFile ? `✅ ${passportFile.name}` : '📤 Click to Upload Photo'}
                                                </label>
                                            </div>
                                        )}

                                        {/* Preview and Clear */}
                                        {passportPreviewUrl && (
                                            <div className="photoPreviewContainer">
                                                <img 
                                                    src={passportPreviewUrl} 
                                                    alt="Passport preview" 
                                                    className="passportPreviewImg"
                                                />
                                                <button 
                                                    type="button"
                                                    className="clearPhotoBtn"
                                                    onClick={clearPassportPhoto}
                                                >
                                                    ✕ Remove Photo
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    <button className='registerBtn' type="submit" disabled={loading}>
                                        Update Details
                                    </button>
                                </form>
                            )
                        }
                    </div>)
            }





        </div >
    );
}

export default RegistrationComponent;