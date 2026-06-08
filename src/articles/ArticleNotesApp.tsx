import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './utils/supabaseClient';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { Home } from './pages/Home';
import { ArticleView } from './pages/ArticleView';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Editor } from './pages/Editor';
import { Loader2 } from 'lucide-react';
import './articles.css'; // Load scoped stylesheet

export const ArticleNotesApp: React.FC = () => {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');

  useEffect(() => {
    // 1. Initialize theme
    const savedTheme = localStorage.getItem('theme') as 'light' | 'dark' | null;
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initialTheme = savedTheme || (systemPrefersDark ? 'dark' : 'light');
    setTheme(initialTheme);

    // 2. Safe check for supabase client
    if (!supabase) {
      setLoading(false);
      return;
    }

    // 3. Get initial session
    const getInitialSession = async () => {
      try {
        const { data: { session: initialSession } } = await supabase.auth.getSession();
        setSession(initialSession);
      } catch (error) {
        console.error('Error getting initial session:', error);
      } finally {
        setLoading(false);
      }
    };

    getInitialSession();

    // 4. Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const handleThemeChange = (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
  };

  if (loading) {
    return (
      <div 
        style={{ 
          display: 'flex', 
          flexDirection: 'column',
          alignItems: 'center', 
          justifyContent: 'center', 
          height: '100vh', 
          backgroundColor: '#0a0c14',
          color: '#f1f3f9',
          gap: '12px'
        }}
      >
        <Loader2 size={36} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
        <span style={{ fontSize: '0.95rem', opacity: 0.8 }}>载入系统中...</span>
      </div>
    );
  }

  return (
    <div className="article-notes-theme-wrapper" data-theme={theme}>
      <div className="app-wrapper">
        <Navbar session={session} currentTheme={theme} onThemeChange={handleThemeChange} />
        
        <main className="main-content">
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<Home />} />
            <Route path="/article/:slug" element={<ArticleView />} />
            <Route path="/login" element={<Login />} />

            {/* Admin Protected Routes */}
            <Route 
              path="/admin" 
              element={session ? <Dashboard /> : <Navigate to="/wz/login" replace />} 
            />
            <Route 
              path="/admin/new" 
              element={session ? <Editor /> : <Navigate to="/wz/login" replace />} 
            />
            <Route 
              path="/admin/edit/:id" 
              element={session ? <Editor /> : <Navigate to="/wz/login" replace />} 
            />

            {/* Catch All redirect to Home */}
            <Route path="*" element={<Navigate to="/wz" replace />} />
          </Routes>
        </main>

        <Footer />
      </div>
    </div>
  );
};

export default ArticleNotesApp;
