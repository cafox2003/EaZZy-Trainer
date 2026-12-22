import { createRoot } from "react-dom/client";
import "./style.css";
import { App } from "./App";
import { localStorageBackend } from "./storage";

createRoot(document.getElementById("root")!).render(<App storage={localStorageBackend} />);
