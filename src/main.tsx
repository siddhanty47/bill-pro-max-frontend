import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { store } from './store';
import App from './App';
import { RotateCover } from './components/RotateCover';
import { WorkingPill } from './components/WorkingPill';
import { PwaNotices } from './components/pwa/PwaNotices';
import { ToastProvider } from './components/ui';
import './globals.css';
import './lib/zodMessages';
import { installAssistantDebug } from './utils/assistantDebug';
import { captureInstallPrompt } from './lib/installPromptStore';
import { openResetLink } from './lib/resetLink';

installAssistantDebug();
// Before render: Chrome may offer install on the login page, before the account menu exists.
captureInstallPrompt();
// Before the router: a reset email link must open its page, not the one it landed on.
openResetLink();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <ToastProvider
          pinned={
            <>
              <WorkingPill />
              <PwaNotices />
            </>
          }
        >
          <App />
          <RotateCover />
        </ToastProvider>
      </BrowserRouter>
    </Provider>
  </StrictMode>
);
