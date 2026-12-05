import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n/index.js'
import App from './app/App.jsx'
import { useRealAuth } from './api/config.js'
import { warmUpApi } from './api/realAuth.js'
import { loadLandingPage } from './app/lazyPages.js'
import { hasSavedSession, removeStaticLanding } from './app/staticLanding.js'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/ibm-plex-sans-arabic/700.css'
import './styles/index.css'

// Wake the API while the page and the saved session load, not after.
if (useRealAuth) warmUpApi()
// Visitors usually arrive at /, where the landing page is shown to anyone not signed in.
if (window.location.pathname === '/') loadLandingPage()
// index.html carries a prerendered copy of the landing page (app/staticLanding.js). It is only
// for signed-out visitors at /; everyone else goes straight to the app.
if (window.location.pathname !== '/' || hasSavedSession()) removeStaticLanding()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
