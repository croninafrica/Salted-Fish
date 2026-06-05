import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import { cloudflare } from "@cloudflare/vite-plugin";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cloudflare()],
  server: {
    // 强制使用 IPv4 本地环回地址，避开 Windows 下 IPv6 (::1) 的监听权限限制 (EACCES)
    host: '127.0.0.1',
    // 默认使用 3000 端口，避开默认 5173 端口可能存在的系统保留或进程占用
    port: 3000,
    // 如果 3000 端口被占用，自动递增寻找可用端口，而不会直接报错退出
    strictPort: false,
  }
})