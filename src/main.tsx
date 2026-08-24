import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import ErrorBoundary from "./components/ErrorBoundary";

const root = document.getElementById("root");
if (!root) throw new Error("عنصر #root در صفحه یافت نشد؛ سامانه بارگذاری نشد");

ReactDOM.createRoot(root).render(
  <ErrorBoundary label="سامانه کنترل روزانه">
    <App />
  </ErrorBoundary>
);
