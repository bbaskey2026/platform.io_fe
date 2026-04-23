import axios from "axios";

const API = "http://localhost:5000";

export const getDevices = () => axios.get(`${API}/api/devices`);
export const addDevice = (d) => axios.post(`${API}/api/devices`, d);

export const toggleDevice = (id) =>
  axios.patch(`${API}/api/devices/${id}/toggle`);

export const getUsage = () => axios.get(`${API}/api/usage`);
export const addUsage = (u) => axios.post(`${API}/api/usage`, u);

export const getOptimization = () =>
  axios.get(`${API}/api/optimization`);

export const getPrediction = () =>
  axios.get(`${API}/api/prediction`);
export const addIoTDevice = (device) =>
  axios.post(`${API}/api/devices", device`);


