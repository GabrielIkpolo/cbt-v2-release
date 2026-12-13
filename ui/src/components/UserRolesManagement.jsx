import { useState, useEffect } from 'react';
import axiosInstance from '../utils/AxiosInstance.jsx';
import './userRolesManagement.css';
import toast from 'react-hot-toast';

const UserRolesManagement = () => {
    const [users, setUsers] = useState([]);
    const [filteredUsers, setFilteredUsers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('ALL');

    // Fetch all users on mount
    useEffect(() => {
        fetchUsers();
    }, []);

    // Filter users when search or role filter changes
    useEffect(() => {
        let filtered = [...users];

        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(user => 
                user.name?.toLowerCase().includes(query) ||
                user.email?.toLowerCase().includes(query) ||
                user.registrationNumber?.toLowerCase().includes(query)
            );
        }

        if (roleFilter !== 'ALL') {
            filtered = filtered.filter(user => user.role === roleFilter);
        }

        setFilteredUsers(filtered);
    }, [users, searchQuery, roleFilter]);

    const fetchUsers = async () => {
        setIsLoading(true);
        try {
            const { data } = await axiosInstance.get('/api/admin/user-roles/users');
            setUsers(data);
        } catch (error) {
            console.error('Error fetching users:', error);
            toast.error('Failed to load users');
        } finally {
            setIsLoading(false);
        }
    };

    const handleRoleChange = async (userId, newRole) => {
        try {
            const { data } = await axiosInstance.put('/api/admin/user-roles/user-role', {
                userId,
                role: newRole
            });

            // Update local state
            setUsers(prevUsers => 
                prevUsers.map(user => 
                    user.id === userId ? { ...user, role: newRole } : user
                )
            );

            toast.success(data.message || 'User role updated successfully');
        } catch (error) {
            console.error('Error updating role:', error);
            toast.error(error.response?.data?.error || 'Failed to update user role');
        }
    };

    const getRoleBadgeClass = (role) => {
        switch (role) {
            case 'ADMIN': return 'badge-admin';
            case 'LECTURER': return 'badge-lecturer';
            default: return 'badge-student';
        }
    };

    return (
        <div className="userRolesContainer">
            <h2>👥 User Role Management</h2>
            <p className="subtitle">Change user roles from Student to Lecturer or Admin</p>

            {/* Filters */}
            <div className="filtersSection">
                <div className="searchBoxWrapper">
                    <input
                        type="text"
                        placeholder="🔍 Search by name, email, or registration number..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="searchInput"
                    />
                </div>

                <div className="roleFilterWrapper">
                    <select 
                        value={roleFilter} 
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className="filterSelect"
                    >
                        <option value="ALL">All Roles</option>
                        <option value="STUDENT">Students Only</option>
                        <option value="LECTURER">Lecturers Only</option>
                        <option value="ADMIN">Admins Only</option>
                    </select>
                </div>

                <div className="statsSummary">
                    <span className="statItem">
                        Total: <strong>{users.length}</strong>
                    </span>
                    <span className="statItem">
                        Showing: <strong>{filteredUsers.length}</strong>
                    </span>
                </div>
            </div>

            {/* Users Table */}
            {isLoading ? (
                <div className="loadingState">Loading users...</div>
            ) : filteredUsers.length === 0 ? (
                <div className="noResults">No users found matching your criteria.</div>
            ) : (
                <div className="tableContainer">
                    <table className="rolesTable">
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Name</th>
                                <th>Email</th>
                                <th>Reg. No.</th>
                                <th>School/Faculty/Dept</th>
                                <th>Current Role</th>
                                <th>Change Role</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredUsers.map((user, index) => (
                                <tr key={user.id} className={index % 2 === 0 ? 'evenRow' : 'oddRow'}>
                                    <td>{index + 1}</td>
                                    <td className="nameCell">{user.name || 'N/A'}</td>
                                    <td className="emailCell">{user.email || 'N/A'}</td>
                                    <td>{user.registrationNumber || '—'}</td>
                                    <td className="hierarchyCell">
                                        {user.school?.name ? (
                                            <>
                                                <span className="schoolName">{user.school.name}</span>
                                                {user.faculty?.name && <span className="separator">/</span>}
                                                {user.faculty?.name && <span>{user.faculty.name}</span>}
                                                {user.department?.name && (
                                                    <>
                                                        <span className="separator">/</span>
                                                        <span>{user.department.name}</span>
                                                    </>
                                                )}
                                            </>
                                        ) : (
                                            '—'
                                        )}
                                    </td>
                                    <td>
                                        <span className={`roleBadge ${getRoleBadgeClass(user.role)}`}>
                                            {user.role === 'ADMIN' && '👑 '}
                                            {user.role === 'LECTURER' && '🎓 '}
                                            {user.role}
                                        </span>
                                    </td>
                                    <td>
                                        <select
                                            value={user.role}
                                            onChange={(e) => handleRoleChange(user.id, e.target.value)}
                                            className="roleSelect"
                                        >
                                            <option value="STUDENT">Student</option>
                                            <option value="LECTURER">Lecturer</option>
                                            <option value="ADMIN">Admin</option>
                                        </select>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default UserRolesManagement;
