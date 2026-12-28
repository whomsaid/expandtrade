import { createRoot } from 'react-dom/client';
import { i18nReady, needsAsyncLocalePreload } from './i18n.js';
import App from './App.jsx';
import './index.css';

const root = createRoot(document.getElementById('root'));

if (needsAsyncLocalePreload) {
  i18nReady.finally(() => {
    root.render(<App />);
  });
} else {
  root.render(<App />);
}
