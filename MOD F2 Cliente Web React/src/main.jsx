import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import ProtobombManual from './ProtobombManual.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ProtobombManual />
  </StrictMode>
)