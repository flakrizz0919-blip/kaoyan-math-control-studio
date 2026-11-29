import { createRoot } from 'react-dom/client'
import 'katex/dist/katex.min.css'
import './ui/styles/theme.css'
import './styles/app.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<App />)
