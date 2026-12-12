import {Component, StrictMode, useEffect, type ErrorInfo, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './styles/academy-design-system.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{children: ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {hasError: false};

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  componentDidCatch(error: Error, _errorInfo: ErrorInfo) {
    console.error('Application rendering failed:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          style={{
            minHeight: '100vh',
            display: 'grid',
            placeContent: 'center',
            gap: 12,
            padding: 24,
            textAlign: 'center',
            background: '#f7f9fc',
            color: '#102033',
            fontFamily: 'Cairo, sans-serif',
          }}
        >
          <h1>تعذر تحميل الصفحة · Page could not be loaded</h1>
          <p>يرجى إعادة تحميل الصفحة. Please reload the page.</p>
          <button type="button" onClick={() => window.location.reload()}>
            إعادة المحاولة · Reload
          </button>
        </main>
      );
    }

    return this.props.children;
  }
}

function ApplicationRoot() {
  useEffect(() => {
    const root = document.getElementById('root');
    if (root) root.dataset.appMounted = 'true';
  }, []);

  return (
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('NABA Academy root element is missing');
}

createRoot(rootElement).render(
  <StrictMode>
    <ApplicationRoot />
  </StrictMode>,
);
