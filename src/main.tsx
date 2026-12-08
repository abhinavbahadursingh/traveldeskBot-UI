import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/global.css';
import './styles/dark.css';
import './styles/motion.css';
import './styles/policy.css';
import { startMotion } from './lib/motion';

startMotion();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
