import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BookAssembly } from "./BookAssembly";
import { ArtworkDetailController } from "./ui/ArtworkDetailController";
import { SpeakerControl } from "./ui/SpeakerControl";
import { installClosedShellTabProxy } from "./shellTabProxy";
import "./styles.css";
import "./assembly.css";
import "./assemblyCorrections.css";
import "./uiCompletion.css";
import "./fiveFixes.css";

const rootElement = document.getElementById("root")!;

createRoot(rootElement).render(
  <StrictMode>
    <BookAssembly />
    <ArtworkDetailController />
    <SpeakerControl src={null} />
  </StrictMode>,
);

installClosedShellTabProxy(rootElement);
