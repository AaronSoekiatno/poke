import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './App.css';
import './styles/types.css';
import './styles/picker.css';
import App from './App';

import { countError, monitorErrors } from './services/monitoring';

class AppBoundary extends React.Component<React.PropsWithChildren> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { void countError("render"); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="landing">
      <h1>Something went wrong.</h1>
      <p role="alert">Reload to try again. Changes that couldn’t be saved may be lost.</p>
      <button className="landing-button" onClick={() => location.reload()}>Reload</button>
    </main>;
  }
}

monitorErrors();
const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <React.StrictMode>
    <AppBoundary><App /></AppBoundary>
  </React.StrictMode>
);
