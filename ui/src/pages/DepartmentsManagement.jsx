import React, { useState, useEffect } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import toast from 'react-hot-toast';
import './adminSettings.css';

const DepartmentsManagement = () => {
    const [departments, setDepartments] = useState([]);
    const [faculties, setFaculties] = useState([]);
    const [departmentForm, setDepartmentForm] = useState({ name: '', code: '', facultyId: '' });
    const [editingDepartmentId, setEditingDepartmentId] = useState(null);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            await Promise.all([
                fetchDepartments(),
                fetchFaculties()
            ]);
        } catch (error) {
            console.error('Error fetching data:', error);
            toast.error('Failed to load data');
        }
    };

    const fetchDepartments = async () => {
        try {
            const { data } = await axiosInstance.get('/api/admin/settings/departments');
            setDepartments(data);
        } catch (error) {
            console.error('Error fetching departments:', error);
            toast.error('Failed to load departments');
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

    return (
        <div className="admin-settings">
            <h2>🏛️ Manage Departments</h2>
            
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
};

export default DepartmentsManagement;
