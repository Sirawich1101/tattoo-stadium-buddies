import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { clearAppStorage } from '../lib/identity';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application render error:', error, info.componentStack);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleResetStorage = (): void => {
    clearAppStorage();
    window.location.assign('/');
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] stadium-bg flex items-center justify-center p-4 text-slate-100">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl bg-[#0E1729] border border-slate-700/80 shadow-2xl overflow-hidden"
        >
          {/* 5-tier concert wristband hairline */}
          <div className="grid grid-cols-5 h-[3px]" aria-hidden="true">
            <span className="bg-[#FCD36A]" />
            <span className="bg-[#7EC8E3]" />
            <span className="bg-[#F5A97F]" />
            <span className="bg-[#76C7A3]" />
            <span className="bg-[#D96B6B]" />
          </div>

          <div className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#FCD36A] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h1 className="font-display font-bold text-xl text-white">
                  หน้าเว็บเกิดข้อผิดพลาดชั่วคราว
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed">
                  ขออภัย ระบบไม่สามารถแสดงผลหน้านี้ได้ชั่วคราว ลองโหลดหน้าใหม่อีกครั้ง หรือล้างแคชบนเครื่องเพื่อเริ่มต้นใหม่
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FCD36A] text-[#0B1221] font-display font-bold text-sm hover:brightness-105 transition"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                โหลดหน้าใหม่
              </button>
              <button
                type="button"
                onClick={this.handleResetStorage}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 text-slate-200 font-medium text-sm transition"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                ล้างแคชและเริ่มใหม่
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
