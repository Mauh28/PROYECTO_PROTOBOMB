import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import ProtobombManual from './components/ProtobombManual.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ProtobombManual />
  </StrictMode>
)

/*
import MyApp from './components/MyApp.jsx'
import MyTimer from './components/MyTimer.jsx'
import MyData from './components/MyData.jsx'
import MyImprovedData from './components/MyImprovedData.jsx'
import MyTable from './components/MyTable.jsx'
    <MyTable />
    <MyApp />
    <MyData />
    <MyImprovedData />
    <MyTimer /> 
*/