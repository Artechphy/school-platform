import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyDesignTokens } from './specs';
import './styles/layers.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/primitives.css';
import './styles/layout.css';
import './styles/responsive.css';
import './styles/pages.css';
import { App } from './App';

applyDesignTokens();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
