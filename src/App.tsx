import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { PortalPage } from './PortalPage';
import { UserRedeemApp } from './UserRedeemApp';
import { ArticleNotesApp } from './articles/ArticleNotesApp';
import { ModalProvider } from './components/ModalContext';

export const App: React.FC = () => {
  return (
    <ModalProvider>
      <Router>
        <Routes>
          {/* Portal landing page */}
          <Route path="/" element={<PortalPage />} />

          {/* User Redeem Application */}
          <Route path="/yh/*" element={<UserRedeemApp />} />

          {/* Article Notes Application */}
          <Route path="/wz/*" element={<ArticleNotesApp />} />

          {/* Catch-all route to Portal */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </ModalProvider>
  );
};

export default App;
