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
  type EditorApi,
  type EditorState,
  type EditArtworkInput,
  type ReorderInput,
  type SaveArtworkInput,
  type SaveBlankInput,
} from "./editorApi";
import type { BookLayoutEntry, YearSection } from "../book/bookModel";

import {
  emptyArtworkForm,
  emptyEditArtworkForm,
  emptyBlankForm,
  errorMessage,
  sourceImageExtension,
  authoritativeImageExtension,
  parseOptionalInteger,
  parseRequiredInteger,
  layoutSupportsPairing,
  layoutSupportsSinglePage,
  makeIntent,
  makeBlankIntent,
  displayDate,
  layoutLabel,
  artworkTitle,
  initialYear,
  isNewYear,
  relativeArtworkPath,
  suggestedYearPath,
  artworkOwners,
  editableLayoutForArtwork,
  editFormFromArtwork,
  isSimpleEditableLayout,
  isArtworkLayout,
  suggestedArtworkId,
  type EditorStatus,
  type ArtworkLayout,
  type ArtworkForm,
  type EditArtworkForm,
  type BlankForm,
} from "./editorForms";
import { INSERTION_LABELS, LAYOUT_LABELS, STATUS_LABELS } from "./editorLabels";
import { displayArtworkSrc } from "../content/displayArtworkPath";

export type { EditorApi } from "./editorApi";

/**
 * Shows the small display JPEG instead of the full-size original.
 * Falls back to the original once if the display file is missing (for example before
 * `npm run artworks:display` has been run).
 */
function ArtworkImage({ pageSrc, className }: { pageSrc: string; className: string }) {
  const displaySrc = displayArtworkSrc(pageSrc);
  const [src, setSrc] = useState(displaySrc);
  useEffect(() => { setSrc(displaySrc); }, [displaySrc]);
  return (
    <img
      src={src}
      alt=""
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => { if (src !== pageSrc) setSrc(pageSrc); }}
    />
  );
}

export type ObjectUrlApi = {
  createObjectURL: (file: File) => string;
  revokeObjectURL: (url: string) => void;
};

const browserObjectUrlApi: ObjectUrlApi = {
  createObjectURL: (file) => URL.createObjectURL(file),
  revokeObjectURL: (url) => URL.revokeObjectURL(url),
};

export type EditorAppProps = {
  api?: EditorApi;
  objectUrlApi?: ObjectUrlApi;
};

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
  const [artworkIdTouched, setArtworkIdTouched] = useState(false);
  const [artworkPathTouched, setArtworkPathTouched] = useState(false);
  const [autoExtension, setAutoExtension] = useState("");
  const editPanelRef = useRef<HTMLElement>(null);
  const importPanelRef = useRef<HTMLElement>(null);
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
  const importsIntoNewYear = isNewYear(state, artworkForm.sectionYear);
  const editsIntoNewYear = isNewYear(state, editArtworkForm.sectionYear);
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

  /** Fills the id and file path from the title, date and file, unless they were typed by hand. */
  function withAutoNames(
    form: ArtworkForm,
    options: { fileName?: string; extension?: string; idTouched?: boolean; pathTouched?: boolean } = {},
  ): ArtworkForm {
    const fileName = options.fileName ?? selectedFile?.name ?? "";
    const extension = options.extension ?? autoExtension;
    const idTouched = options.idTouched ?? artworkIdTouched;
    const pathTouched = options.pathTouched ?? artworkPathTouched;
    const artworkId = idTouched || !fileName
      ? form.artworkId
      : suggestedArtworkId({ title: form.title, fileName, dateYear: form.dateYear, dateMonth: form.dateMonth, dateDay: form.dateDay });
    const destinationRelativePath = pathTouched || !extension || !artworkId
      ? form.destinationRelativePath
      : `${form.sectionYear || currentYear}/${artworkId}${extension}`;
    return { ...form, artworkId, destinationRelativePath };
  }

  function updateArtworkField(field: keyof ArtworkForm, value: string): void {
    const idTouched = artworkIdTouched || field === "artworkId";
    const pathTouched = artworkPathTouched || field === "destinationRelativePath";
    if (field === "artworkId") setArtworkIdTouched(true);
    if (field === "destinationRelativePath") setArtworkPathTouched(true);
    setArtworkForm((previous) => withAutoNames({ ...previous, [field]: value }, { idTouched, pathTouched }));
  }

  function placeNewArtworkAfter(section: YearSection, layoutId: string): void {
    setArtworkForm((previous) => withAutoNames({
      ...previous,
      sectionYear: String(section.year),
      insertionKind: "after",
      insertionTarget: layoutId,
    }));
    setError("");
    setMessage(`新作品会放在 ${section.year} 年第 ${section.layouts.findIndex((layout) => layout.id === layoutId) + 1} 个版面后面`);
    importPanelRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  function editFromCard(artworkId: string): void {
    selectEditArtwork(artworkId);
    editPanelRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  function targetOptionLabel(layout: BookLayoutEntry, index: number): string {
    const firstArtwork = layout.items[0] ? artworksById.get(layout.items[0].artworkId) : undefined;
    const name = layout.layout === "blank"
      ? "空白页"
      : layout.items.map((item) => artworkTitle(artworksById.get(item.artworkId), item.artworkId)).join(" + ");
    const date = firstArtwork ? ` · ${displayDate(firstArtwork)}` : "";
    return `第 ${index + 1} 个 · ${name}${date} · ${layoutLabel(layout.layout)}`;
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
    const sourceExtension = sourceImageExtension(file.name) ?? "";
    setAutoExtension(sourceExtension);
    setArtworkForm((previous) => withAutoNames(previous, { fileName: file.name, extension: sourceExtension }));
    setStatus("analyzing");
    try {
      const nextAnalysis = await api.analyzeArtwork(file);
      if (requestId !== analysisRequestRef.current) return;
      setAnalysis(nextAnalysis);
      if (!sourceExtension) {
        const analyzedExtension = authoritativeImageExtension(nextAnalysis.format);
        setAutoExtension(analyzedExtension);
        setArtworkForm((previous) => withAutoNames(previous, { fileName: file.name, extension: analyzedExtension }));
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
    setArtworkIdTouched(false);
    setArtworkPathTouched(false);
    setAutoExtension("");
  }

  async function handleSaveArtwork(): Promise<void> {
    if (busy) return;
    if (!analysis) {
      setError("请先选一张图片，等读取完成再保存");
      return;
    }
    try {
      const sectionYear = parseRequiredInteger(artworkForm.sectionYear, "放在哪一年");
      const dateYear = parseRequiredInteger(artworkForm.dateYear, "创作日期的年份");
      const month = parseOptionalInteger(artworkForm.dateMonth, "创作日期的月份");
      const day = parseOptionalInteger(artworkForm.dateDay, "创作日期的日");
      // A new year has nothing to be placed next to.
      const intent = makeIntent(
        importsIntoNewYear ? "section-end" : artworkForm.insertionKind,
        artworkForm.insertionTarget,
        sectionYear,
      );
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
      setMessage("已保存");
      setStatus("ready");
    } catch (saveError) {
      setError(errorMessage(saveError));
      setStatus("ready");
    }
  }

  async function handleSaveEdit(): Promise<void> {
    if (busy || !selectedEditArtwork || editReadOnly) return;
    try {
      const sectionYear = parseRequiredInteger(editArtworkForm.sectionYear, "放在哪一年");
      const dateYear = parseRequiredInteger(editArtworkForm.dateYear, "创作日期的年份");
      const month = parseOptionalInteger(editArtworkForm.dateMonth, "创作日期的月份");
      const day = parseOptionalInteger(editArtworkForm.dateDay, "创作日期的日");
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
      setMessage("修改已保存");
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
      setMessage("已删除");
      setStatus("ready");
    } catch (deleteError) {
      setError(errorMessage(deleteError));
      setStatus("ready");
    }
  }

  async function handleSaveBlank(): Promise<void> {
    if (busy) return;
    try {
      const sectionYear = parseRequiredInteger(blankForm.sectionYear || artworkForm.sectionYear, "放在哪一年");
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
      setMessage("已保存");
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
      setMessage("顺序已更新");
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
    const isInsertTarget = String(section.year) === artworkForm.sectionYear
      && artworkForm.insertionKind !== "section-end"
      && artworkForm.insertionTarget === layout.id;
    const isEditing = layout.items.some((item) => item.artworkId === editArtworkForm.artworkId);
    return (
      <article
        className={`editor-layout-card${isInsertTarget ? " is-insert-target" : ""}${isEditing ? " is-editing" : ""}`}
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
            <span className="editor-layout-type">{layoutLabel(layout.layout)}</span>
          </div>
          {opaque && <span className="editor-readonly" title="这种版式在这里只能看和拖动，内容要改 JSON">只读</span>}
        </div>
        {layout.layout === "blank" ? (
          <p className="editor-blank-label">空白页</p>
        ) : (
          <div className="editor-layout-items">
            {layout.items.map((item) => {
              const artwork = artworksById.get(item.artworkId);
              return (
                <div className="editor-layout-item" key={item.artworkId}>
                  {artwork?.pageSrc && (
                    <ArtworkImage pageSrc={artwork.pageSrc} className="editor-thumbnail" />
                  )}
                  <div>
                    <strong>{artworkTitle(artwork, item.artworkId)}</strong>
                    {artwork && <span>{displayDate(artwork)}</span>}
                  </div>
                  {!opaque && artwork && (
                    <button
                      className="editor-card-button"
                      data-testid="card-edit"
                      type="button"
                      disabled={busy}
                      onClick={() => editFromCard(artwork.id)}
                    >
                      编辑
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {!opaque && (
          <button
            className="editor-card-insert"
            data-testid="card-insert-after"
            type="button"
            disabled={busy}
            onClick={() => placeNewArtworkAfter(section, layout.id)}
          >
            {isInsertTarget ? "✓ 新作品会放在这后面" : "＋ 新作品放到这后面"}
          </button>
        )}
      </article>
    );
  }

  const targetOptions = artworkForm.insertionKind === "left-of" || artworkForm.insertionKind === "right-of"
    ? pairingTargets
    : ordinaryTargets;
  const statusText = status === "ready" ? message || STATUS_LABELS.ready : STATUS_LABELS[status];

  return (
    <div className="editor-app">
      <header className="editor-header">
        <div>
          <p className="editor-kicker">只在自己电脑上运行</p>
          <h1>NENE 作品集编辑器</h1>
        </div>
        {state && (
          <a
            className="editor-preview-link"
            data-testid="preview-link"
            href={state.artbookPreviewUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            打开作品集预览 ↗
          </a>
        )}
      </header>

      <div className="editor-statusbar" data-testid="status" aria-live="polite">
        <span>{statusText}</span>
        {error && <span className="editor-error" role="alert">{error}</span>}
      </div>

      <main className="editor-main">
        <section className="editor-panel editor-import-panel" aria-labelledby="import-heading" ref={importPanelRef}>
          <div className="editor-panel-heading">
            <div>
              <p className="editor-kicker">原图不会被压缩或改动</p>
              <h2 id="import-heading">添加新作品</h2>
            </div>
            {analysis && <span className="editor-analysis-state">图片已读取</span>}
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
              <strong>{selectedFile ? "换一张图片" : "点这里选图，或把图片拖进来"}</strong>
              <span>支持 PNG、JPG、WebP</span>
            </label>
          </div>

          {selectedFile && (
            <div className="editor-upload-summary">
              {previewUrl && <img data-testid="upload-preview" src={previewUrl} alt="新作品预览" />}
              <div>
                <strong>{selectedFile.name}</strong>
                {analysis ? (
                  <>
                    <p className="editor-upload-size">{analysis.width} × {analysis.height} 像素</p>
                    <details className="editor-details">
                      <summary>技术信息</summary>
                      <dl data-testid="authoritative-metadata" aria-readonly="true">
                        <div><dt>格式</dt><dd>{analysis.format}</dd></div>
                        <div><dt>尺寸</dt><dd>{analysis.width} × {analysis.height}</dd></div>
                        <div><dt>文件大小</dt><dd>{analysis.byteLength.toLocaleString()} 字节</dd></div>
                        <div><dt>SHA-256</dt><dd className="editor-hash">{analysis.sha256}</dd></div>
                      </dl>
                    </details>
                  </>
                ) : (
                  <p>{status === "analyzing" ? STATUS_LABELS.analyzing : "没能读取这张图片"}</p>
                )}
              </div>
            </div>
          )}

          <div className="editor-form-grid">
            <label className="editor-field-wide">标题<input name="title" value={artworkForm.title} placeholder="可以不填" onInput={(event) => updateArtworkField("title", event.currentTarget.value)} /></label>
            <label>创作日期·年<input name="dateYear" inputMode="numeric" value={artworkForm.dateYear} onInput={(event) => updateArtworkField("dateYear", event.currentTarget.value)} /></label>
            <label>月<input name="dateMonth" inputMode="numeric" value={artworkForm.dateMonth} placeholder="可不填" onInput={(event) => updateArtworkField("dateMonth", event.currentTarget.value)} /></label>
            <label>日<input name="dateDay" inputMode="numeric" value={artworkForm.dateDay} placeholder="可不填" onInput={(event) => updateArtworkField("dateDay", event.currentTarget.value)} /></label>
            <label>放进哪一年<input name="sectionYear" inputMode="numeric" value={artworkForm.sectionYear} onInput={(event) => updateArtworkField("sectionYear", event.currentTarget.value)} />
              {importsIntoNewYear && <span className="editor-field-hint" data-testid="new-year-hint">还没有 {artworkForm.sectionYear} 年，保存时会自动加上</span>}
            </label>
            <label>版式
              <select name="layout" value={artworkForm.layout} onChange={(event) => {
                const nextLayout = event.target.value as ArtworkLayout;
                updateArtworkField("layout", nextLayout);
                if (!layoutSupportsPairing(nextLayout) && (artworkForm.insertionKind === "left-of" || artworkForm.insertionKind === "right-of")) {
                  updateArtworkField("insertionKind", "after");
                }
              }}>
                <option value="full">{LAYOUT_LABELS.full}</option>
                <option value="single">{LAYOUT_LABELS.single}</option>
                <option value="spread-full">{LAYOUT_LABELS["spread-full"]}</option>
                <option value="spread-margin">{LAYOUT_LABELS["spread-margin"]}</option>
              </select>
            </label>
            <label>放在哪里
              <select name="insertionKind" value={artworkForm.insertionKind} onChange={(event) => updateArtworkField("insertionKind", event.target.value)}>
                <option value="section-end">{INSERTION_LABELS["section-end"]}</option>
                <option value="before">{INSERTION_LABELS.before}</option>
                <option value="after">{INSERTION_LABELS.after}</option>
                {layoutSupportsPairing(artworkForm.layout) ? <option value="left-of">{INSERTION_LABELS["left-of"]}</option> : null}
                {layoutSupportsPairing(artworkForm.layout) ? <option value="right-of">{INSERTION_LABELS["right-of"]}</option> : null}
              </select>
            </label>
            {artworkForm.insertionKind !== "section-end" && (
              <label className="editor-field-wide">哪个版面
                <select name="insertionTarget" value={artworkForm.insertionTarget} onChange={(event) => updateArtworkField("insertionTarget", event.target.value)}>
                  {targetOptions.map((layout) => (
                    <option key={layout.id} value={layout.id}>
                      {targetOptionLabel(layout, currentLayouts.indexOf(layout))}
                    </option>
                  ))}
                </select>
                <span className="editor-field-hint">也可以在右边的作品列表里点「新作品放到这后面」</span>
              </label>
            )}
          </div>
          <details className="editor-details editor-field-wide">
            <summary>文件名和 id（会自动生成，一般不用改）</summary>
            <div className="editor-form-grid">
              <label>作品 id<input name="artworkId" value={artworkForm.artworkId} onInput={(event) => updateArtworkField("artworkId", event.currentTarget.value)} /></label>
              <label className="editor-field-wide">保存到<input name="destinationRelativePath" value={artworkForm.destinationRelativePath} onInput={(event) => updateArtworkField("destinationRelativePath", event.currentTarget.value)} placeholder="2023/example.png" /></label>
            </div>
          </details>
          <button className="editor-primary-button" data-testid="save-artwork" type="button" disabled={!analysis || busy} onClick={() => void handleSaveArtwork()}>
            保存新作品
          </button>
        </section>

        <section className="editor-panel editor-edit-panel" aria-labelledby="edit-heading" ref={editPanelRef}>
          <div className="editor-panel-heading">
            <div>
              <p className="editor-kicker">也可以在作品列表里点「编辑」</p>
              <h2 id="edit-heading">修改已有作品</h2>
            </div>
          </div>
          {state?.artworks.length ? (
            <>
              <div className="editor-form-grid">
                <label className="editor-field-wide">作品
                  <select name="editArtwork" value={editArtworkForm.artworkId} onChange={(event) => selectEditArtwork(event.target.value)} disabled={busy}>
                    {state.artworks.map((artwork) => <option key={artwork.id} value={artwork.id}>{artworkTitle(artwork, artwork.id)} · {displayDate(artwork)}</option>)}
                  </select>
                </label>
                {selectedEditArtwork?.pageSrc && (
                  <ArtworkImage pageSrc={selectedEditArtwork.pageSrc} className="editor-edit-preview editor-field-wide" />
                )}
                <label className="editor-field-wide">标题<input name="editTitle" value={editArtworkForm.title} disabled={busy || editReadOnly} onInput={(event) => updateEditField("title", event.currentTarget.value)} /></label>
                <label>创作日期·年<input name="editDateYear" inputMode="numeric" value={editArtworkForm.dateYear} disabled={busy || editReadOnly} onInput={(event) => updateEditField("dateYear", event.currentTarget.value)} /></label>
                <label>月<input name="editDateMonth" inputMode="numeric" value={editArtworkForm.dateMonth} disabled={busy || editReadOnly} onInput={(event) => updateEditField("dateMonth", event.currentTarget.value)} /></label>
                <label>日<input name="editDateDay" inputMode="numeric" value={editArtworkForm.dateDay} disabled={busy || editReadOnly} onInput={(event) => updateEditField("dateDay", event.currentTarget.value)} /></label>
                <label>放进哪一年<input name="editSectionYear" inputMode="numeric" value={editArtworkForm.sectionYear} disabled={busy || editReadOnly} onInput={(event) => updateEditSectionYear(event.currentTarget.value)} />
                  {editsIntoNewYear && <span className="editor-field-hint" data-testid="edit-new-year-hint">还没有 {editArtworkForm.sectionYear} 年，保存时会自动加上</span>}
                </label>
                <label>版式
                  <select name="editLayout" value={editArtworkForm.layout} disabled={busy || editReadOnly} onChange={(event) => updateEditField("layout", event.target.value)}>
                    {editArtworkForm.layout === "" && <option value="" disabled>只读</option>}
                    <option value="full">{LAYOUT_LABELS.full}</option>
                    <option value="single">{LAYOUT_LABELS.single}</option>
                    <option value="spread-full">{LAYOUT_LABELS["spread-full"]}</option>
                    <option value="spread-margin">{LAYOUT_LABELS["spread-margin"]}</option>
                  </select>
                </label>
              </div>
              <details className="editor-details">
                <summary>文件位置</summary>
                <div className="editor-form-grid">
                  <label className="editor-field-wide">保存到<input name="editDestinationRelativePath" value={editArtworkForm.destinationRelativePath} disabled={busy || editReadOnly} onInput={(event) => updateEditField("destinationRelativePath", event.currentTarget.value)} /></label>
                </div>
              </details>
              {selectedEditArtwork && (
                <p className="editor-edit-proposed-path" data-testid="edit-proposed-path">
                  保存位置：{editArtworkForm.destinationRelativePath}
                </p>
              )}
              {selectedEditArtwork && editReadOnly && (
                <p className="editor-readonly" data-testid="edit-readonly">
                  这张作品在「主图配小图」或「拼贴」版式里，这里只能查看，不能修改。
                </p>
              )}
              <button className="editor-primary-button" data-testid="edit-artwork" type="button" disabled={!selectedEditArtwork || busy || editReadOnly} onClick={() => void handleSaveEdit()}>
                保存修改
              </button>
              <button className="editor-secondary-button" data-testid="delete-artwork" type="button" disabled={!selectedEditArtwork || busy || editReadOnly} onClick={requestDeleteArtwork}>
                删除这张作品
              </button>
              {deleteConfirmationOpen && selectedEditArtwork && (
                <div className="editor-delete-confirmation" data-testid="delete-confirmation" role="alertdialog" aria-label="确认删除作品">
                  <p>
                    确定删除「{artworkTitle(selectedEditArtwork, selectedEditArtwork.id)}」吗？图片文件 {relativeArtworkPath(selectedEditArtwork.pageSrc)} 也会一起删掉。
                  </p>
                  <button className="editor-primary-button" data-testid="confirm-delete-artwork" type="button" disabled={busy || editReadOnly} onClick={() => void handleDeleteArtwork()}>
                    确定删除
                  </button>
                  <button className="editor-secondary-button" data-testid="cancel-delete-artwork" type="button" disabled={busy} onClick={() => setDeleteConfirmationOpen(false)}>
                    取消
                  </button>
                </div>
              )}
            </>
          ) : (
            <p>还没有作品。</p>
          )}
        </section>

        <section className="editor-panel editor-blank-panel" aria-labelledby="blank-heading">
          <div className="editor-panel-heading"><div><p className="editor-kicker">不用上传图片</p><h2 id="blank-heading">加一页空白页</h2></div></div>
          <div className="editor-form-grid">
            <label>放进哪一年<input name="blankSectionYear" inputMode="numeric" value={blankForm.sectionYear} onInput={(event) => updateBlankField("sectionYear", event.currentTarget.value)} /></label>
            <label>名字（英文，不重复）<input name="blankLayoutId" value={blankForm.layoutId} placeholder="例如 blank-2023-1" onInput={(event) => updateBlankField("layoutId", event.currentTarget.value)} /></label>
            <label>放在哪里
              <select name="blankInsertionKind" value={blankForm.insertionKind} onChange={(event) => updateBlankField("insertionKind", event.target.value as BlankForm["insertionKind"])}>
                <option value="section-end">{INSERTION_LABELS["section-end"]}</option>
                <option value="before">{INSERTION_LABELS.before}</option>
                <option value="after">{INSERTION_LABELS.after}</option>
              </select>
            </label>
            {blankForm.insertionKind !== "section-end" && <label className="editor-field-wide">哪个版面
              <select name="blankInsertionTarget" value={blankForm.insertionTarget} onChange={(event) => updateBlankField("insertionTarget", event.target.value)}>
                {blankLayouts.map((layout, index) => <option key={layout.id} value={layout.id}>{targetOptionLabel(layout, index)}</option>)}
              </select>
            </label>}
          </div>
          <button className="editor-secondary-button" data-testid="save-blank" type="button" disabled={busy} onClick={() => void handleSaveBlank()}>加空白页</button>
        </section>

        <section className="editor-panel editor-sequence-panel" aria-labelledby="sequence-heading">
          <div className="editor-panel-heading">
            <div><p className="editor-kicker">拖动卡片可以在同一年里调整顺序</p><h2 id="sequence-heading">作品顺序</h2></div>
          </div>
          {!state && !error && <p>{STATUS_LABELS.loading}</p>}
          {state?.years.map((section) => (
            <section className="editor-year-section" key={section.year} aria-labelledby={`year-${section.year}`}>
              <div className="editor-year-heading"><h3 id={`year-${section.year}`}>{section.year}</h3><span>{section.layouts.length} 个版面</span></div>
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
