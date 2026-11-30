import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import Harness from './dev/Harness';

const isDev = new URLSearchParams(location.search).has('dev');

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isDev ? <Harness /> : <App />}</StrictMode>,
);
