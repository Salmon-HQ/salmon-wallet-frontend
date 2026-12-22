import '../../polyfills/node';

import ReactDOM from 'react-dom/client';
import '../../assets/fonts.css';

// Initialize i18n configuration - must be imported before App
import '../../i18n/config';
import App from './App';
import { AppProviders } from '../../AppProviders';

import { startExtensionRuntime } from '../../start';

startExtensionRuntime();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <AppProviders>
    <App />
  </AppProviders>
);
