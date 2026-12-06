import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  Layers,
  Loader2,
  LogOut,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
} from "lucide-react";
import type {
  AuthUserInfo,
  DocumentTabInfo,
  GoogleDocData,
  StructuralNode,
  SyncErrorInfo,
  TextRunNode,
  UploadedFileData,
  UploadedFileQaItem,
} from "../types/doomskimmer";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { formatFileSize } from "../services/fileUpload";

interface DocumentCanvasProps {
  doc: GoogleDocData | null;
  activeTab: DocumentTabInfo | null;
  uploadedFile: UploadedFileData | null;
  fileQaHistory: UploadedFileQaItem[];
  isAskingFile: boolean;
  fileQaError: string | null;
  isSyncing: boolean;
  syncError: SyncErrorInfo | null;
  user: AuthUserInfo | null;
  isLoggingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onRetrySync: () => void;
  onOpenTabDialog: () => void;
  onOpenGuide: () => void;
  onUploadFile: (file: File) => void;
  onAskFile: (question: string) => void;
}

function renderRuns(runs: TextRunNode[]) {
  return runs.map((run, idx) => {
    const classNames = [
      run.bold ? "font-semibold text-neutral-950" : "",
      run.italic ? "italic" : "",
      run.underline ? "underline" : "",
    ]
      .filter(Boolean)
      .join(" ");

    if (run.linkUrl) {
      return (
        <a
          key={idx}
          href={run.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`text-emerald-700 underline underline-offset-2 hover:text-emerald-900 ${classNames}`}
        >
          {run.text}
        </a>
      );
    }

    return (
      <span key={idx} className={classNames}>
        {run.text}
      </span>
    );
  });
}

function renderStructuralNode(node: StructuralNode, idx: number) {
  switch (node.kind) {
    case "heading": {
      const sizeClass =
        node.level === 1
          ? "text-2xl font-bold text-neutral-950 mt-6 mb-3"
          : node.level === 2
          ? "text-xl font-bold text-neutral-900 mt-5 mb-2.5"
          : node.level === 3
          ? "text-lg font-semibold text-neutral-900 mt-4 mb-2"
          : "text-base font-semibold text-neutral-800 mt-3 mb-1.5";
      return (
        <div key={idx} className={sizeClass}>
          {renderRuns(node.runs)}
        </div>
      );
    }
    case "paragraph":
      return (
        <p
          key={idx}
          className={`text-[15px] leading-relaxed text-neutral-800 mb-3 ${
            node.isBullet
              ? "pl-5 relative before:content-['•'] before:absolute before:left-1.5 before:text-neutral-500"
              : ""
          }`}
        >
          {renderRuns(node.runs)}
        </p>
      );
    case "table":
      return (
        <div
          key={idx}
          className="my-4 overflow-x-auto border border-neutral-200 rounded-lg"
        >
          <table className="w-full text-left border-collapse text-sm">
            <tbody>
              {node.rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={
                    rIdx === 0
                      ? "bg-neutral-100 font-semibold"
                      : "border-t border-neutral-200"
                  }
                >
                  {row.map((cellRuns, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2 align-top border-r last:border-r-0 border-neutral-200"
                    >
                      {renderRuns(cellRuns)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "divider":
      return <hr key={idx} className="my-5 border-neutral-200" />;
  }
}

export const DocumentCanvas: React.FC<DocumentCanvasProps> = ({
  doc,
  activeTab,
  uploadedFile,
  fileQaHistory,
  isAskingFile,
  fileQaError,
  isSyncing,
  syncError,
  user,
  isLoggingIn,
  onSignIn,
  onSignOut,
  onRetrySync,
  onOpenTabDialog,
  onOpenGuide,
  onUploadFile,
  onAskFile,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [thumbTopRatio, setThumbTopRatio] = useState(0);
  const [thumbHeightRatio, setThumbHeightRatio] = useState(0.2);
  const [viewMode, setViewMode] = useState<"embed" | "api">("embed");
  const [fileViewMode, setFileViewMode] = useState<"summary" | "ask" | "pdf">(
    "summary"
  );
  const [questionDraft, setQuestionDraft] = useState("");
  const [isDragActive, setIsDragActive] = useState(false);
  const [embedBlockedNotice, setEmbedBlockedNotice] = useState(false);
  const [dismissedReadOnlyBanner, setDismissedReadOnlyBanner] = useState(false);

  useEffect(() => {
    setDismissedReadOnlyBanner(false);
    setEmbedBlockedNotice(false);
    if (doc) {
      setViewMode("embed");
    }
  }, [doc?.documentId]);

  useEffect(() => {
    if (uploadedFile) {
      setFileViewMode("summary");
      setQuestionDraft("");
    }
  }, [uploadedFile?.uploadedAt]);

  const syncScrollbar = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    if (scrollHeight <= clientHeight + 2) {
      setThumbTopRatio(0);
      setThumbHeightRatio(0.18);
      return;
    }
    const visibleRatio = Math.max(
      0.12,
      Math.min(0.6, clientHeight / scrollHeight)
    );
    const maxScroll = scrollHeight - clientHeight;
    const progress = maxScroll > 0 ? scrollTop / maxScroll : 0;
    setThumbHeightRatio(visibleRatio);
    setThumbTopRatio(progress * (1 - visibleRatio));
  }, []);

  useEffect(() => {
    syncScrollbar();
    window.addEventListener("resize", syncScrollbar);
    return () => window.removeEventListener("resize", syncScrollbar);
  }, [syncScrollbar, doc, activeTab, viewMode, uploadedFile, fileViewMode, fileQaHistory]);

  const handleTrackPointer = (clientY: number) => {
    const track = trackRef.current;
    const el = scrollContainerRef.current;
    if (!track || !el) return;
    const rect = track.getBoundingClientRect();
    const clickRatio = Math.max(
      0,
      Math.min(1, (clientY - rect.top) / rect.height)
    );
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll > 0) {
      el.scrollTop = clickRatio * maxScroll;
    }
  };

  const handleThumbDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (moveEvt: MouseEvent) => handleTrackPointer(moveEvt.clientY);
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDragActive) setIsDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      onUploadFile(dropped);
    }
  };

  const handleQuestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionDraft.trim() || isAskingFile) return;
    onAskFile(questionDraft.trim());
    setQuestionDraft("");
  };

  const embedUrlWithTab =
    doc && activeTab
      ? `${doc.embedUrl}${
          activeTab.tabId !== "default"
            ? `&tab=${encodeURIComponent(activeTab.tabId)}`
            : ""
        }`
      : "";

  return (
    <main className="flex-1 flex items-stretch bg-white pl-12 sm:pl-24 lg:pl-32 pr-4 sm:pr-6 pt-4 sm:pt-5 pb-7 sm:pb-8 gap-4 sm:gap-6 min-h-0 overflow-hidden">
      {/* Light-Gray Document Canvas matching exact PDF proportions and sharp corners */}
      <section
        aria-label="Document projection canvas"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex-1 bg-[#CBD4DE] flex flex-col min-w-0 min-h-0 overflow-hidden relative transition-shadow ${
          isDragActive ? "ring-4 ring-[#14D800] ring-inset" : ""
        }`}
      >
        {/* Drag overlay */}
        {isDragActive && (
          <div className="absolute inset-0 z-20 bg-black/75 flex items-center justify-center p-6 pointer-events-none">
            <div className="border-2 border-dashed border-[#14D800] rounded-2xl px-8 py-6 text-center text-white">
              <p className="font-display font-bold text-base tracking-wider uppercase text-[#14D800]">
                Drop Document to Analyze
              </p>
              <p className="text-xs text-neutral-300 mt-1">
                Supports PDF (.pdf), Word (.docx), Excel (.xlsx), and PowerPoint (.pptx)
              </p>
            </div>
          </div>
        )}

        {/* Syncing / File Parsing Skeleton State */}
        {isSyncing && (
          <div className="flex-1 flex flex-col items-center justify-center p-8">
            <div className="w-full max-w-2xl bg-white/95 rounded-xl p-8 shadow-sm space-y-4 animate-pulse">
              <div className="h-6 bg-neutral-200 rounded w-1/2" />
              <div className="h-3.5 bg-neutral-200 rounded w-1/3" />
              <div className="pt-4 space-y-2.5">
                <div className="h-3.5 bg-neutral-200 rounded w-full" />
                <div className="h-3.5 bg-neutral-200 rounded w-11/12" />
                <div className="h-3.5 bg-neutral-200 rounded w-10/12" />
                <div className="h-3.5 bg-neutral-200 rounded w-full" />
                <div className="h-3.5 bg-neutral-200 rounded w-3/4" />
              </div>
              <p className="text-xs font-mono-tabular text-neutral-500 pt-2">
                Synchronizing document content and structure...
              </p>
            </div>
          </div>
        )}

        {/* Sync / File Error State */}
        {!isSyncing && syncError && (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="w-full max-w-lg bg-white rounded-2xl p-6 sm:p-7 shadow-md border border-neutral-200 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-neutral-900">
                    {syncError.title}
                  </h2>
                  <p className="text-sm text-neutral-700 mt-1 leading-relaxed">
                    {syncError.message}
                  </p>
                  {syncError.hint && (
                    <p className="text-xs text-neutral-500 mt-2 font-mono break-all bg-neutral-50 p-2.5 rounded-lg border border-neutral-200">
                      {syncError.hint}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {syncError.code === "AUTH_REQUIRED" ? (
                  <GoogleSignInButton
                    onClick={onSignIn}
                    disabled={isLoggingIn}
                    label={isLoggingIn ? "Signing in..." : "Sign in with Google"}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={onRetrySync}
                    className="inline-flex items-center gap-2 bg-black hover:bg-neutral-800 text-[#14D800] text-xs font-display font-bold tracking-wider uppercase px-5 py-2.5 rounded-full transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry Sync</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Empty / Idle State matching exact PDF centered text */}
        {!isSyncing && !syncError && !doc && !uploadedFile && (
          <div className="flex-1 flex items-center justify-center p-6 text-center select-none">
            <p className="text-[15px] sm:text-[17px] font-normal text-neutral-900 tracking-tight">
              real-time view of the document here
            </p>
          </div>
        )}

        {/* Uploaded File View (.pdf, .docx, .xlsx, .pptx) */}
        {!isSyncing && !syncError && uploadedFile && !doc && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="bg-neutral-900 text-neutral-100 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-[#14D800] shrink-0" aria-hidden="true" />
                <span className="text-sm font-semibold text-white truncate max-w-[220px] sm:max-w-xs">
                  {uploadedFile.fileName}
                </span>
                <span className="text-xs text-neutral-400 font-mono-tabular shrink-0">
                  · {formatFileSize(uploadedFile.sizeBytes)}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div
                  className="inline-flex items-center p-0.5 rounded-lg bg-black border border-neutral-800"
                  role="tablist"
                  aria-label="Uploaded file view mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={fileViewMode === "summary"}
                    onClick={() => setFileViewMode("summary")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      fileViewMode === "summary"
                        ? "bg-[#14D800] text-black font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Summary &amp; Data</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={fileViewMode === "ask"}
                    onClick={() => setFileViewMode("ask")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      fileViewMode === "ask"
                        ? "bg-[#14D800] text-black font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ask File</span>
                  </button>
                  {uploadedFile.previewObjectUrl && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={fileViewMode === "pdf"}
                      onClick={() => setFileViewMode("pdf")}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        fileViewMode === "pdf"
                          ? "bg-[#14D800] text-black font-semibold"
                          : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>PDF View</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onOpenGuide}
                  title="Open 8-Step Guide"
                  aria-label="Open 8-Step Guide"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-neutral-200 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              ref={scrollContainerRef}
              onScroll={syncScrollbar}
              className="flex-1 overflow-y-auto doom-scroll-container relative"
            >
              {fileViewMode === "pdf" && uploadedFile.previewObjectUrl ? (
                <iframe
                  src={uploadedFile.previewObjectUrl}
                  title={uploadedFile.fileName}
                  className="w-full h-full min-h-[600px] border-0 bg-white"
                />
              ) : fileViewMode === "ask" ? (
                <div className="p-5 sm:p-8 flex justify-center">
                  <div className="w-full max-w-3xl bg-white rounded-md shadow-sm border border-neutral-200 p-6 sm:p-8 space-y-5">
                    <div>
                      <h2 className="text-lg font-bold text-neutral-950">
                        Ask Questions Grounded in {uploadedFile.fileName}
                      </h2>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Answers are generated strictly from the uploaded file via Gemini 4 Hydrogen.
                      </p>
                    </div>

                    <form onSubmit={handleQuestionSubmit} className="flex gap-2">
                      <input
                        type="text"
                        value={questionDraft}
                        onChange={(e) => setQuestionDraft(e.target.value)}
                        placeholder="Ask about metrics, conclusions, sections, or data..."
                        disabled={isAskingFile}
                        className="flex-1 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-black"
                      />
                      <button
                        type="submit"
                        disabled={!questionDraft.trim() || isAskingFile}
                        className="inline-flex items-center gap-1.5 bg-black hover:bg-neutral-800 disabled:opacity-50 text-[#14D800] font-display font-bold text-xs tracking-wider uppercase px-5 py-2.5 rounded-xl transition-colors cursor-pointer shrink-0"
                      >
                        {isAskingFile ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Ask</span>
                      </button>
                    </form>

                    {fileQaError && (
                      <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                        {fileQaError}
                      </div>
                    )}

                    <div className="space-y-4">
                      {fileQaHistory.length === 0 ? (
                        <p className="text-sm text-neutral-500 italic">
                          No questions asked yet. Enter a question above to inspect details inside the uploaded file.
                        </p>
                      ) : (
                        fileQaHistory.map((qa) => (
                          <div
                            key={qa.id}
                            className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2"
                          >
                            <p className="text-xs font-bold text-neutral-900">
                              Q: {qa.question}
                            </p>
                            <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-wrap">
                              {qa.answer}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-5 sm:p-8 flex justify-center">
                  <article className="w-full max-w-3xl bg-white rounded-md shadow-sm border border-neutral-200 px-7 sm:px-12 py-9 sm:py-11 space-y-7">
                    <header className="pb-5 border-b border-neutral-200">
                      <p className="text-xs font-mono-tabular uppercase tracking-wider text-neutral-500">
                        Uploaded Document · {formatFileSize(uploadedFile.sizeBytes)}
                      </p>
                      <h1 className="text-2xl sm:text-3xl font-bold text-neutral-950 mt-1">
                        {uploadedFile.fileName}
                      </h1>
                    </header>

                    <section className="space-y-2">
                      <h2 className="text-xs font-mono-tabular uppercase tracking-wider text-neutral-500">
                        Executive Summary
                      </h2>
                      <p className="text-[15px] text-neutral-800 leading-relaxed">
                        {uploadedFile.summary}
                      </p>
                    </section>

                    <section className="space-y-2.5">
                      <h2 className="text-xs font-mono-tabular uppercase tracking-wider text-neutral-500">
                        Key Points
                      </h2>
                      <ul className="space-y-2">
                        {uploadedFile.keyPoints.map((pt, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2.5 text-sm text-neutral-800 bg-neutral-50 border border-neutral-200 rounded-lg px-3.5 py-2.5"
                          >
                            <span className="font-mono-tabular text-xs font-bold text-emerald-700 mt-0.5 shrink-0">
                              0{i + 1}.
                            </span>
                            <span className="leading-relaxed">{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </section>

                    {uploadedFile.structuredData.length > 0 && (
                      <section className="space-y-2.5">
                        <h2 className="text-xs font-mono-tabular uppercase tracking-wider text-neutral-500">
                          Extracted Structured Data
                        </h2>
                        <div className="overflow-x-auto border border-neutral-200 rounded-lg">
                          <table className="w-full text-left border-collapse text-sm">
                            <tbody>
                              {uploadedFile.structuredData.map((row, idx) => (
                                <tr
                                  key={idx}
                                  className={idx > 0 ? "border-t border-neutral-200" : ""}
                                >
                                  <th className="w-1/3 bg-neutral-50 px-3.5 py-2.5 font-semibold text-neutral-900 align-top border-r border-neutral-200">
                                    {row.label}
                                  </th>
                                  <td className="px-3.5 py-2.5 text-neutral-700 align-top">
                                    {row.value}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    )}

                    <section className="space-y-2 pt-2 border-t border-neutral-200">
                      <h2 className="text-xs font-mono-tabular uppercase tracking-wider text-neutral-500">
                        Extracted Document Content
                      </h2>
                      <div className="text-sm text-neutral-700 leading-relaxed whitespace-pre-wrap">
                        {uploadedFile.extractedText}
                      </div>
                    </section>
                  </article>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Populated Google Doc View */}
        {!isSyncing && !syncError && doc && activeTab && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="bg-neutral-900 text-neutral-100 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-sm font-semibold text-white truncate max-w-[220px] sm:max-w-xs">
                  {doc.title}
                </span>
                <span className="text-neutral-500" aria-hidden="true">
                  /
                </span>
                <span className="text-xs font-medium text-[#14D800] truncate max-w-[180px]">
                  {activeTab.title}
                </span>
                <span className="hidden sm:inline text-xs text-neutral-400 font-mono-tabular">
                  · {activeTab.wordCount.toLocaleString()} words
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {doc.tabs.length > 1 && (
                  <button
                    type="button"
                    onClick={onOpenTabDialog}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-neutral-100 transition-colors cursor-pointer"
                  >
                    <Layers
                      className="w-3.5 h-3.5 text-[#14D800]"
                      aria-hidden="true"
                    />
                    <span>Switch Tab ({doc.tabs.length})</span>
                  </button>
                )}

                <div
                  className="inline-flex items-center p-0.5 rounded-lg bg-black border border-neutral-800"
                  role="tablist"
                  aria-label="Document view mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === "embed"}
                    onClick={() => setViewMode("embed")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      viewMode === "embed"
                        ? "bg-[#14D800] text-black font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Live Embed</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === "api"}
                    onClick={() => setViewMode("api")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      viewMode === "api"
                        ? "bg-[#14D800] text-black font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Docs API View</span>
                  </button>
                </div>

                <a
                  href={doc.openUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-neutral-200 transition-colors"
                >
                  <span className="hidden sm:inline">Open Docs</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  onClick={onOpenGuide}
                  title="Open 8-Step Guide"
                  aria-label="Open 8-Step Guide"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-neutral-200 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    title={`Signed in as ${user.email || user.displayName} — Click to sign out`}
                    aria-label="Sign out of Google"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-neutral-200 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {!dismissedReadOnlyBanner && doc.editability.canEdit === false && (
              <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 shrink-0">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className="w-4 h-4 text-amber-600 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Non-editable document detected:</strong>{" "}
                    {doc.editability.permissionSummary} You can still skim,
                    analyze, and run consistency checks via Docs API.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedReadOnlyBanner(true)}
                  className="text-amber-800 hover:text-amber-950 font-semibold underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div
              ref={scrollContainerRef}
              onScroll={syncScrollbar}
              className="flex-1 overflow-y-auto doom-scroll-container relative"
            >
              {viewMode === "embed" ? (
                <div className="h-full min-h-[520px] flex flex-col">
                  <div className="bg-neutral-200/80 border-b border-neutral-300 px-4 py-1.5 flex items-center justify-between gap-3 text-xs text-neutral-700 shrink-0">
                    <span>
                      {embedBlockedNotice
                        ? "Google Docs embedding was blocked by frame permissions. Switch to Docs API View for full tab content."
                        : "Projected live from Google Docs. If blank due to browser cookie or permission settings, switch to Docs API View."}
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewMode("api")}
                      className="font-semibold text-neutral-900 underline hover:text-black shrink-0 cursor-pointer"
                    >
                      Use Docs API View
                    </button>
                  </div>
                  <iframe
                    src={embedUrlWithTab}
                    title={`${doc.title} — ${activeTab.title}`}
                    className="w-full flex-1 border-0 bg-white"
                    onError={() => {
                      setEmbedBlockedNotice(true);
                      setViewMode("api");
                    }}
                  />
                </div>
              ) : (
                <div className="p-5 sm:p-8 flex justify-center">
                  <article className="w-full max-w-3xl bg-white rounded-md shadow-sm border border-neutral-200 px-7 sm:px-12 py-9 sm:py-12 min-h-[600px]">
                    <header className="pb-5 mb-6 border-b border-neutral-200">
                      <p className="text-xs font-mono-tabular uppercase tracking-wider text-neutral-500">
                        Tab: {activeTab.title} ·{" "}
                        {activeTab.wordCount.toLocaleString()} words
                      </p>
                      <h1 className="text-2xl sm:text-3xl font-bold text-neutral-950 mt-1">
                        {doc.title}
                      </h1>
                    </header>

                    {activeTab.nodes.length > 0 ? (
                      <div>
                        {activeTab.nodes.map((node, i) =>
                          renderStructuralNode(node, i)
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-neutral-500 italic">
                        This tab currently has no text content.
                      </p>
                    )}
                  </article>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Signature Right-Side Black Vertical Scrollbar Track with Light-Gray Thumb matching PDF */}
      <div
        ref={trackRef}
        onClick={(e) => handleTrackPointer(e.clientY)}
        aria-label="Document scroll track"
        role="scrollbar"
        aria-valuenow={Math.round(thumbTopRatio * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="w-5 sm:w-6 bg-black rounded-full p-1 relative shrink-0 cursor-pointer select-none"
      >
        <div
          onMouseDown={handleThumbDragStart}
          style={{
            top: `calc(${thumbTopRatio * 100}% + 4px)`,
            height: `calc(${thumbHeightRatio * 100}% - 8px)`,
          }}
          className="absolute left-1 right-1 bg-[#CBD4DE] rounded-full cursor-grab active:cursor-grabbing transition-[top] duration-75"
        />
      </div>
    </main>
  );
};
