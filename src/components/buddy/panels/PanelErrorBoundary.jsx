import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

/**
 * 单个工作台面板的兜底边界：
 * 模型结果里偶尔会混入异常字段，不能让一个坏引用把整个搭子空间渲染成白屏。
 */
export default class PanelErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("[panel] render error:", error?.message || error, info?.componentStack || "");
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-8 text-center">
        <AlertCircle className="mx-auto h-6 w-6 text-amber-600" />
        <p className="mt-2 text-[13px] font-medium text-stone-800">
          {this.props.title || "这个工作台"}刚刚遇到一个显示问题
        </p>
        <p className="mx-auto mt-1 max-w-sm text-[10px] leading-relaxed text-stone-500">
          你的论文和工作稿都已自动保存，不会丢失。可以重新打开面板继续；如果仍然异常，再刷新页面。
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="inline-flex items-center gap-1 rounded-full bg-[#384877] px-3 py-1.5 text-[10px] font-medium text-white"
          >
            <RefreshCw className="h-3 w-3" /> 重新打开
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-[10px] text-stone-600"
          >
            刷新页面
          </button>
        </div>
      </section>
    );
  }
}
