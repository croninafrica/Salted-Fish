import React, { useState, useEffect } from 'react';
import { UserRedeem } from './components/UserRedeem';
import { AdminLogin } from './components/AdminLogin';
import { AdminDashboard } from './components/AdminDashboard';
import { supabase } from './utils/supabase';
import { Fish, Home } from 'lucide-react';

export const App: React.FC = () => {
  // 视图状态：'user' (用户端) | 'admin' (管理端)
  const [view, setView] = useState<'user' | 'admin'>('user');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

  // 1. 基于 URL Hash 的极简前端路由系统
  const handleRouting = () => {
    const hash = window.location.hash;
    const params = new URLSearchParams(window.location.search);
    
    // 如果 Hash 为 #/admin，或者参数包含 page=admin，则进入管理后台
    if (hash === '#/admin' || params.get('page') === 'admin') {
      setView('admin');
    } else {
      setView('user');
    }
  };

  // 监听路由变化
  useEffect(() => {
    // 初始化路由检查
    handleRouting();

    // 监听 hash 变化
    window.addEventListener('hashchange', handleRouting);
    return () => {
      window.removeEventListener('hashchange', handleRouting);
    };
  }, []);

  // 🔐 智能会话管理：初始化加载时，安全校验 Supabase 的 JWT 会话
  // 如果会话有效，自动保持登录，无需管理员每次刷新页面都重新输入密码
  useEffect(() => {
    const checkUserSession = async () => {
      if (supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data?.session) {
            setIsAdminAuthenticated(true);
            sessionStorage.setItem('isAdminAuthenticated', 'true');
          } else {
            setIsAdminAuthenticated(false);
            sessionStorage.removeItem('isAdminAuthenticated');
          }
        } catch (e) {
          console.error('Session verification error:', e);
        }
      }
    };
    checkUserSession();
  }, []);

  const handleLoginSuccess = () => {
    setIsAdminAuthenticated(true);
  };

  // 🔐 安全退出处理：调用 Supabase 销毁当前客户端会话及加密 JWT
  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    sessionStorage.removeItem('isAdminAuthenticated');
    setIsAdminAuthenticated(false);
    // 退出后跳转回首页 Hash
    window.location.hash = '#/';
  };

  return (
    <div className="app-container">
      {/* 顶部公共导航头：针对用户端与管理端进行彻底的界面隔离 */}
      <header>
        <div className="logo-section">
          <Fish size={24} className="logo-icon" />
          <span>{view === 'admin' ? '咸鱼后台管理系统' : '咸鱼自助提货'}</span>
        </div>

        <nav className="nav-links">
          {view === 'admin' ? (
            /* 管理端界面：只显示返回首页按钮 */
            <button 
              onClick={() => { window.location.hash = '#/'; }} 
              className="nav-btn"
            >
              <Home size={16} /> 返回提货大厅
            </button>
          ) : (
            /* 用户端界面：完全隐藏后台管理切换按钮，确保买家提货时的界面干净、安全 */
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
              24小时自动发货
            </div>
          )}
        </nav>
      </header>

      {/* 主展示区 */}
      <main style={{ flex: 1, display: 'flex', alignItems: 'flex-start', justifyItems: 'center', width: '100%' }}>
        {view === 'user' && <UserRedeem />}
        
        {view === 'admin' && (
          isAdminAuthenticated ? (
            <AdminDashboard onLogout={handleLogout} />
          ) : (
            <AdminLogin onLoginSuccess={handleLoginSuccess} />
          )
        )}
      </main>

      {/* 公共页脚 */}
      <footer>
        <p>
          &copy; {new Date().getFullYear()} 咸鱼自助提货系统. All rights reserved.
          {/* 这里隐藏管理后台链接，或者仅保留版权说明。管理员直接通过在网址后加 #/admin 即可进入 */}
        </p>
      </footer>
    </div>
  );
};

export default App;
