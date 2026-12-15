import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/brintell.css';
import App from './App.js';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
