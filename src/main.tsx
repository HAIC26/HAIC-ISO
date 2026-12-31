import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AppProvider } from './context/app';
import { PrefsProvider } from './context/prefs';
import { configured } from './lib/firebase';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PrefsProvider>
      {configured ? (
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <AppProvider><App /></AppProvider>
        </BrowserRouter>
      ) : (
        <main className="mx-auto max-w-lg p-6">
          <div className="card space-y-2">
            <h1 className="text-lg font-semibold">ISO – chưa cấu hình / not configured</h1>
            <p className="text-sm text-muted">Thiếu biến môi trường VITE_FIREBASE_* hoặc VITE_WORKER_URL. Xem GITHUB_PAGES_DEPLOYMENT.md.</p>
          </div>
        </main>
      )}
    </PrefsProvider>
  </StrictMode>,
);
