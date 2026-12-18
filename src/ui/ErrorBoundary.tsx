// Catches render errors below it and shows `fallback` instead of a blank
// window. React only catches errors thrown while rendering; errors in event
// handlers and promises don't reach a boundary.
import { Component, type ErrorInfo, type ReactNode } from 'react'

export interface Crash {
  error: Error
  /** Where in the component tree it happened. */
  componentStack: string
  /** Renders the children again. */
  reset: () => void
}

interface Props {
  /** Which boundary caught it, for the log. */
  name: string
  fallback: (crash: Crash) => ReactNode
  children: ReactNode
}

interface State {
  error: Error | null
  componentStack: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, componentStack: '' }

  static getDerivedStateFromError(thrown: unknown): Partial<State> {
    return { error: thrown instanceof Error ? thrown : new Error(String(thrown)) }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.setState({ componentStack: info.componentStack ?? '' })
    console.error(`[${this.props.name}] crashed:`, error, info.componentStack)
  }

  reset = () => this.setState({ error: null, componentStack: '' })

  render() {
    const { error, componentStack } = this.state
    if (!error) return this.props.children
    return this.props.fallback({ error, componentStack, reset: this.reset })
  }
}
