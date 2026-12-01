import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const ToastContext = createContext(() => {});
const ConfirmContext = createContext(() => Promise.resolve(false));

function ConfirmDialog({ options, onAnswer }) {
  const okRef = useRef(null);
  useEffect(() => {
    okRef.current?.focus();
    const onKey = (ev) => ev.key === 'Escape' && onAnswer(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onAnswer]);
  return (
    <>
      <div className="modal-backdrop show" style={{ zIndex: 1090 }} onClick={() => onAnswer(false)} />
      <div className="modal d-block" style={{ zIndex: 1095 }} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={() => onAnswer(false)}>
        <div className="modal-dialog modal-dialog-centered" onClick={(ev) => ev.stopPropagation()}>
          <div className="modal-content">
            <div className="modal-body p-4">
              <h2 className="h5" id="confirm-title">{options.title}</h2>
              {options.message && <p className="text-muted mb-0">{options.message}</p>}
            </div>
            <div className="modal-footer border-0 pt-0">
              <button type="button" className="btn btn-outline-secondary" onClick={() => onAnswer(false)}>Cancel</button>
              <button type="button" ref={okRef} className={`btn btn-${options.danger === false ? 'primary' : 'danger'}`} onClick={() => onAnswer(true)}>{options.confirmLabel || 'Confirm'}</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const confirm = useCallback((options) => new Promise((resolve) => setDialog({ options, resolve })), []);
  const answer = useCallback((ok) => setDialog((d) => { d?.resolve(ok); return null; }), []);
  const push = useCallback((message, variant = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, variant }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      <ConfirmContext.Provider value={confirm}>
      {children}
      {dialog && <ConfirmDialog options={dialog.options} onAnswer={answer} />}
      <div className="toast-container position-fixed bottom-0 end-0 p-3" style={{ zIndex: 1100 }}>
        {toasts.map((t) => (
          <div key={t.id} className={`toast show align-items-center text-bg-${t.variant} border-0 mb-2`} role="status">
            <div className="d-flex">
              <div className="toast-body">{t.message}</div>
              <button
                type="button"
                className="btn-close btn-close-white me-2 m-auto"
                aria-label="Close"
                onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}
              />
            </div>
          </div>
        ))}
      </div>
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
export const useConfirm = () => useContext(ConfirmContext);
