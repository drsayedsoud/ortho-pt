import React from 'react'
import ReactDOM from 'react-dom/client'
import '../src/index.css'
import LockProsth from '../src/LockProsth'
import ProsthScreen from '../src/ProsthScreen'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LockProsth>
      <ProsthScreen />
    </LockProsth>
  </React.StrictMode>,
)
