import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initMonitoring, rootErrorHandlers } from "./monitoring";
import { App } from "./ui/App";
import "./styles.css";

const monitoring = initMonitoring();
createRoot(document.getElementById("root")!, rootErrorHandlers(monitoring)).render(<StrictMode><App /></StrictMode>);
