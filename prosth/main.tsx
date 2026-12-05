import React from 'react'
import ReactDOM from 'react-dom/client'
import '../src/index.css'
import Lock from '../src/Lock'
import ProsthScreen from '../src/ProsthScreen'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Lock>
      <ProsthScreen />
    </Lock>
  </React.StrictMode>,
)
