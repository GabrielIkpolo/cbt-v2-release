import React, { useState, useEffect } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import toast from 'react-hot-toast';
import './adminSettings.css';

const FacultiesManagement = () => {
    const [faculties, setFaculties] = useState([]);
    const [schools, setSchools] = useState([]);
    const [facultyForm, setFacultyForm] = useState({ name: '', code: '', schoolId: '' });
    const [editingFacultyId, setEditingFacultyId] = useState(null);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            await Promise.all([
                fetchFaculties(),
                fetchSchools()
            ]);
        } catch (error) {
            console.error('Error fetching data:', error);
            toast.error('Failed to load data');
        }
    };

    const fetchFaculties = async () => {
        try {
            const { data } = await axiosInstance.get('/api/admin/settings/faculties');
            setFaculties(data);
        } catch (error) {
            console.error('Error fetching faculties:', error);
            toast.error('Failed to load faculties');
        }
    };

    const fetchSchools = async () => {
        try {
            const { data } = await axiosInstance.get('/api/admin/settings/schools');
            setSchools(data);
        } catch (error) {
            console.error('Error fetching schools:', error);
            toast.error('Failed to load schools');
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

    return (
        <div className="admin-settings">
            <h2>🎓 Manage Faculties</h2>
            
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
};

export default FacultiesManagement;
