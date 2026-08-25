import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  editorApi,
  type AnalyzeResult,
  type AuthoringIntent,
  type EditorApi,
  type EditorState,
  type EditArtworkInput,
  type ReorderInput,
  type SaveArtworkInput,
  type SaveBlankInput,
} from "./editorApi";
import type { BookLayoutEntry, YearSection } from "../book/bookModel";

export type { EditorApi } from "./editorApi";

export type ObjectUrlApi = {
  createObjectURL: (file: File) => string;
  revokeObjectURL: (url: string) => void;
};

const browserObjectUrlApi: ObjectUrlApi = {
  createObjectURL: (file) => URL.createObjectURL(file),
  revokeObjectURL: (url) => URL.revokeObjectURL(url),
};

type EditorStatus = "loading" | "ready" | "analyzing" | "saving" | "reordering";
type ArtworkLayout = SaveArtworkInput["layout"];
type InsertionKind = "section-end" | "before" | "after" | "left-of" | "right-of";

type ArtworkForm = {
  title: string;
  dateYear: string;
  dateMonth: string;
  dateDay: string;
  sectionYear: string;
  artworkId: string;
  destinationRelativePath: string;
  layout: ArtworkLayout;
  insertionKind: InsertionKind;
  insertionTarget: string;
};

type EditArtworkForm = {
  artworkId: string;
  title: string;
  dateYear: string;
  dateMonth: string;
  dateDay: string;
  sectionYear: string;
  destinationRelativePath: string;
  layout: ArtworkLayout | "";
};

type BlankForm = {
  sectionYear: string;
  layoutId: string;
  insertionKind: Exclude<InsertionKind, "left-of" | "right-of">;
  insertionTarget: string;
};

const emptyArtworkForm: ArtworkForm = {
  title: "",
  dateYear: "",
  dateMonth: "",
  dateDay: "",
  sectionYear: "",
  artworkId: "",
  destinationRelativePath: "",
  layout: "full",
  insertionKind: "section-end",
  insertionTarget: "",
};

const emptyEditArtworkForm: EditArtworkForm = {
  artworkId: "",
  title: "",
  dateYear: "",
  dateMonth: "",
  dateDay: "",
  sectionYear: "",
  destinationRelativePath: "",
  layout: "",
};

const emptyBlankForm: BlankForm = {
  sectionYear: "",
  layoutId: "blank-page",
  insertionKind: "section-end",
  insertionTarget: "",
};

export type EditorAppProps = {
  api?: EditorApi;
  objectUrlApi?: ObjectUrlApi;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function slugify(value: string): string {
  return value
    .replace(/\.[^.]+$/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "untitled-artwork";
}

type SourceImageExtension = ".png" | ".jpg" | ".jpeg" | ".webp";

function sourceImageExtension(fileName: string): SourceImageExtension | undefined {
  const extension = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase();
  if (extension === "png" || extension === "jpg" || extension === "jpeg" || extension === "webp") {
    return `.${extension}`;
  }
  return undefined;
}

function authoritativeImageExtension(format: AnalyzeResult["format"]): ".png" | ".jpg" | ".webp" {
  return format === "jpg" ? ".jpg" : `.${format}`;
}

function parseOptionalInteger(value: string, label: string): number | undefined {
  if (value.trim() === "") return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`${label} must be an integer`);
  return parsed;
}

function parseRequiredInteger(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`${label} must be an integer`);
  return parsed;
}

function layoutSupportsPairing(layout: ArtworkLayout): boolean {
  return layout === "full" || layout === "single";
}

function layoutSupportsSinglePage(layout: BookLayoutEntry["layout"]): boolean {
  return layout === "full" || layout === "single";
}

function makeIntent(
  kind: InsertionKind,
  target: string,
  sectionYear: number,
): AuthoringIntent {
  if (kind === "section-end") return { kind, sectionYear };
  if (kind === "before" || kind === "after") {
    if (!target) throw new Error("Choose a layout target");
    return { kind, layoutId: target, sectionYear };
  }
  if (!target) throw new Error("Choose a sibling layout");
  return { kind, siblingLayoutId: target, sectionYear };
}

function makeBlankIntent(
  kind: BlankForm["insertionKind"],
  target: string,
  sectionYear: number,
): SaveBlankInput["intent"] {
  if (kind === "section-end") return { kind, sectionYear };
  if (!target) throw new Error("Choose a layout target");
  return { kind, layoutId: target, sectionYear };
}

function displayDate(artwork: EditorState["artworks"][number]): string {
  const { year, month, day } = artwork.date;
  return [year, month, day].filter((part) => part !== undefined).join("-");
}

function layoutLabel(layout: BookLayoutEntry["layout"]): string {
  return layout === "blank" ? "Blank Page" : layout;
}

function artworkTitle(artwork: EditorState["artworks"][number] | undefined, artworkId: string): string {
  return artwork?.title || artworkId;
}

function initialYear(state: EditorState): string {
  return String(state.years[0]?.year ?? "");
}

function relativeArtworkPath(pageSrc: string | undefined): string {
  return pageSrc?.startsWith("/artworks/") ? pageSrc.slice("/artworks/".length) : pageSrc ?? "";
}

function suggestedYearPath(path: string, sectionYear: string): string {
  if (!sectionYear.trim()) return path;
  const segments = path.split("/");
  if (segments.length >= 2 && segments[0]) {
    segments[0] = sectionYear;
    return segments.join("/");
  }
  return path ? `${sectionYear}/${path}` : "";
}

function artworkOwners(
  state: EditorState | null,
  artworkId: string,
): Array<{ sectionYear: number; layout: BookLayoutEntry }> {
  return state?.years.flatMap((section) =>
    section.layouts.flatMap((layout) =>
      layout.items.some((item) => item.artworkId === artworkId)
        ? [{ sectionYear: section.year, layout }]
        : [],
    ),
  ) ?? [];
}

function editableLayoutForArtwork(state: EditorState | null, artworkId: string): ArtworkLayout | undefined {
  const owners = artworkOwners(state, artworkId);
  if (owners.length !== 1 || !isSimpleEditableLayout(owners[0].layout)) return undefined;
  return owners[0].layout.layout as ArtworkLayout;
}

function editFormFromArtwork(
  artwork: EditorState["artworks"][number],
  layout: ArtworkLayout | "",
): EditArtworkForm {
  return {
    artworkId: artwork.id,
    title: artwork.title ?? "",
    dateYear: String(artwork.date.year),
    dateMonth: artwork.date.month === undefined ? "" : String(artwork.date.month),
    dateDay: artwork.date.day === undefined ? "" : String(artwork.date.day),
    sectionYear: String(artwork.sectionYear ?? artwork.date.year),
    destinationRelativePath: relativeArtworkPath(artwork.pageSrc),
    layout,
  };
}

function isSimpleEditableLayout(layout: BookLayoutEntry | undefined): boolean {
  return Boolean(
    layout &&
    ["full", "single", "spread-full", "spread-margin"].includes(layout.layout) &&
    layout.items.length === 1,
  );
}

function isArtworkLayout(value: EditArtworkForm["layout"]): value is ArtworkLayout {
  return value === "full" || value === "single" || value === "spread-full" || value === "spread-margin";
}

export function EditorApp({ api = editorApi, objectUrlApi = browserObjectUrlApi }: EditorAppProps) {
  const [state, setState] = useState<EditorState | null>(null);
  const [status, setStatus] = useState<EditorStatus>("loading");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [artworkForm, setArtworkForm] = useState<ArtworkForm>(emptyArtworkForm);
  const [editArtworkForm, setEditArtworkForm] = useState<EditArtworkForm>(emptyEditArtworkForm);
  const [editPathTouched, setEditPathTouched] = useState(false);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [blankForm, setBlankForm] = useState<BlankForm>(emptyBlankForm);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const analysisRequestRef = useRef(0);
  const draggedLayoutRef = useRef<{ sectionYear: number; layoutId: string } | null>(null);

  const artworksById = useMemo(
    () => new Map((state?.artworks ?? []).map((artwork) => [artwork.id, artwork])),
    [state],
  );
  const currentYear = Number(artworkForm.sectionYear || state?.years[0]?.year);
  const currentSection = state?.years.find((section) => section.year === currentYear);
  const currentLayouts = currentSection?.layouts ?? [];
  const ordinaryTargets = currentLayouts;
  const pairingTargets = currentLayouts.filter((layout) => layoutSupportsSinglePage(layout.layout));
  const blankYear = Number(blankForm.sectionYear || state?.years[0]?.year);
  const blankSection = state?.years.find((section) => section.year === blankYear);
  const blankLayouts = blankSection?.layouts ?? [];
  const selectedEditArtwork = artworksById.get(editArtworkForm.artworkId);
  const editOwners = artworkOwners(state, editArtworkForm.artworkId);
  const editOwner = editOwners.length === 1 ? editOwners[0] : undefined;
  const editReadOnly = Boolean(selectedEditArtwork && (!editOwner || !isSimpleEditableLayout(editOwner.layout)));
  const busy = status === "analyzing" || status === "saving" || status === "reordering";

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    api.fetchEditorState()
      .then((nextState) => {
        if (cancelled) return;
        setState(nextState);
        const year = initialYear(nextState);
        setArtworkForm((previous) => ({
          ...previous,
          sectionYear: previous.sectionYear || year,
          dateYear: previous.dateYear || year,
        }));
        setBlankForm((previous) => ({ ...previous, sectionYear: previous.sectionYear || year }));
        const firstArtwork = nextState.artworks[0];
        if (firstArtwork) {
          setEditArtworkForm((previous) => previous.artworkId
            ? previous
            : editFormFromArtwork(firstArtwork, editableLayoutForArtwork(nextState, firstArtwork.id) ?? ""));
        }
        setStatus("ready");
      })
      .catch((loadError) => {
        if (cancelled) return;
        setError(errorMessage(loadError));
        setStatus("ready");
      });
    return () => { cancelled = true; };
  }, [api]);

  useEffect(() => () => {
    if (previewUrlRef.current) objectUrlApi.revokeObjectURL(previewUrlRef.current);
  }, [objectUrlApi]);

  useEffect(() => {
    if (!currentSection) return;
    const validTarget = currentLayouts.some((layout) => layout.id === artworkForm.insertionTarget);
    const validPairTarget = pairingTargets.some((layout) => layout.id === artworkForm.insertionTarget);
    const isPairing = artworkForm.insertionKind === "left-of" || artworkForm.insertionKind === "right-of";
    if ((isPairing && !validPairTarget) || (!isPairing && artworkForm.insertionKind !== "section-end" && !validTarget)) {
      setArtworkForm((previous) => ({
        ...previous,
        insertionTarget: (isPairing ? pairingTargets[0] : ordinaryTargets[0])?.id ?? "",
      }));
    }
  }, [currentSection, currentLayouts, pairingTargets, ordinaryTargets, artworkForm.insertionKind, artworkForm.insertionTarget]);

  useEffect(() => {
    if (!state) return;
    const validTarget = blankLayouts.some((layout) => layout.id === blankForm.insertionTarget);
    if (blankForm.insertionKind !== "section-end" && !validTarget) {
      setBlankForm((previous) => ({ ...previous, insertionTarget: blankLayouts[0]?.id ?? "" }));
    }
  }, [state, blankLayouts, blankForm.insertionKind, blankForm.insertionTarget]);

  function updateArtworkField(field: keyof ArtworkForm, value: string): void {
    setArtworkForm((previous) => ({ ...previous, [field]: value }));
  }

  function selectEditArtwork(artworkId: string): void {
    setDeleteConfirmationOpen(false);
    const artwork = artworksById.get(artworkId);
    if (!artwork) {
      setEditArtworkForm(emptyEditArtworkForm);
      setEditPathTouched(false);
      return;
    }
    setEditArtworkForm(editFormFromArtwork(artwork, editableLayoutForArtwork(state, artworkId) ?? ""));
    setEditPathTouched(false);
    setError("");
    setMessage("");
  }

  function updateEditField(field: keyof EditArtworkForm, value: string): void {
    if (field === "artworkId") {
      selectEditArtwork(value);
      return;
    }
    if (field === "destinationRelativePath") setEditPathTouched(true);
    setEditArtworkForm((previous) => ({ ...previous, [field]: value }));
  }

  function updateEditSectionYear(value: string): void {
    setEditArtworkForm((previous) => ({
      ...previous,
      sectionYear: value,
      destinationRelativePath: editPathTouched
        ? previous.destinationRelativePath
        : suggestedYearPath(previous.destinationRelativePath, value),
    }));
  }

  function updateBlankField(field: keyof BlankForm, value: string): void {
    setBlankForm((previous) => ({ ...previous, [field]: value }));
  }

  function revokePreview(): void {
    if (!previewUrlRef.current) return;
    objectUrlApi.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPreviewUrl(null);
  }

  function clearUpload(): void {
    analysisRequestRef.current += 1;
    revokePreview();
    setSelectedFile(null);
    setAnalysis(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleFile(file: File | undefined): Promise<void> {
    if (!file || busy) return;
    analysisRequestRef.current += 1;
    const requestId = analysisRequestRef.current;
    revokePreview();
    const nextPreviewUrl = objectUrlApi.createObjectURL(file);
    previewUrlRef.current = nextPreviewUrl;
    setPreviewUrl(nextPreviewUrl);
    setSelectedFile(file);
    setAnalysis(null);
    setError("");
    setMessage("");
    const suggestedId = slugify(file.name);
    const sourceExtension = sourceImageExtension(file.name);
    setArtworkForm((previous) => ({
      ...previous,
      artworkId: previous.artworkId || suggestedId,
      destinationRelativePath: previous.destinationRelativePath || (sourceExtension
        ? `${previous.sectionYear || currentYear}/${suggestedId}${sourceExtension}`
        : ""),
    }));
    setStatus("analyzing");
    try {
      const nextAnalysis = await api.analyzeArtwork(file);
      if (requestId !== analysisRequestRef.current) return;
      setAnalysis(nextAnalysis);
      if (!sourceExtension) {
        setArtworkForm((previous) => previous.destinationRelativePath
          ? previous
          : {
              ...previous,
              destinationRelativePath: `${previous.sectionYear || currentYear}/${suggestedId}${authoritativeImageExtension(nextAnalysis.format)}`,
            });
      }
      setStatus("ready");
    } catch (analyzeError) {
      if (requestId !== analysisRequestRef.current) return;
      setError(errorMessage(analyzeError));
      setStatus("ready");
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>): void {
    void handleFile(event.currentTarget.files?.[0]);
  }

  function onDropFile(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDraggingFile(false);
    if (busy) return;
    void handleFile(event.dataTransfer.files?.[0]);
  }

  function resetArtworkForm(sectionYear: number): void {
    setArtworkForm({ ...emptyArtworkForm, sectionYear: String(sectionYear), dateYear: String(sectionYear) });
  }

  async function handleSaveArtwork(): Promise<void> {
    if (busy) return;
    if (!analysis) {
      setError("Analyze an artwork before saving");
      return;
    }
    try {
      const sectionYear = parseRequiredInteger(artworkForm.sectionYear, "Section year");
      const dateYear = parseRequiredInteger(artworkForm.dateYear, "True date year");
      const month = parseOptionalInteger(artworkForm.dateMonth, "True date month");
      const day = parseOptionalInteger(artworkForm.dateDay, "True date day");
      const intent = makeIntent(artworkForm.insertionKind, artworkForm.insertionTarget, sectionYear);
      const input: SaveArtworkInput = {
        token: analysis.token,
        id: artworkForm.artworkId,
        ...(artworkForm.title ? { title: artworkForm.title } : {}),
        date: { year: dateYear, ...(month === undefined ? {} : { month }), ...(day === undefined ? {} : { day }) },
        sectionYear,
        destinationRelativePath: artworkForm.destinationRelativePath,
        layout: artworkForm.layout,
        intent,
      };
      setStatus("saving");
      setError("");
      setMessage("");
      const nextState = await api.saveArtwork(input);
      setState(nextState);
      clearUpload();
      resetArtworkForm(sectionYear);
      setMessage("Saved");
      setStatus("ready");
    } catch (saveError) {
      setError(errorMessage(saveError));
      setStatus("ready");
    }
  }

  async function handleSaveEdit(): Promise<void> {
    if (busy || !selectedEditArtwork || editReadOnly) return;
    try {
      const sectionYear = parseRequiredInteger(editArtworkForm.sectionYear, "Section year");
      const dateYear = parseRequiredInteger(editArtworkForm.dateYear, "True date year");
      const month = parseOptionalInteger(editArtworkForm.dateMonth, "True date month");
      const day = parseOptionalInteger(editArtworkForm.dateDay, "True date day");
      if (!isArtworkLayout(editArtworkForm.layout)) return;
      const input: EditArtworkInput = {
        artworkId: selectedEditArtwork.id,
        ...(editArtworkForm.title ? { title: editArtworkForm.title } : {}),
        date: {
          year: dateYear,
          ...(month === undefined ? {} : { month }),
          ...(day === undefined ? {} : { day }),
        },
        sectionYear,
        destinationRelativePath: editArtworkForm.destinationRelativePath,
        layout: editArtworkForm.layout,
      };
      setStatus("saving");
      setError("");
      setMessage("");
      const nextState = await api.editArtwork(input);
      setState(nextState);
      const nextArtwork = nextState.artworks.find((artwork) => artwork.id === selectedEditArtwork.id);
      if (nextArtwork) {
        setEditArtworkForm(editFormFromArtwork(
          nextArtwork,
          editableLayoutForArtwork(nextState, nextArtwork.id) ?? "",
        ));
      }
      setEditPathTouched(false);
      setMessage("Edited");
      setStatus("ready");
    } catch (editError) {
      setError(errorMessage(editError));
      setStatus("ready");
    }
  }

  function requestDeleteArtwork(): void {
    if (busy || !selectedEditArtwork || editReadOnly) return;
    setDeleteConfirmationOpen(true);
    setError("");
    setMessage("");
  }

  async function handleDeleteArtwork(): Promise<void> {
    if (busy || !selectedEditArtwork || editReadOnly) return;
    try {
      setStatus("saving");
      setError("");
      setMessage("");
      const deletedArtworkId = selectedEditArtwork.id;
      const nextState = await api.deleteArtwork({ artworkId: deletedArtworkId });
      setState(nextState);
      const nextArtwork = nextState.artworks[0];
      setEditArtworkForm(nextArtwork
        ? editFormFromArtwork(nextArtwork, editableLayoutForArtwork(nextState, nextArtwork.id) ?? "")
        : emptyEditArtworkForm);
      setEditPathTouched(false);
      setDeleteConfirmationOpen(false);
      setMessage("Deleted");
      setStatus("ready");
    } catch (deleteError) {
      setError(errorMessage(deleteError));
      setStatus("ready");
    }
  }

  async function handleSaveBlank(): Promise<void> {
    if (busy) return;
    try {
      const sectionYear = parseRequiredInteger(blankForm.sectionYear || artworkForm.sectionYear, "Section year");
      const input: SaveBlankInput = {
        layout: "blank",
        layoutId: blankForm.layoutId,
        sectionYear,
        intent: makeBlankIntent(blankForm.insertionKind, blankForm.insertionTarget, sectionYear),
      };
      setStatus("saving");
      setError("");
      setMessage("");
      const nextState = await api.saveBlank(input);
      setState(nextState);
      setBlankForm({ ...emptyBlankForm, sectionYear: String(sectionYear) });
      setMessage("Saved");
      setStatus("ready");
    } catch (saveError) {
      setError(errorMessage(saveError));
      setStatus("ready");
    }
  }

  async function handleReorder(input: ReorderInput): Promise<void> {
    if (busy) return;
    setStatus("reordering");
    setError("");
    setMessage("");
    try {
      const nextState = await api.reorderArtwork(input);
      setState(nextState);
      setMessage("Manifest updated");
    } catch (reorderError) {
      setError(errorMessage(reorderError));
      try {
        setState(await api.fetchEditorState());
      } catch (refreshError) {
        setError(`${errorMessage(reorderError)} (${errorMessage(refreshError)})`);
      }
    } finally {
      setStatus("ready");
    }
  }

  function handleDragStart(event: DragEvent<HTMLElement>, sectionYear: number, layoutId: string): void {
    if (busy) return;
    const payload = JSON.stringify({ sectionYear, layoutId });
    draggedLayoutRef.current = { sectionYear, layoutId };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", payload);
  }

  function handleDrop(event: DragEvent<HTMLElement>, section: YearSection, targetLayoutId: string): void {
    event.preventDefault();
    if (busy) {
      draggedLayoutRef.current = null;
      return;
    }
    const raw = event.dataTransfer.getData("text/plain");
    let source = draggedLayoutRef.current;
    if (raw) {
      try { source = JSON.parse(raw) as { sectionYear: number; layoutId: string }; } catch { /* keep the in-memory drag source */ }
    }
    draggedLayoutRef.current = null;
    if (!source || source.sectionYear !== section.year || source.layoutId === targetLayoutId) return;
    const targetIndex = section.layouts.findIndex((layout) => layout.id === targetLayoutId);
    if (targetIndex < 0) return;
    void handleReorder({ sectionYear: section.year, layoutId: source.layoutId, targetIndex });
  }

  function renderLayoutCard(section: YearSection, layout: BookLayoutEntry, index: number) {
    const opaque = layout.layout === "feature-pair" || layout.layout === "collage";
    return (
      <article
        className="editor-layout-card"
        key={layout.id}
        data-layout-id={layout.id}
        data-section-year={section.year}
        data-opaque={opaque ? "true" : "false"}
        draggable={!busy}
        onDragStart={(event) => handleDragStart(event, section.year, layout.id)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => handleDrop(event, section, layout.id)}
      >
        <div className="editor-layout-card__header">
          <span className="editor-order">{index + 1}</span>
          <div>
            <h3>{layout.id}</h3>
            <span className="editor-layout-type">{layoutLabel(layout.layout)}</span>
          </div>
          {opaque && <span className="editor-readonly">Read-only</span>}
        </div>
        {layout.layout === "blank" ? (
          <p className="editor-blank-label">Blank Page</p>
        ) : (
          <div className="editor-layout-items">
            {layout.items.map((item) => {
              const artwork = artworksById.get(item.artworkId);
              return (
                <div className="editor-layout-item" key={item.artworkId}>
                  {artwork?.pageSrc && (
                    <img src={artwork.pageSrc} alt="" className="editor-thumbnail" loading="lazy" />
                  )}
                  <div>
                    <strong>{artworkTitle(artwork, item.artworkId)}</strong>
                    {artwork && <span>{displayDate(artwork)} · {artwork.sectionYear ?? artwork.date.year}</span>}
                    {artwork && <span>{artwork.width} × {artwork.height}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </article>
    );
  }

  const targetOptions = artworkForm.insertionKind === "left-of" || artworkForm.insertionKind === "right-of"
    ? pairingTargets
    : ordinaryTargets;

  return (
    <div className="editor-app">
      <header className="editor-header">
        <div>
          <p className="editor-kicker">Local authoring workspace</p>
          <h1>Local Artbook Editor</h1>
        </div>
        {state && (
          <a
            className="editor-preview-link"
            data-testid="preview-link"
            href={state.artbookPreviewUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Artbook Preview ↗
          </a>
        )}
      </header>

      <div className="editor-statusbar" data-testid="status" aria-live="polite">
        <span>{status === "loading" ? "Loading editor state…" : status === "analyzing" ? "Analyzing…" : status === "saving" ? "Saving…" : status === "reordering" ? "Reordering…" : message || "Ready"}</span>
        {error && <span className="editor-error" role="alert">{error}</span>}
      </div>

      <main className="editor-main">
        <section className="editor-panel editor-import-panel" aria-labelledby="import-heading">
          <div className="editor-panel-heading">
            <div>
              <p className="editor-kicker">Original bytes stay untouched</p>
              <h2 id="import-heading">Import artwork</h2>
            </div>
            {analysis && <span className="editor-analysis-state">Analyzed</span>}
          </div>

          <div
            className={`editor-dropzone${draggingFile ? " is-dragging" : ""}`}
            onDragOver={(event) => { event.preventDefault(); setDraggingFile(true); }}
            onDragLeave={() => setDraggingFile(false)}
            onDrop={onDropFile}
          >
            <input
              ref={fileInputRef}
              id="artwork-file"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              disabled={busy}
              onChange={onFileChange}
            />
            <label htmlFor="artwork-file">
              <strong>{selectedFile ? "Choose a different file" : "Choose or drop a PNG, JPG, or WebP"}</strong>
              <span>No conversion, crop, or re-encoding happens here.</span>
            </label>
          </div>

          {selectedFile && (
            <div className="editor-upload-summary">
              {previewUrl && <img data-testid="upload-preview" src={previewUrl} alt="Temporary artwork preview" />}
              <div>
                <strong>{selectedFile.name}</strong>
                {analysis ? (
                  <dl data-testid="authoritative-metadata" aria-readonly="true">
                    <div><dt>Server format</dt><dd>{analysis.format}</dd></div>
                    <div><dt>Dimensions</dt><dd>{analysis.width} × {analysis.height}</dd></div>
                    <div><dt>Bytes</dt><dd>{analysis.byteLength.toLocaleString()}</dd></div>
                    <div><dt>SHA-256</dt><dd className="editor-hash">{analysis.sha256}</dd></div>
                  </dl>
                ) : (
                  <p>{status === "analyzing" ? "Reading authoritative metadata…" : "Analysis unavailable"}</p>
                )}
              </div>
            </div>
          )}

          <div className="editor-form-grid">
            <label>Title<input name="title" value={artworkForm.title} onInput={(event) => updateArtworkField("title", event.currentTarget.value)} /></label>
            <label>Stable artwork id<input name="artworkId" value={artworkForm.artworkId} onInput={(event) => updateArtworkField("artworkId", event.currentTarget.value)} /></label>
            <label>True date — year<input name="dateYear" inputMode="numeric" value={artworkForm.dateYear} onInput={(event) => updateArtworkField("dateYear", event.currentTarget.value)} /></label>
            <label>True date — month<input name="dateMonth" inputMode="numeric" value={artworkForm.dateMonth} onInput={(event) => updateArtworkField("dateMonth", event.currentTarget.value)} /></label>
            <label>True date — day<input name="dateDay" inputMode="numeric" value={artworkForm.dateDay} onInput={(event) => updateArtworkField("dateDay", event.currentTarget.value)} /></label>
            <label>Section year<input name="sectionYear" inputMode="numeric" value={artworkForm.sectionYear} onInput={(event) => updateArtworkField("sectionYear", event.currentTarget.value)} /></label>
            <label className="editor-field-wide">Destination relative path<input name="destinationRelativePath" value={artworkForm.destinationRelativePath} onInput={(event) => updateArtworkField("destinationRelativePath", event.currentTarget.value)} placeholder="2023/example.png" /></label>
            <label>Layout
              <select name="layout" value={artworkForm.layout} onChange={(event) => {
                const nextLayout = event.target.value as ArtworkLayout;
                updateArtworkField("layout", nextLayout);
                if (!layoutSupportsPairing(nextLayout) && (artworkForm.insertionKind === "left-of" || artworkForm.insertionKind === "right-of")) {
                  updateArtworkField("insertionKind", "after");
                }
              }}>
                <option value="full">full</option>
                <option value="single">single</option>
                <option value="spread-full">spread-full</option>
                <option value="spread-margin">spread-margin</option>
              </select>
            </label>
            <label>Insertion
              <select name="insertionKind" value={artworkForm.insertionKind} onChange={(event) => updateArtworkField("insertionKind", event.target.value)}>
                <option value="section-end">section-end</option>
                <option value="before">before</option>
                <option value="after">after</option>
                {layoutSupportsPairing(artworkForm.layout) ? <option value="left-of">left-of</option> : null}
                {layoutSupportsPairing(artworkForm.layout) ? <option value="right-of">right-of</option> : null}
              </select>
            </label>
            {artworkForm.insertionKind !== "section-end" && (
              <label className="editor-field-wide">Target layout
                <select name="insertionTarget" value={artworkForm.insertionTarget} onChange={(event) => updateArtworkField("insertionTarget", event.target.value)}>
                  {targetOptions.map((layout) => <option key={layout.id} value={layout.id}>{layout.id} · {layoutLabel(layout.layout)}</option>)}
                </select>
              </label>
            )}
          </div>
          <button className="editor-primary-button" data-testid="save-artwork" type="button" disabled={!analysis || busy} onClick={() => void handleSaveArtwork()}>
            Save artwork
          </button>
        </section>

        <section className="editor-panel editor-edit-panel" aria-labelledby="edit-heading">
          <div className="editor-panel-heading">
            <div>
              <p className="editor-kicker">Stable artwork ids stay fixed</p>
              <h2 id="edit-heading">Edit existing artwork</h2>
            </div>
          </div>
          {state?.artworks.length ? (
            <>
              <div className="editor-form-grid">
                <label>Artwork
                  <select name="editArtwork" value={editArtworkForm.artworkId} onChange={(event) => selectEditArtwork(event.target.value)} disabled={busy}>
                    {state.artworks.map((artwork) => <option key={artwork.id} value={artwork.id}>{artworkTitle(artwork, artwork.id)}</option>)}
                  </select>
                </label>
                <label>Title<input name="editTitle" value={editArtworkForm.title} disabled={busy || editReadOnly} onInput={(event) => updateEditField("title", event.currentTarget.value)} /></label>
                <label>True date — year<input name="editDateYear" inputMode="numeric" value={editArtworkForm.dateYear} disabled={busy || editReadOnly} onInput={(event) => updateEditField("dateYear", event.currentTarget.value)} /></label>
                <label>True date — month<input name="editDateMonth" inputMode="numeric" value={editArtworkForm.dateMonth} disabled={busy || editReadOnly} onInput={(event) => updateEditField("dateMonth", event.currentTarget.value)} /></label>
                <label>True date — day<input name="editDateDay" inputMode="numeric" value={editArtworkForm.dateDay} disabled={busy || editReadOnly} onInput={(event) => updateEditField("dateDay", event.currentTarget.value)} /></label>
                <label>Section year<input name="editSectionYear" inputMode="numeric" value={editArtworkForm.sectionYear} disabled={busy || editReadOnly} onInput={(event) => updateEditSectionYear(event.currentTarget.value)} /></label>
                <label className="editor-field-wide">Destination relative path<input name="editDestinationRelativePath" value={editArtworkForm.destinationRelativePath} disabled={busy || editReadOnly} onInput={(event) => updateEditField("destinationRelativePath", event.currentTarget.value)} /></label>
                <label>Layout
                  <select name="editLayout" value={editArtworkForm.layout} disabled={busy || editReadOnly} onChange={(event) => updateEditField("layout", event.target.value)}>
                    {editArtworkForm.layout === "" && <option value="" disabled>Read-only</option>}
                    <option value="full">full</option>
                    <option value="single">single</option>
                    <option value="spread-full">spread-full</option>
                    <option value="spread-margin">spread-margin</option>
                  </select>
                </label>
              </div>
              {selectedEditArtwork && (
                <p className="editor-edit-proposed-path" data-testid="edit-proposed-path">
                  Proposed destination: {editArtworkForm.destinationRelativePath}
                </p>
              )}
              {selectedEditArtwork && editReadOnly && (
                <p className="editor-readonly" data-testid="edit-readonly">
                  This artwork belongs to a complex or ambiguous layout and is read-only.
                </p>
              )}
              <button className="editor-primary-button" data-testid="edit-artwork" type="button" disabled={!selectedEditArtwork || busy || editReadOnly} onClick={() => void handleSaveEdit()}>
                Save artwork changes
              </button>
              <button className="editor-secondary-button" data-testid="delete-artwork" type="button" disabled={!selectedEditArtwork || busy || editReadOnly} onClick={requestDeleteArtwork}>
                Delete artwork
              </button>
              {deleteConfirmationOpen && selectedEditArtwork && (
                <div className="editor-delete-confirmation" data-testid="delete-confirmation" role="alertdialog" aria-label="Confirm artwork deletion">
                  <p>
                    Delete “{artworkTitle(selectedEditArtwork, selectedEditArtwork.id)}” ({selectedEditArtwork.id}) and asset {relativeArtworkPath(selectedEditArtwork.pageSrc)}?
                  </p>
                  <button className="editor-primary-button" data-testid="confirm-delete-artwork" type="button" disabled={busy || editReadOnly} onClick={() => void handleDeleteArtwork()}>
                    Confirm delete artwork
                  </button>
                  <button className="editor-secondary-button" data-testid="cancel-delete-artwork" type="button" disabled={busy} onClick={() => setDeleteConfirmationOpen(false)}>
                    Cancel
                  </button>
                </div>
              )}
            </>
          ) : (
            <p>No existing artworks are available.</p>
          )}
        </section>

        <section className="editor-panel editor-blank-panel" aria-labelledby="blank-heading">
          <div className="editor-panel-heading"><div><p className="editor-kicker">No upload required</p><h2 id="blank-heading">Add blank page</h2></div></div>
          <div className="editor-form-grid">
            <label>Section year<input name="blankSectionYear" inputMode="numeric" value={blankForm.sectionYear} onInput={(event) => updateBlankField("sectionYear", event.currentTarget.value)} /></label>
            <label>Layout id<input name="blankLayoutId" value={blankForm.layoutId} onInput={(event) => updateBlankField("layoutId", event.currentTarget.value)} /></label>
            <label>Insertion
              <select name="blankInsertionKind" value={blankForm.insertionKind} onChange={(event) => updateBlankField("insertionKind", event.target.value as BlankForm["insertionKind"])}>
                <option value="section-end">section-end</option>
                <option value="before">before</option>
                <option value="after">after</option>
              </select>
            </label>
            {blankForm.insertionKind !== "section-end" && <label>Target layout
              <select name="blankInsertionTarget" value={blankForm.insertionTarget} onChange={(event) => updateBlankField("insertionTarget", event.target.value)}>
                {blankLayouts.map((layout) => <option key={layout.id} value={layout.id}>{layout.id}</option>)}
              </select>
            </label>}
          </div>
          <button className="editor-secondary-button" data-testid="save-blank" type="button" disabled={busy} onClick={() => void handleSaveBlank()}>Add blank page</button>
        </section>

        <section className="editor-panel editor-sequence-panel" aria-labelledby="sequence-heading">
          <div className="editor-panel-heading">
            <div><p className="editor-kicker">Drag whole layout cards to reorder within a year</p><h2 id="sequence-heading">Current Book Sequence</h2></div>
          </div>
          {!state && !error && <p>Loading…</p>}
          {state?.years.map((section) => (
            <section className="editor-year-section" key={section.year} aria-labelledby={`year-${section.year}`}>
              <div className="editor-year-heading"><h3 id={`year-${section.year}`}>{section.year}</h3><span>{section.layouts.length} layouts</span></div>
              <div className="editor-layout-list">
                {section.layouts.map((layout, index) => renderLayoutCard(section, layout, index))}
              </div>
            </section>
          ))}
        </section>
      </main>
    </div>
  );
}
