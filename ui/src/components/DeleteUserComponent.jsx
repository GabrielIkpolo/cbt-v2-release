import React, { useState, useEffect } from 'react';
import axiosInstance from '../utils/AxiosInstance';
import "./deleteUserComponent.css";
import toast from 'react-hot-toast';

const DeleteUserComponent = () => {
    const [users, setUsers] = useState([]);
    const [searchEmail, setSearchEmail] = useState('');

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        try {
            const response = await axiosInstance.get('/api/the-users');
            const data = Array.isArray(response.data) ? response.data : [];
            setUsers(data);
        } catch (error) {
            console.error('Error fetching users:', error);
            toast.error('Failed to load users');
        }
    };

    const deleteUser = async (userId) => {
        try {
            if (!window.confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
                return;
            }
            await axiosInstance.delete(`/api/the-users/${userId}`);
            setUsers(prevUsers => prevUsers.filter(user => user.id !== userId));
            toast.success("User successfully deleted");
        } catch (error) {
            console.error('Error deleting user:', error);
            toast.error('Failed to delete user');
        }
    };

    const handleSearch = (event) => {
        setSearchEmail(event.target.value);
    };

    // Safety: ensure users is always an array
    const safeUsers = Array.isArray(users) ? users : [];
    
    const filteredUsers = safeUsers.filter(user =>
        user && user.email && user.email.toLowerCase().includes(searchEmail.toLowerCase())
    );

    return (
        <div className="deleteUserComponent">
            <h2>Delete Users</h2>
            <input
                type="text"
                placeholder="Search by email"
                value={searchEmail}
                onChange={handleSearch}
                className="searchBox"
            />
            <table>
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Registration Number</th>
                        <th>Department</th>
                        {/* <th>Role</th> */}
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    {filteredUsers.map(user => (
                        <tr key={user.id}>
                            <td>{user.name}</td>
                            <td>{user.email}</td>
                            <td>{user.registrationNumber}</td>
                            <td>{user.department}</td>
                            {/* <td>{user.role}</td> */}
                            <td>
                                <button
                                    onClick={() => deleteUser(user.id)}
                                    className="deleteButton"
                                >
                                    Delete
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

export default DeleteUserComponent;



// import React, { useState, useEffect } from 'react';
// import axiosInstance from '../utils/AxiosInstance';
// import "./deleteUserComponent.css";
// import toast from 'react-hot-toast';

// const DeleteUserComponent = () => {
//     const [users, setUsers] = useState([]);
//     const [searchEmail, setSearchEmail] = useState('');
//     const [page, setPage] = useState(1);
//     const [pageSize, setPageSize] = useState(100);
//     const [total, setTotal] = useState(0);

//     useEffect(() => {
//         fetchUsers();
//     }, [page, pageSize, searchEmail]);

//     const fetchUsers = async () => {
//         try {
//             const response = await axiosInstance.get('api/the-users', {
//                 params: { page, pageSize, search: searchEmail },
//             });
//             setUsers(response.data.data);
//             setTotal(response.data.total);
//         } catch (error) {
//             console.error('Error fetching users:', error);
//         }
//     };

//     const deleteUser = async (userId) => {
//         try {
//             await axiosInstance.delete(`api/the-users/${userId}`);
//             setUsers(users.filter(user => user.id !== userId));
//             toast.success("User Successfully deleted");
//         } catch (error) {
//             console.error('Error deleting user:', error);
//         }
//     };

//     const handleSearch = (event) => {
//         setSearchEmail(event.target.value);
//         setPage(1); // Reset to the first page when search changes
//     };

//     const handlePageChange = (newPage) => {
//         setPage(newPage);
//     };

//     const totalPages = Math.ceil(total / pageSize);

//     return (
//         <div className="deleteUserComponent">
//             <h2>Delete Users</h2>
//             <input
//                 type="text"
//                 placeholder="Search by email"
//                 value={searchEmail}
//                 onChange={handleSearch}
//                 className="searchBox"
//             />
//             <table>
//                 <thead>
//                     <tr>
//                         <th>Name</th>
//                         <th>Email</th>
//                         <th>Registration Number</th>
//                         <th>Department</th>
//                         <th>Action</th>
//                     </tr>
//                 </thead>
//                 <tbody>
//                     {users.map(user => (
//                         <tr key={user.id}>
//                             <td>{user.name}</td>
//                             <td>{user.email}</td>
//                             <td>{user.registrationNumber}</td>
//                             <td>{user.department}</td>
//                             <td>
//                                 <button
//                                     onClick={() => deleteUser(user.id)}
//                                     className="deleteButton"
//                                 >
//                                     Delete
//                                 </button>
//                             </td>
//                         </tr>
//                     ))}
//                 </tbody>
//             </table>
//             <div className="pagination">
//                 {Array.from({ length: totalPages }).map((_, index) => (
//                     <button
//                         key={index}
//                         onClick={() => handlePageChange(index + 1)}
//                         disabled={page === index + 1}
//                         className={page === index + 1 ? 'active' : ''}
//                     >
//                         {index + 1}
//                     </button>
//                 ))}
//             </div>
//         </div>
//     );
// };

// export default DeleteUserComponent;


