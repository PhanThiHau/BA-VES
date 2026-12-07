import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Đã xảy ra lỗi hiển thị không mong muốn.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("AppErrorBoundary caught runtime error:", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f7fa] p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#d9e4ec] bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-lg font-bold text-rose-600">
            !
          </div>
          <h2 className="text-base font-bold text-[#102a43]">Trang tạm thời gặp sự cố hiển thị</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#486581]">
            Hệ thống đã ghi nhận lỗi để tránh màn hình trắng. Bạn có thể tải lại trang hoặc quay về trang chủ.
          </p>
          {this.state.message ? (
            <p className="mt-3 rounded-lg bg-[#f8fafc] px-3 py-2 font-mono text-[11px] text-rose-700 break-words">
              {this.state.message}
            </p>
          ) : null}
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#102a43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1f4264]"
            >
              Tải lại trang
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = "/";
              }}
              className="rounded-lg border border-[#cbd5e1] bg-white px-4 py-2 text-xs font-semibold text-[#102a43] hover:bg-[#f8fafc]"
            >
              Về trang chủ
            </button>
          </div>
        </div>
      </div>
    );
  }
}
