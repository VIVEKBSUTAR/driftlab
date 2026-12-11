import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AccessGate } from './AccessGate';
import '@fontsource-variable/inter';
import './index.css';
import './light.css';
import { initializeTheme } from './ThemeToggle';
import { ErrorBoundary } from './ErrorBoundary';

initializeTheme();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary><AccessGate><App /></AccessGate></ErrorBoundary>
  </React.StrictMode>
);
