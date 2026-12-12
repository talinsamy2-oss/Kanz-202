import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'حدث خطأ غير متوقع في النظام.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#F7F6F2] text-[#121619] flex items-center justify-center p-6"
        >
          <div className="max-w-lg w-full bg-white border border-[#E2DFD7] rounded-xl p-8 space-y-4">
            <h1 className="text-xl font-bold text-[#121619]">
              تنبيه تقني في منصة كنز اليمن
            </h1>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              واجه النظام خطأً أثناء معالجة البيانات. يمكنك إعادة تحميل الصفحة أو
              التواصل مع فريق الدعم الفني عبر القنوات الرسمية للمنصة.
            </p>
            <pre className="text-xs bg-[#F7F6F2] border border-[#E2DFD7] p-3 rounded-lg overflow-auto text-left dir-ltr font-mono-num">
              {this.state.errorMessage}
            </pre>
            <button
              type="button"
              onClick={() => {
                if ('serviceWorker' in navigator) {
                  void navigator.serviceWorker.getRegistrations()
                    .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
                    .finally(() => window.location.reload());
                  return;
                }
                window.location.reload();
              }}
              className="px-5 py-2.5 bg-[#0E7C5B] text-white text-sm font-medium rounded-lg hover:bg-[#0B6449] transition-colors"
            >
              إعادة تحميل المنصة
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
