import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_PORTAL_API_URL || "/api",
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("portalToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const payload = error?.response?.data || {
      success: false,
      message: error?.message || "Network error",
    };
    return Promise.reject({
      status: error?.response?.status,
      ...payload,
    });
  }
);

export default api;
