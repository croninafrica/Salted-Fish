# 咸鱼自助提货系统

一个基于 React、TypeScript、Vite 和 Supabase 的自助提货网站，适合虚拟商品、卡密、兑换码、下载链接等自动发货场景。

## 功能特点

- 用户输入提取码后自动领取卡密内容
- 管理员后台支持单条录入、批量导入、删除、搜索、筛选和 CSV 导出
- Supabase Auth 管理后台登录
- Supabase RLS 阻断匿名用户直接访问卡密表
- 数据库 RPC 原子提货，降低并发重复提取风险
- 业务请求参数和响应内容通过加密 RPC 通道传输，提高抓包阅读和简单重放难度
- 支持生成加密提货链接，隐藏 URL 中的明文提取码

## 技术栈

- React 19
- TypeScript
- Vite
- Supabase
- lucide-react

## 本地开发

安装依赖：

```bash
npm install
```

复制环境变量模板：

```bash
cp .env.example .env
```

配置 `.env`：

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_PAYLOAD_CRYPTO_SECRET=your-long-random-secret
```

启动开发服务器：

```bash
npm run dev
```

默认访问地址：

```text
http://127.0.0.1:3000/
```

后台入口：

```text
http://127.0.0.1:3000/#/admin
```

## Supabase 部署

1. 在 Supabase SQL Editor 中执行 `supabase_setup.sql`。
2. 设置数据库端加密密钥，值必须和前端 `.env` 中的 `VITE_PAYLOAD_CRYPTO_SECRET` 一致：

```sql
ALTER DATABASE postgres SET app.payload_crypto_secret = 'your-long-random-secret';
```

3. 在 Supabase Auth 中创建管理员账号，例如 `admin@saltedfish.com`。
4. 重新部署前端，确保环境变量已生效。

## 常用命令

```bash
npm run dev
npm run build
npm run lint
npm run preview
```

## 安全说明

加密 RPC 通道用于提高抓包分析和简单重放的成本，但浏览器端应用无法彻底隐藏前端密钥。生产环境仍应依赖 HTTPS、Supabase Auth、RLS、RPC 权限控制、强随机提取码和数据库端校验共同保障安全。
