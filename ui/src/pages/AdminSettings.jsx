import React, { useState, useEffect } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import toast from 'react-hot-toast';
import './adminSettings.css';

const AdminSettings = () => {
    const [activeTab, setActiveTab] = useState('schools'); // schools | faculties | departments
    
    // Schools state
    const [schools, setSchools] = useState([]);
    const [schoolForm, setSchoolForm] = useState({ name: '', code: '' });
    const [editingSchoolId, setEditingSchoolId] = useState(null);
    
    // Faculties state
    const [faculties, setFaculties] = useState([]);
    const [facultyForm, setFacultyForm] = useState({ name: '', code: '', schoolId: '' });
    const [editingFacultyId, setEditingFacultyId] = useState(null);
    
    // Departments state
    const [departments, setDepartments] = useState([]);
    const [departmentForm, setDepartmentForm] = useState({ name: '', code: '', facultyId: '' });
    const [editingDepartmentId, setEditingDepartmentId] = useState(null);

    // ============================================
    // FETCH DATA ON MOUNT AND TAB CHANGE
    // ============================================

    useEffect(() => {
        fetchData();
    }, [activeTab]);

    const fetchData = async () => {
        try {
            switch (activeTab) {
                case 'schools':
                    await fetchSchools();
                    break;
                case 'faculties':
                    await fetchFaculties();
                    break;
                case 'departments':
                    await fetchDepartments();
                    break;
                default:
                    break;
            }
        } catch (error) {
            console.error('Error fetching data:', error);
            toast.error('Failed to load data');
        }
    };

    // ============================================
    // SCHOOLS CRUD
    // ============================================

    const fetchSchools = async () => {
        try {
            const { data } = await axiosInstance.get('/api/admin/settings/schools');
            setSchools(data);
        } catch (error) {
            console.error('Error fetching schools:', error);
            toast.error('Failed to load schools');
        }
    };

    const handleSchoolSubmit = async (e) => {
        e.preventDefault();
        try {
            if (editingSchoolId) {
                await axiosInstance.put(`/api/admin/settings/schools/${editingSchoolId}`, schoolForm);
                toast.success('School updated successfully');
            } else {
                await axiosInstance.post('/api/admin/settings/schools', schoolForm);
                toast.success('School created successfully');
            }
            setSchoolForm({ name: '', code: '' });
            setEditingSchoolId(null);
            fetchSchools();
        } catch (error) {
            toast.error(error.response?.data?.error || 'Failed to save school');
        }
    };

    const handleEditSchool = (school) => {
        setSchoolForm({ name: school.name, code: school.code });
        setEditingSchoolId(school.id);
    };

    const handleDeleteSchool = async (id) => {
        if (!window.confirm('Are you sure? This will also delete all faculties and departments in this school.')) return;
        try {
            await axiosInstance.delete(`/api/admin/settings/schools/${id}`);
            toast.success('School deleted successfully');
            fetchSchools();
        } catch (error) {
            toast.error(error.response?.data?.error || 'Failed to delete school');
        }
    };

    // ============================================
    // FACULTIES CRUD
    // ============================================

    const fetchFaculties = async () => {
        try {
            const { data } = await axiosInstance.get('/api/admin/settings/faculties');
            setFaculties(data);
        } catch (error) {
            console.error('Error fetching faculties:', error);
            toast.error('Failed to load faculties');
        }
    };

    const handleFacultySubmit = async (e) => {
        e.preventDefault();
        try {
            if (editingFacultyId) {
                await axiosInstance.put(`/api/admin/settings/faculties/${editingFacultyId}`, facultyForm);
                toast.success('Faculty updated successfully');
            } else {
                await axiosInstance.post('/api/admin/settings/faculties', facultyForm);
                toast.success('Faculty created successfully');
            }
            setFacultyForm({ name: '', code: '', schoolId: '' });
            setEditingFacultyId(null);
            fetchFaculties();
        } catch (error) {
            toast.error(error.response?.data?.error || 'Failed to save faculty');
        }
    };

    const handleEditFaculty = (faculty) => {
        setFacultyForm({ name: faculty.name, code: faculty.code, schoolId: faculty.schoolId });
        setEditingFacultyId(faculty.id);
    };

    const handleDeleteFaculty = async (id) => {
        if (!window.confirm('Are you sure? This will also delete all departments in this faculty.')) return;
        try {
            await axiosInstance.delete(`/api/admin/settings/faculties/${id}`);
            toast.success('Faculty deleted successfully');
            fetchFaculties();
        } catch (error) {
            toast.error(error.response?.data?.error || 'Failed to delete faculty');
        }
    };

    // ============================================
    // DEPARTMENTS CRUD
    // ============================================

    const fetchDepartments = async () => {
        try {
            const { data } = await axiosInstance.get('/api/admin/settings/departments');
            setDepartments(data);
        } catch (error) {
            console.error('Error fetching departments:', error);
            toast.error('Failed to load departments');
        }
    };

    const handleDepartmentSubmit = async (e) => {
        e.preventDefault();
        try {
            if (editingDepartmentId) {
                await axiosInstance.put(`/api/admin/settings/departments/${editingDepartmentId}`, departmentForm);
                toast.success('Department updated successfully');
            } else {
                await axiosInstance.post('/api/admin/settings/departments', departmentForm);
                toast.success('Department created successfully');
            }
            setDepartmentForm({ name: '', code: '', facultyId: '' });
            setEditingDepartmentId(null);
            fetchDepartments();
        } catch (error) {
            toast.error(error.response?.data?.error || 'Failed to save department');
        }
    };

    const handleEditDepartment = (dept) => {
        setDepartmentForm({ name: dept.name, code: dept.code, facultyId: dept.facultyId });
        setEditingDepartmentId(dept.id);
    };

    const handleDeleteDepartment = async (id) => {
        if (!window.confirm('Are you sure?')) return;
        try {
            await axiosInstance.delete(`/api/admin/settings/departments/${id}`);
            toast.success('Department deleted successfully');
            fetchDepartments();
        } catch (error) {
            toast.error(error.response?.data?.error || 'Failed to delete department');
        }
    };

    // ============================================
    // RENDER HELPERS
    // ============================================

    const renderSchools = () => (
        <div className="settings-section">
            <h3>🏫 Schools</h3>
            
            {/* School Form */}
            <form onSubmit={handleSchoolSubmit} className="settings-form">
                <input 
                    type="text" 
                    placeholder="School Name" 
                    value={schoolForm.name}
                    onChange={(e) => setSchoolForm({...schoolForm, name: e.target.value})}
                    required
                />
                <input 
                    type="text" 
                    placeholder="Code (e.g., FET)" 
                    value={schoolForm.code}
                    onChange={(e) => setSchoolForm({...schoolForm, code: e.target.value.toUpperCase()})}
                    required
                />
                <button type="submit">
                    {editingSchoolId ? 'Update School' : 'Add School'}
                </button>
                {editingSchoolId && (
                    <button type="button" onClick={() => { setEditingSchoolId(null); setSchoolForm({ name: '', code: '' }); }}>
                        Cancel
                    </button>
                )}
            </form>

            {/* Schools Table */}
            <table className="settings-table">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Code</th>
                        <th>Faculties</th>
                        <th>Users</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {schools.map(school => (
                        <tr key={school.id}>
                            <td>{school.name}</td>
                            <td><span className="code-badge">{school.code}</span></td>
                            <td>{school.faculties?.length || 0}</td>
                            <td>{school._count?.users || 0}</td>
                            <td className="actions">
                                <button onClick={() => handleEditSchool(school)} className="btn-edit">✏️</button>
                                <button onClick={() => handleDeleteSchool(school.id)} className="btn-delete">🗑️</button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const renderFaculties = () => (
        <div className="settings-section">
            <h3>📚 Faculties</h3>
            
            {/* Faculty Form */}
            <form onSubmit={handleFacultySubmit} className="settings-form">
                <input 
                    type="text" 
                    placeholder="Faculty Name" 
                    value={facultyForm.name}
                    onChange={(e) => setFacultyForm({...facultyForm, name: e.target.value})}
                    required
                />
                <input 
                    type="text" 
                    placeholder="Code (e.g., ENG)" 
                    value={facultyForm.code}
                    onChange={(e) => setFacultyForm({...facultyForm, code: e.target.value.toUpperCase()})}
                    required
                />
                <select 
                    value={facultyForm.schoolId}
                    onChange={(e) => setFacultyForm({...facultyForm, schoolId: e.target.value})}
                    required
                >
                    <option value="">Select School</option>
                    {schools.map(school => (
                        <option key={school.id} value={school.id}>{school.name}</option>
                    ))}
                </select>
                <button type="submit">
                    {editingFacultyId ? 'Update Faculty' : 'Add Faculty'}
                </button>
                {editingFacultyId && (
                    <button type="button" onClick={() => { setEditingFacultyId(null); setFacultyForm({ name: '', code: '', schoolId: '' }); }}>
                        Cancel
                    </button>
                )}
            </form>

            {/* Faculties Table */}
            <table className="settings-table">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Code</th>
                        <th>School</th>
                        <th>Departments</th>
                        <th>Users</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {faculties.map(faculty => (
                        <tr key={faculty.id}>
                            <td>{faculty.name}</td>
                            <td><span className="code-badge">{faculty.code}</span></td>
                            <td>{faculty.school?.name || 'N/A'}</td>
                            <td>{faculty.departments?.length || 0}</td>
                            <td>{faculty._count?.users || 0}</td>
                            <td className="actions">
                                <button onClick={() => handleEditFaculty(faculty)} className="btn-edit">✏️</button>
                                <button onClick={() => handleDeleteFaculty(faculty.id)} className="btn-delete">🗑️</button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const renderDepartments = () => (
        <div className="settings-section">
            <h3>🎓 Departments</h3>
            
            {/* Department Form */}
            <form onSubmit={handleDepartmentSubmit} className="settings-form">
                <input 
                    type="text" 
                    placeholder="Department Name" 
                    value={departmentForm.name}
                    onChange={(e) => setDepartmentForm({...departmentForm, name: e.target.value})}
                    required
                />
                <input 
                    type="text" 
                    placeholder="Code (e.g., CS)" 
                    value={departmentForm.code}
                    onChange={(e) => setDepartmentForm({...departmentForm, code: e.target.value.toUpperCase()})}
                    required
                />
                <select 
                    value={departmentForm.facultyId}
                    onChange={(e) => setDepartmentForm({...departmentForm, facultyId: e.target.value})}
                    required
                >
                    <option value="">Select Faculty</option>
                    {faculties.map(faculty => (
                        <option key={faculty.id} value={faculty.id}>{faculty.name}</option>
                    ))}
                </select>
                <button type="submit">
                    {editingDepartmentId ? 'Update Department' : 'Add Department'}
                </button>
                {editingDepartmentId && (
                    <button type="button" onClick={() => { setEditingDepartmentId(null); setDepartmentForm({ name: '', code: '', facultyId: '' }); }}>
                        Cancel
                    </button>
                )}
            </form>

            {/* Departments Table */}
            <table className="settings-table">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Code</th>
                        <th>Faculty</th>
                        <th>School</th>
                        <th>Users</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {departments.map(dept => (
                        <tr key={dept.id}>
                            <td>{dept.name}</td>
                            <td><span className="code-badge">{dept.code}</span></td>
                            <td>{dept.faculty?.name || 'N/A'}</td>
                            <td>{dept.faculty?.school?.name || 'N/A'}</td>
                            <td>{dept._count?.users || 0}</td>
                            <td className="actions">
                                <button onClick={() => handleEditDepartment(dept)} className="btn-edit">✏️</button>
                                <button onClick={() => handleDeleteDepartment(dept.id)} className="btn-delete">🗑️</button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    return (
        <div className="admin-settings">
            <h2>Manage Departments & Faculties</h2>
            
            {/* Tab Navigation */}
            <div className="settings-tabs">
                <button 
                    className={`tab-btn ${activeTab === 'schools' ? 'active' : ''}`}
                    onClick={() => setActiveTab('schools')}
                >
                    🏫 Schools ({schools.length})
                </button>
                <button 
                    className={`tab-btn ${activeTab === 'faculties' ? 'active' : ''}`}
                    onClick={() => setActiveTab('faculties')}
                >
                    📚 Faculties ({faculties.length})
                </button>
                <button 
                    className={`tab-btn ${activeTab === 'departments' ? 'active' : ''}`}
                    onClick={() => setActiveTab('departments')}
                >
                    🎓 Departments ({departments.length})
                </button>
            </div>

            {/* Tab Content */}
            {activeTab === 'schools' && renderSchools()}
            {activeTab === 'faculties' && renderFaculties()}
            {activeTab === 'departments' && renderDepartments()}
        </div>
    );
};

export default AdminSettings;
