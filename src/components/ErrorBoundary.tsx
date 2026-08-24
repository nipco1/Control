/* ── مرز خطا: جلوگیری از سفید شدن کل صفحه در صورت خطای رندر یک نما ── */
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Icon } from "./icons";
import { Btn } from "./ui";
import { errorMessage } from "../lib/errors";

type Props = { children: ReactNode; label?: string; onReset?: () => void };
type State = { error: Error | null };

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[nipco/ui] خطای رندر در «${this.props.label || "برنامه"}»`, error, info.componentStack);
  }

  private reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="max-w-2xl mx-auto card p-8 text-center space-y-4">
        <Icon name="alert" size={40} className="text-nok mx-auto" />
        <h2 className="font-disp text-xl">خطای غیرمنتظره در نمایش این بخش</h2>
        <p className="text-sm text-mut leading-7">
          {this.props.label ? `بخش «${this.props.label}» بارگذاری نشد.` : "این بخش بارگذاری نشد."} جزئیات فنی در کنسول مرورگر ثبت شد.
        </p>
        <p className="text-xs text-nok" dir="ltr">{errorMessage(error)}</p>
        <Btn kind="primary" onClick={this.reset}>تلاش مجدد</Btn>
      </div>
    );
  }
}
