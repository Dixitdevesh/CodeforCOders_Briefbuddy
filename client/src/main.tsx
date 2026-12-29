import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import './index.css';
import { App } from './App';
import { ProjectsProvider } from './store/ProjectsContext';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <ProjectsProvider>
          <App />
        </ProjectsProvider>
      </MotionConfig>
    </BrowserRouter>
  </StrictMode>,
);
