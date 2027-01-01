/// <reference types="vite/client" />
import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/theme.css';
import './styles/pantheon_ui.css';
import './styles/campaign.css';
import { App } from './App';
import { initPwaInstallListener } from './systems/pwaInstall';

initPwaInstallListener();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const base = import.meta.env.BASE_URL || '/';
    const swUrl = `${base}sw.js`;
    navigator.serviceWorker
      .register(swUrl, { scope: base })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {
        // Non-fatal: app runs normally if SW registration is blocked
      });
  });
}

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
