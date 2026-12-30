import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado de renderização.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Superball MT ErrorBoundary:', error, info);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: '#07180f',
            color: '#f4f0e2',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            padding: 24,
            textAlign: 'center',
          }}
        >
          <h2 className="font-display" style={{ fontSize: 28, color: '#e8b84b' }}>
            {this.props.fallbackTitle || 'Algo deu errado no campo!'}
          </h2>
          <p style={{ fontSize: 13, color: '#aeb9ad', maxWidth: 420 }}>
            {this.props.fallbackMessage || this.state.errorMessage}
          </p>
          {this.props.fallbackMessage && this.state.errorMessage && (
            <p style={{ fontSize: 11, color: '#94a3b8', maxWidth: 420, wordBreak: 'break-word' }}>
              Detalhe: {this.state.errorMessage}
            </p>
          )}
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="ui-pill ui-pill-primary" onClick={this.handleRetry}>
              Tentar Novamente
            </button>
            <button
              type="button"
              className="ui-pill"
              onClick={() => window.location.reload()}
            >
              Recarregar Jogo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
