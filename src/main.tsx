import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/theme.css';
import './styles/base.css';
import './styles/app.css';
import './styles/board.css';

const container = document.getElementById('root');
if (!container) throw new Error('Не найден корневой элемент приложения');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
