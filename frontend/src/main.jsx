import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./app/App";

import "./redesign.css";
import "./research-route.css";
import "./app/theme.css";
import "./stitch-workspace.css";
import "./advanced-workspace.css";
import "./workspace-typography.css";
import "./app/theme";

const root = createRoot(document.getElementById("root"));

root.render(<App />);
