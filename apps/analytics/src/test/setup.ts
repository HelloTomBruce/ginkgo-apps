import "@testing-library/jest-dom/vitest";

// jsdom 无 ResizeObserver：UiSpecRenderer/recharts 渲染链需要
// （基座 src/test/setup.ts 与 components 包同款 stub）
if (typeof globalThis.ResizeObserver === "undefined") {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
}
