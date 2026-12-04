import { Component, type ReactNode } from 'react';

export class LimiteEscena extends Component<
  { children: ReactNode; alternativa: ReactNode; alFallar?: () => void },
  { error: boolean }
> {
  state = { error: false };

  static getDerivedStateFromError() {
    return { error: true };
  }

  componentDidCatch() {
    this.props.alFallar?.();
  }

  render() {
    return this.state.error ? this.props.alternativa : this.props.children;
  }
}
