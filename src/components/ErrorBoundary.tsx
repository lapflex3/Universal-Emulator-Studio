import { Component, type ErrorInfo, type ReactNode } from 'react';
import { DEFAULT_REPAIR_SETTINGS } from '../data/catalog';
import { RecoveryOverlay } from './RecoveryOverlay';
import type { AutoRepairSettings, DiagnosticIncident, RecoveryPlan } from '../types';

interface Props {
  targetName: string;
  targetType: 'os' | 'game' | 'system';
  settings?: AutoRepairSettings;
  onIncident?: (incident: DiagnosticIncident) => void;
  children: ReactNode;
}

interface State {
  hasError: boolean;
  rawLog: string;
  resetKey: number;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    rawLog: '',
    resetKey: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      rawLog: `[BOUNDARY] ${error.name}: ${error.message}\n${error.stack?.split('\n').slice(0, 4).join('\n') || ''}`,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.setState({
      rawLog: `[BOUNDARY] ${error.name}: ${error.message}\n${info.componentStack?.trim().split('\n').slice(0, 4).join('\n') || ''}`,
    });
  }

  handleComplete = (_plan: RecoveryPlan, incident: DiagnosticIncident) => {
    this.props.onIncident?.(incident);
    this.setState((prev) => ({
      hasError: false,
      rawLog: '',
      resetKey: prev.resetKey + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="relative h-full w-full min-h-[360px] bg-slate-950">
          <RecoveryOverlay
            targetName={this.props.targetName}
            targetType={this.props.targetType}
            rawLog={this.state.rawLog}
            settings={this.props.settings || DEFAULT_REPAIR_SETTINGS}
            onComplete={this.handleComplete}
          />
        </div>
      );
    }
    return <div key={this.state.resetKey} className="h-full w-full">{this.props.children}</div>;
  }
}
