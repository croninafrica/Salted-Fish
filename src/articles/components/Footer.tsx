import React from 'react';

export const Footer: React.FC = () => {
  const currentYear = new Date().getFullYear();
  
  return (
    <footer className="app-footer">
      <div className="container">
        <p>&copy; {currentYear} Article Notes. All rights reserved.</p>
        <p style={{ marginTop: '6px', fontSize: '0.75rem', opacity: 0.8 }}>
          Designed with ❤️ for elegant reading and writing. Powered by Supabase & React.
        </p>
      </div>
    </footer>
  );
};
