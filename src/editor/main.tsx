import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { EditorApp } from "./EditorApp";
import "./editor.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Editor root element is missing");

createRoot(rootElement).render(
  <StrictMode>
    <EditorApp />
  </StrictMode>,
);
