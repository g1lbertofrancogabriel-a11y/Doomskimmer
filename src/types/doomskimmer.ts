export type ConsistencyRating =
  | "S"
  | "A+"
  | "A"
  | "A-"
  | "B+"
  | "B"
  | "B-"
  | "C+"
  | "C"
  | "C-"
  | "D+"
  | "D"
  | "D-"
  | "F";

export type FactCheckVerdict =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "DISPUTED"
  | "UNVERIFIABLE";

export interface FactCheckClaim {
  claim: string;
  verdict: FactCheckVerdict;
  explanation: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface FactCheckInfo {
  overallVerdict: FactCheckVerdict;
  summary: string;
  claims: FactCheckClaim[];
  sources: GroundingSource[];
  searchQueries: string[];
  checkedAt: string;
}

export interface TextRunNode {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  linkUrl?: string;
}

export type StructuralNode =
  | {
      kind: "heading";
      level: number;
      runs: TextRunNode[];
    }
  | {
      kind: "paragraph";
      runs: TextRunNode[];
      isBullet?: boolean;
    }
  | {
      kind: "table";
      rows: TextRunNode[][][];
    }
  | {
      kind: "divider";
    };

export interface DocumentTabInfo {
  tabId: string;
  title: string;
  index: number;
  nestingLevel: number;
  wordCount: number;
  plainText: string;
  nodes: StructuralNode[];
}

export interface DocumentEditabilityInfo {
  canEdit: boolean | null;
  canComment: boolean | null;
  isPublicEditable: boolean | null;
  permissionSummary: string;
}

export interface GoogleDocData {
  documentId: string;
  title: string;
  revisionId?: string;
  tabs: DocumentTabInfo[];
  embedUrl: string;
  openUrl: string;
  editability: DocumentEditabilityInfo;
  fetchedAt: string;
}

export interface AnalyzeResult {
  mainTopic: string;
  purpose: string;
  keyClaims: string[];
  structureSummary: string;
  aiPerception: string;
  conciseInterpretation: string;
  factCheck: FactCheckInfo;
}

export interface ConsistencySuggestion {
  id: string;
  issueArea: string;
  currentObservation: string;
  adjustment: string;
  consistencyImpact: string;
  projectedRatingShift: string;
}

export interface ConsistencyResult {
  rating: ConsistencyRating;
  ratingRationale: string;
  feedback: string;
  spokenSummary: string;
  suggestions: ConsistencySuggestion[];
}

export interface UploadedFileStructuredItem {
  label: string;
  value: string;
}

export interface UploadedFileQaItem {
  id: string;
  question: string;
  answer: string;
  askedAt: string;
}

export interface UploadedFileData {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  summary: string;
  keyPoints: string[];
  structuredData: UploadedFileStructuredItem[];
  extractedText: string;
  base64Data?: string;
  geminiFileUri?: string;
  previewObjectUrl?: string;
  uploadedAt: string;
}

export interface SyncErrorInfo {
  code:
    | "INVALID_URL"
    | "AUTH_REQUIRED"
    | "PERMISSION_DENIED"
    | "NOT_FOUND"
    | "NON_EDITABLE"
    | "NETWORK_ERROR"
    | "API_DISABLED"
    | "INVALID_FILE";
  title: string;
  message: string;
  hint?: string;
}

export interface AuthUserInfo {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}
