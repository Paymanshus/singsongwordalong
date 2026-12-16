import '@fontsource-variable/inter/index.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { finishSignIn } from './sources/spotify/auth'

// Finish any Spotify sign-in before the app looks for tokens.
void finishSignIn().then((signInError) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App signInError={signInError} />
    </StrictMode>,
  )
})
