// Last-resort render guard: a component crash shows a recoverable notice
// instead of a blank page.
import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("Court of Bluffs crashed while rendering", error, info.componentStack);
  }

  private reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash" role="alert">
        <div className="overlay-card">
          <p className="eyebrow eyebrow--crimson">The masquerade stumbled</p>
          <h2>Something broke at the table</h2>
          <p className="muted">The view hit an unexpected error. Your replays are untouched.</p>
          <pre className="mono crash__detail">{error.message}</pre>
          <div className="crash__actions">
            <button type="button" className="btn btn--brass" onClick={this.reset}>
              Try again
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
