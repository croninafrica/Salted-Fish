import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sun, Moon, LogOut, LayoutDashboard, Feather, Home } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';

interface NavbarProps {
  session: any;
  currentTheme: 'light' | 'dark';
  onThemeChange: (theme: 'light' | 'dark') => void;
}

export const Navbar: React.FC<NavbarProps> = ({ session, currentTheme, onThemeChange }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const toggleTheme = () => {
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    onThemeChange(newTheme);
    localStorage.setItem('theme', newTheme);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/wz');
  };

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="navbar-header glass-panel">
      <div className="container navbar-container">
        <Link to="/wz" className="navbar-logo">
          Article Notes
        </Link>

        <nav className="navbar-menu">
          {session && (
            <>
              <Link 
                to="/wz/admin" 
                className={`navbar-item ${isActive('/wz/admin') ? 'active' : ''}`}
                title="控制台"
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <LayoutDashboard size={16} />
                  控制台
                </span>
              </Link>
              <Link 
                to="/wz/admin/new" 
                className={`navbar-item ${isActive('/wz/admin/new') ? 'active' : ''}`}
                title="写文章"
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Feather size={16} />
                  写文章
                </span>
              </Link>
              <button 
                onClick={handleLogout} 
                className="navbar-item" 
                style={{ background: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                title="退出登录"
              >
                <LogOut size={16} />
                退出
              </button>
            </>
          )}

          <button 
            onClick={toggleTheme} 
            className="theme-toggle-btn"
            aria-label="Toggle Theme"
            title="切换主题"
          >
            {currentTheme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>

          <Link 
            to="/" 
            className="theme-toggle-btn" 
            title="返回空间首页"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Home size={18} />
          </Link>
        </nav>
      </div>
    </header>
  );
};
