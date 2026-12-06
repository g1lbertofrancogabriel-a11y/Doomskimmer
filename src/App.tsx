import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Header } from "./components/Header";
import { OnboardingGuide } from "./components/OnboardingGuide";
import { DocumentCanvas } from "./components/DocumentCanvas";
import { TabSelectionDialog } from "./components/TabSelectionDialog";
import { BottomControlTray } from "./components/BottomControlTray";
import { ProgressBar } from "./components/ProgressBar";
import { AnalyzeModal } from "./components/AnalyzeModal";
import { ConsistencyModal } from "./components/ConsistencyModal";
import {
  googleSignIn,
  googleSignOut,
  initAuth,
  invalidateCachedAccessToken,
  getCachedAccessToken,
} from "./services/googleAuth";
import {
  fetchGoogleDoc,
  GoogleDocsConnectorError,
  parseGoogleDocId,
} from "./services/googleDocs";
import {
  analyzeUploadedFile,
  askUploadedFile,
  runConceptAnalysis,
  runConsistencyCheck,
} from "./services/analysisService";
import {
  MAX_CLIENT_FILE_BYTES,
  readFileAsBase64,
  resolveSupportedMimeType,
} from "./services/fileUpload";
import {
  ttsController,
  type TtsEngineMode,
  type TtsPlaybackState,
} from "./services/ttsService";
import type {
  AnalyzeResult,
  AuthUserInfo,
  ConsistencyResult,
  GoogleDocData,
  SyncErrorInfo,
  UploadedFileData,
  UploadedFileQaItem,
} from "./types/doomskimmer";

export default function App() {
  // Pre-entry guide visible before entry
  const [isGuideOpen, setIsGuideOpen] = useState(true);

  // Google Workspace Auth state (token strictly in-memory via googleAuth.ts)
  const [user, setUser] = useState<AuthUserInfo | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Sync & Google Doc state
  const [linkInput, setLinkInput] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<SyncErrorInfo | null>(null);
  const [doc, setDoc] = useState<GoogleDocData | null>(null);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [isTabDialogOpen, setIsTabDialogOpen] = useState(false);

  // Uploaded Document/File state (.pdf, .docx, .xlsx, .pptx)
  const [uploadedFile, setUploadedFile] = useState<UploadedFileData | null>(null);
  const [fileQaHistory, setFileQaHistory] = useState<UploadedFileQaItem[]>([]);
  const [isAskingFile, setIsAskingFile] = useState(false);
  const [fileQaError, setFileQaError] = useState<string | null>(null);

  // Bottom control tray state: collapsed on initial entry (PDF Page 1), expands on click or sync (PDF Page 2)
  const [isTrayExpanded, setIsTrayExpanded] = useState(false);

  // Analyze state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeResult, setAnalyzeResult] = useState<AnalyzeResult | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [isAnalyzeModalOpen, setIsAnalyzeModalOpen] = useState(false);

  // Consistency Check state
  const [isCheckingConsistency, setIsCheckingConsistency] = useState(false);
  const [consistencyResult, setConsistencyResult] =
    useState<ConsistencyResult | null>(null);
  const [consistencyError, setConsistencyError] = useState<string | null>(null);
  const [isConsistencyModalOpen, setIsConsistencyModalOpen] = useState(false);

  // Audio / TTS state
  const [playbackState, setPlaybackState] = useState<TtsPlaybackState>("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [engineMode, setEngineMode] = useState<TtsEngineMode>("synth");

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setAccessToken(token);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    ttsController.setCallbacks({
      onStateChange: setPlaybackState,
    });
    return () => {
      ttsController.stop();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (uploadedFile?.previewObjectUrl) {
        URL.revokeObjectURL(uploadedFile.previewObjectUrl);
      }
    };
  }, [uploadedFile?.previewObjectUrl]);

  const activeTab = useMemo(() => {
    if (!doc) return null;
    return (
      doc.tabs.find((t) => t.tabId === activeTabId) || doc.tabs[0] || null
    );
  }, [doc, activeTabId]);

  const activeContentPayload = useMemo(() => {
    if (doc && activeTab) {
      return {
        title: doc.title,
        tabTitle: activeTab.title,
        content: activeTab.plainText,
      };
    }
    if (uploadedFile) {
      return {
        title: uploadedFile.fileName,
        tabTitle: "Uploaded File",
        content:
          uploadedFile.extractedText ||
          `${uploadedFile.summary}\n\n${uploadedFile.keyPoints.join("\n")}`,
      };
    }
    return null;
  }, [doc, activeTab, uploadedFile]);

  const performDocSync = useCallback(
    async (rawUrl: string, tokenOverride?: string) => {
      const parsed = parseGoogleDocId(rawUrl);
      if (!parsed.isValid || !parsed.documentId) {
        setSyncError(
          parsed.error || {
            code: "INVALID_URL",
            title: "Invalid Link",
            message: "Please enter a valid Google Docs URL.",
          }
        );
        return;
      }

      let token = tokenOverride || accessToken || getCachedAccessToken();
      if (!token) {
        setIsLoggingIn(true);
        try {
          const authRes = await googleSignIn();
          setUser(authRes.user);
          setAccessToken(authRes.accessToken);
          token = authRes.accessToken;
        } catch (err) {
          setSyncError({
            code: "AUTH_REQUIRED",
            title: "Google Sign-In Required",
            message:
              err instanceof Error
                ? err.message
                : "Please sign in with Google to access Google Docs.",
          });
          return;
        } finally {
          setIsLoggingIn(false);
        }
      }

      setIsSyncing(true);
      setSyncError(null);
      setIsTabDialogOpen(false);
      setAnalyzeResult(null);
      setConsistencyResult(null);
      setUploadedFile(null);
      setFileQaHistory([]);

      try {
        const fetched = await fetchGoogleDoc(parsed.documentId, token);
        setDoc(fetched);
        if (fetched.tabs.length > 1) {
          setActiveTabId(fetched.tabs[0].tabId);
          setIsTabDialogOpen(true);
        } else {
          setActiveTabId(fetched.tabs[0]?.tabId || null);
          setIsTabDialogOpen(false);
        }
        setIsTrayExpanded(true);
      } catch (err) {
        if (err instanceof GoogleDocsConnectorError) {
          if (err.info.code === "AUTH_REQUIRED") {
            invalidateCachedAccessToken();
            setAccessToken(null);
          }
          setSyncError(err.info);
        } else {
          setSyncError({
            code: "NETWORK_ERROR",
            title: "Sync Failed",
            message:
              err instanceof Error
                ? err.message
                : "Failed to synchronize Google Document.",
          });
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [accessToken]
  );

  const handleUploadFile = async (file: File) => {
    const mimeType = resolveSupportedMimeType(file);
    if (!mimeType) {
      setSyncError({
        code: "INVALID_FILE",
        title: "Unsupported File Format",
        message:
          "Only PDF (.pdf), Word (.docx), Excel (.xlsx), and PowerPoint (.pptx) files are supported.",
      });
      return;
    }

    if (file.size > MAX_CLIENT_FILE_BYTES) {
      setSyncError({
        code: "INVALID_FILE",
        title: "File Too Large",
        message: "Please upload a document smaller than 28 MB.",
      });
      return;
    }

    setIsSyncing(true);
    setSyncError(null);
    setDoc(null);
    setActiveTabId(null);
    setIsTabDialogOpen(false);
    setAnalyzeResult(null);
    setConsistencyResult(null);
    setFileQaHistory([]);
    setFileQaError(null);

    try {
      const base64Data = await readFileAsBase64(file);
      const analyzed = await analyzeUploadedFile({
        fileName: file.name,
        mimeType,
        base64Data,
      });

      const previewObjectUrl =
        mimeType === "application/pdf" ? URL.createObjectURL(file) : undefined;

      setUploadedFile({
        ...analyzed,
        sizeBytes: analyzed.sizeBytes || file.size,
        base64Data: analyzed.geminiFileUri ? undefined : base64Data,
        previewObjectUrl,
        uploadedAt: new Date().toISOString(),
      });
      setIsTrayExpanded(true);
    } catch (err) {
      setSyncError({
        code: "INVALID_FILE",
        title: "File Analysis Failed",
        message:
          err instanceof Error
            ? err.message
            : "Could not process the uploaded file.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAskFile = async (question: string) => {
    if (!uploadedFile) return;
    setIsAskingFile(true);
    setFileQaError(null);

    try {
      const answer = await askUploadedFile({
        fileName: uploadedFile.fileName,
        mimeType: uploadedFile.mimeType,
        base64Data: uploadedFile.base64Data,
        geminiFileUri: uploadedFile.geminiFileUri,
        question,
      });
      setFileQaHistory((prev) => [
        {
          id: `${Date.now()}`,
          question,
          answer,
          askedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    } catch (err) {
      setFileQaError(
        err instanceof Error
          ? err.message
          : "Unable to answer question from uploaded file."
      );
    } finally {
      setIsAskingFile(false);
    }
  };

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    try {
      const authRes = await googleSignIn();
      setUser(authRes.user);
      setAccessToken(authRes.accessToken);
      if (syncError?.code === "AUTH_REQUIRED" && linkInput.trim()) {
        await performDocSync(linkInput, authRes.accessToken);
      } else {
        setSyncError(null);
      }
    } catch (err) {
      setSyncError({
        code: "AUTH_REQUIRED",
        title: "Google Sign-In Cancelled or Failed",
        message:
          err instanceof Error
            ? err.message
            : "Unable to complete Google Workspace sign-in.",
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await googleSignOut();
    setUser(null);
    setAccessToken(null);
    setDoc(null);
    setActiveTabId(null);
    setIsTabDialogOpen(false);
    ttsController.stop();
  };

  const handleSyncSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performDocSync(linkInput);
  };

  const handleConfirmTab = (tabId: string) => {
    setActiveTabId(tabId);
    setIsTabDialogOpen(false);
    setAnalyzeResult(null);
    setConsistencyResult(null);
  };

  const handleAnalyze = async () => {
    if (isAnalyzing) return;
    if (!activeContentPayload) {
      setSyncError({
        code: "INVALID_URL",
        title: "No Document Synchronized",
        message:
          "Paste a Google Docs link and click SYNC, or upload a PDF, Word, Excel, or PowerPoint file first.",
      });
      return;
    }
    ttsController.stop();
    setIsAnalyzing(true);
    if (!isAnalyzeModalOpen) {
      setAnalyzeError(null);
    }

    try {
      const result = await runConceptAnalysis(activeContentPayload);
      setAnalyzeResult(result);
      setAnalyzeError(null);
      setIsAnalyzeModalOpen(true);
      // Audio TTS only fires on successful analysis
      if (!isMuted) {
        void ttsController.speak(result.conciseInterpretation, engineMode);
      }
    } catch (err) {
      ttsController.stop();
      setAnalyzeResult(null);
      setAnalyzeError(
        err instanceof Error ? err.message : "Failed to analyze document."
      );
      setIsAnalyzeModalOpen(true);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConsistencyCheck = async () => {
    if (isCheckingConsistency) return;
    if (!activeContentPayload) {
      setSyncError({
        code: "INVALID_URL",
        title: "No Document Synchronized",
        message:
          "Paste a Google Docs link and click SYNC, or upload a PDF, Word, Excel, or PowerPoint file first.",
      });
      return;
    }
    ttsController.stop();
    setIsCheckingConsistency(true);
    if (!isConsistencyModalOpen) {
      setConsistencyError(null);
    }

    try {
      const result = await runConsistencyCheck(activeContentPayload);
      setConsistencyResult(result);
      setConsistencyError(null);
      setIsConsistencyModalOpen(true);
      // Audio TTS only fires on successful consistency check
      if (!isMuted) {
        void ttsController.speak(result.spokenSummary, engineMode);
      }
    } catch (err) {
      ttsController.stop();
      setConsistencyResult(null);
      setConsistencyError(
        err instanceof Error
          ? err.message
          : "Failed to run consistency check."
      );
      setIsConsistencyModalOpen(true);
    } finally {
      setIsCheckingConsistency(false);
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    ttsController.setMuted(nextMuted);
  };

  const handleReplayAudio = () => {
    if (isAnalyzeModalOpen && analyzeResult) {
      void ttsController.speak(analyzeResult.conciseInterpretation, engineMode);
    } else if (isConsistencyModalOpen && consistencyResult) {
      void ttsController.speak(consistencyResult.spokenSummary, engineMode);
    } else {
      ttsController.replay(engineMode);
    }
  };

  const handleChangeEngine = (mode: TtsEngineMode) => {
    setEngineMode(mode);
    if (isAnalyzeModalOpen && analyzeResult && !isMuted) {
      void ttsController.speak(analyzeResult.conciseInterpretation, mode);
    } else if (isConsistencyModalOpen && consistencyResult && !isMuted) {
      void ttsController.speak(consistencyResult.spokenSummary, mode);
    }
  };

  const handleCloseAnalyze = () => {
    ttsController.stop();
    setIsAnalyzeModalOpen(false);
  };

  const handleCloseConsistency = () => {
    ttsController.stop();
    setIsConsistencyModalOpen(false);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-white overflow-hidden">
      {/* Top Black Header Bar strictly matching PDF */}
      <Header
        linkValue={linkInput}
        onLinkChange={setLinkInput}
        onSyncSubmit={handleSyncSubmit}
        isSyncing={isSyncing}
        onUploadFile={(file) => void handleUploadFile(file)}
      />

      {/* Light-Gray Document Canvas + Right-Side Black Scrollbar strictly matching PDF */}
      <DocumentCanvas
        doc={doc}
        activeTab={activeTab}
        uploadedFile={uploadedFile}
        fileQaHistory={fileQaHistory}
        isAskingFile={isAskingFile}
        fileQaError={fileQaError}
        isSyncing={isSyncing}
        syncError={syncError}
        user={user}
        isLoggingIn={isLoggingIn}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onRetrySync={() => void performDocSync(linkInput)}
        onOpenTabDialog={() => setIsTabDialogOpen(true)}
        onOpenGuide={() => setIsGuideOpen(true)}
        onUploadFile={(file) => void handleUploadFile(file)}
        onAskFile={(q) => void handleAskFile(q)}
      />

      {/* Bottom-Left Floating Black/Green Control Tray strictly matching PDF Page 1 & Page 2 */}
      <BottomControlTray
        isExpanded={isTrayExpanded}
        onToggleExpand={() => setIsTrayExpanded((prev) => !prev)}
        hasActiveTab={Boolean(activeContentPayload)}
        isAnalyzing={isAnalyzing}
        isCheckingConsistency={isCheckingConsistency}
        onAnalyze={() => void handleAnalyze()}
        onConsistencyCheck={() => void handleConsistencyCheck()}
      />

      {/* Left-Side Multi-Tab Selection Dialog */}
      {doc && doc.tabs.length > 1 && (
        <TabSelectionDialog
          isOpen={isTabDialogOpen}
          docTitle={doc.title}
          tabs={doc.tabs}
          initialTabId={activeTabId}
          onConfirmTab={handleConfirmTab}
          onClose={() => setIsTabDialogOpen(false)}
        />
      )}

      {/* Animated Progress Bar for Consistency Check / Analysis (hidden when retrying inside open modal) */}
      <ProgressBar
        isVisible={isCheckingConsistency && !isConsistencyModalOpen}
        title="Checking Document Consistency"
        stages={[
          "Reading synchronized document structure and headings...",
          "Checking logical coherence and claim alignment...",
          "Evaluating consistency grade (S–F) and adjustment impact...",
        ]}
      />
      <ProgressBar
        isVisible={isAnalyzing && !isAnalyzeModalOpen}
        title="Analyzing Concept & Grounding"
        stages={[
          "Extracting central concept, claims, and purpose...",
          "Cross-referencing document claims with Google Search...",
          "Formulating AI perception, fact check, and spoken readout...",
        ]}
      />

      {/* Pre-Entry 8-Step Onboarding Guide */}
      <OnboardingGuide
        isOpen={isGuideOpen}
        hasToken={Boolean(accessToken)}
        isLoggingIn={isLoggingIn}
        onSignIn={handleSignIn}
        onDismiss={() => setIsGuideOpen(false)}
      />

      {/* Analyze Perception & Fact Check Modal + Robotic Audio */}
      <AnalyzeModal
        isOpen={isAnalyzeModalOpen}
        docTitle={activeContentPayload?.title || "Document"}
        tabTitle={activeContentPayload?.tabTitle || "Tab"}
        result={analyzeResult}
        error={analyzeError}
        isRetrying={isAnalyzing}
        playbackState={playbackState}
        isMuted={isMuted}
        engineMode={engineMode}
        onClose={handleCloseAnalyze}
        onRetry={() => void handleAnalyze()}
        onToggleMute={handleToggleMute}
        onReplay={handleReplayAudio}
        onStopAudio={() => ttsController.stop()}
        onChangeEngine={handleChangeEngine}
      />

      {/* Consistency Check Rating & Suggestions Modal + Robotic Audio */}
      <ConsistencyModal
        isOpen={isConsistencyModalOpen}
        docTitle={activeContentPayload?.title || "Document"}
        tabTitle={activeContentPayload?.tabTitle || "Tab"}
        result={consistencyResult}
        error={consistencyError}
        isRetrying={isCheckingConsistency}
        playbackState={playbackState}
        isMuted={isMuted}
        engineMode={engineMode}
        onClose={handleCloseConsistency}
        onRetry={() => void handleConsistencyCheck()}
        onToggleMute={handleToggleMute}
        onReplay={handleReplayAudio}
        onStopAudio={() => ttsController.stop()}
        onChangeEngine={handleChangeEngine}
      />
    </div>
  );
}
