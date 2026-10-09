// สร้าง axios instance ที่ใช้ในการยิง api
// มีการกำหนด baseUrl ไว้ด้านหน้าอยู่แล้ว เป็น api_url
// แล้ว export ไปใช้ในไฟล์อื่นในชื่อ "api" เมื่อในไฟล์นั้นมีการยิง api เกิดขึ้น
// VUE_APP_API_BASE_URL ถูกกำหนดไว้ใน frontend/.env (ในอนาคตเราต้องแยกออกเป็น development กับ production)

import axios from "axios";

const api = axios.create({
  baseURL: process.env.VUE_APP_API_BASE_URL,
  // withCredentials: true คือการตั้งค่าให้ส่ง cookies(มี token อยู่)อัตโนมัติเมื่อมีการยิง request
  withCredentials: true,
});

export default api;
