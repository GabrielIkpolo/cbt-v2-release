import axios from 'axios';

//const baseUrl = import.meta.env.VITE_REACT_APP_API_BASE_URL; // no need for this

const getToken = () => {
  const token = localStorage.getItem('token');
  return (token && token !== 'null' && token !== 'undefined') ? token : '';
};

const axiosInstance = axios.create({
  baseURL: '/',
  headers: {
    'Content-Type': 'application/json',
    Authorization: getToken() ? `Bearer ${getToken()}` : '',
  },
});

// Request interceptor to ensure token is always fresh
axiosInstance.interceptors.request.use(
  (config) => {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle 401 errors
axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      console.error('Authentication expired or invalid. Please log in again.');
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default axiosInstance;
