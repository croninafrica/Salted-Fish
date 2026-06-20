import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { UserRedeemApp } from './UserRedeemApp';
import { ModalProvider } from './components/ModalContext';

export const App: React.FC = () => {
  return (
    <ModalProvider>
      <Router>
        <Routes>
          {/* User Redeem Application */}
          <Route path="/yh/*" element={<UserRedeemApp />} />

          {/* Redirect root to User Redeem */}
          <Route path="/" element={<Navigate to="/yh" replace />} />

          {/* Catch-all route to User Redeem */}
          <Route path="*" element={<Navigate to="/yh" replace />} />
        </Routes>
      </Router>
    </ModalProvider>
  );
};

export default App;
