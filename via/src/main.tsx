import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/500.css'
import '@fontsource/alegreya-sans/700.css'
import './index.css'
import App from './App'
import { boot } from './lib/store'
import { startSync } from './lib/sync'

startSync()
void boot()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
