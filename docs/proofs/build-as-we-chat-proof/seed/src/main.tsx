import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { reports } from './reports';
import { ReportsPage } from './ReportsPage';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ReportsPage reports={reports} />
  </StrictMode>,
);
