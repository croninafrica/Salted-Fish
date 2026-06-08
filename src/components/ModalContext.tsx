import React, { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, Info } from 'lucide-react';

interface ModalOptions {
  type: 'alert' | 'confirm';
  title: string;
  message: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface ModalContextType {
  showAlert: (message: string, title?: string) => void;
  showConfirm: (message: string, onConfirm: () => void, title?: string) => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export const useModal = () => {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModal must be used within a ModalProvider');
  }
  return context;
};

export const ModalProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [modal, setModal] = useState<ModalOptions | null>(null);

  const showAlert = (message: string, title = '系统提示') => {
    setModal({
      type: 'alert',
      title,
      message,
    });
  };

  const showConfirm = (message: string, onConfirm: () => void, title = '操作确认') => {
    setModal({
      type: 'confirm',
      title,
      message,
      onConfirm,
    });
  };

  const handleConfirm = () => {
    if (modal?.onConfirm) {
      modal.onConfirm();
    }
    setModal(null);
  };

  const handleCancel = () => {
    if (modal?.onCancel) {
      modal.onCancel();
    }
    setModal(null);
  };

  return (
    <ModalContext.Provider value={{ showAlert, showConfirm }}>
      {children}
      {modal && (
        <div 
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(5, 8, 16, 0.65)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999,
          }}
        >
          <div 
            style={{
              width: '90%',
              maxWidth: '420px',
              padding: '24px 28px',
              borderRadius: '18px',
              backgroundColor: 'rgba(15, 23, 42, 0.9)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 0 30px rgba(0, 242, 254, 0.15)',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
              color: '#f8fafc',
              fontFamily: "'Outfit', 'Noto Sans SC', sans-serif"
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div 
                style={{ 
                  color: modal.type === 'confirm' ? '#f43f5e' : '#00f2fe',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                {modal.type === 'confirm' ? <AlertCircle size={22} /> : <Info size={22} />}
              </div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0, color: '#ffffff' }}>
                {modal.title}
              </h3>
            </div>

            {/* Message */}
            <div style={{ fontSize: '0.95rem', color: '#cbd5e1', lineHeight: '1.6', textAlign: 'left', whiteSpace: 'pre-wrap' }}>
              {modal.message}
            </div>

            {/* Buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              {modal.type === 'confirm' ? (
                <>
                  <button 
                    onClick={handleCancel}
                    style={{
                      background: 'rgba(255, 255, 255, 0.06)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      color: '#f8fafc',
                      padding: '8px 16px',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)'}
                  >
                    取消
                  </button>
                  <button 
                    onClick={handleConfirm}
                    style={{
                      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                      border: 'none',
                      color: 'white',
                      padding: '8px 16px',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      boxShadow: '0 4px 12px rgba(239, 68, 68, 0.25)'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.filter = 'brightness(1.1)'}
                    onMouseLeave={(e) => e.currentTarget.style.filter = 'none'}
                  >
                    确认执行
                  </button>
                </>
              ) : (
                <button 
                  onClick={handleConfirm}
                  style={{
                    background: 'linear-gradient(135deg, #00f2fe 0%, #4f46e5 100%)',
                    border: 'none',
                    color: '#080b11',
                    padding: '8px 24px',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    boxShadow: '0 4px 12px rgba(0, 242, 254, 0.25)'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.filter = 'brightness(1.1)'}
                  onMouseLeave={(e) => e.currentTarget.style.filter = 'none'}
                >
                  我知道了
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </ModalContext.Provider>
  );
};
