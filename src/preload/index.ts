import { contextBridge } from 'electron'

// Bề mặt API duy nhất cho renderer. Các hàm thật được thêm ở S05.
const api = {}

contextBridge.exposeInMainWorld('api', api)
