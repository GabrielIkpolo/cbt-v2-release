import React, { useState, useEffect } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import toast from 'react-hot-toast';
import './adminSettings.css';

const SchoolsManagement = () => {
    const [schools, setSchools] = useState([]);
    const [schoolForm, setSchoolForm] = useState({ name: '', code: '' });
    const [editingSchoolId, setEditingSchoolId] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        fetchSchools();
    }, []);

    const fetchSchools = async () => {
        try {
            setIsLoading(true);
            const { data } = await axiosInstance.get('/api/admin/settings/schools');
            setSchools(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Error fetching schools:', error);
            toast.error('Failed to load schools');
            setSchools([]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSchoolSubmit = async (e) => {
        e.preventDefault();
        try {
            if (!schoolForm.name || !schoolForm.code) {
                toast.error('Name and code are required');
                return;
            }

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

    const handleCancelEdit = () => {
        setSchoolForm({ name: '', code: '' });
        setEditingSchoolId(null);
    };

    return (
        <div className="admin-settings">
            <h2>🏫 Manage Schools</h2>
            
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
                    placeholder="Code (e.g., SCH01)" 
                    value={schoolForm.code}
                    onChange={(e) => setSchoolForm({...schoolForm, code: e.target.value.toUpperCase()})}
                    required
                />
                <button type="submit">
                    {editingSchoolId ? 'Update School' : 'Add School'}
                </button>
                {editingSchoolId && (
                    <button type="button" onClick={handleCancelEdit}>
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
                    {isLoading ? (
                        <tr><td colSpan="5">Loading schools...</td></tr>
                    ) : schools.length === 0 ? (
                        <tr><td colSpan="5">No schools found. Create your first school above.</td></tr>
                    ) : (
                        schools.map((school) => (
                            <tr key={school.id}>
                                <td>{school.name}</td>
                                <td><span className="code-badge">{school.code}</span></td>
                                <td>{school._count?.faculties || 0}</td>
                                <td>{school._count?.users || 0}</td>
                                <td className="actions">
                                    <button onClick={() => handleEditSchool(school)} className="btn-edit">✏️</button>
                                    <button onClick={() => handleDeleteSchool(school.id)} className="btn-delete">🗑️</button>
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
};

export default SchoolsManagement;
