import type {
  DocumentEditabilityInfo,
  DocumentTabInfo,
  GoogleDocData,
  StructuralNode,
  SyncErrorInfo,
  TextRunNode,
} from "../types/doomskimmer";

export interface ParsedDocLink {
  isValid: boolean;
  documentId: string | null;
  error?: SyncErrorInfo;
}

const RAW_ID_PATTERN = /^[a-zA-Z0-9_-]{20,120}$/;
const DOCS_PATH_PATTERN = /\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{15,120})/;

export function parseGoogleDocId(rawInput: string): ParsedDocLink {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      isValid: false,
      documentId: null,
      error: {
        code: "INVALID_URL",
        title: "Missing Document Link",
        message: "Paste a Google Docs URL before clicking SYNC.",
        hint: "Example: https://docs.google.com/document/d/your-document-id/edit",
      },
    };
  }

  if (RAW_ID_PATTERN.test(trimmed)) {
    return { isValid: true, documentId: trimmed };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    return {
      isValid: false,
      documentId: null,
      error: {
        code: "INVALID_URL",
        title: "Invalid Google Docs Link",
        message: "The pasted text is not a valid URL or Google Document ID.",
        hint: "Copy the full link from Google Docs (docs.google.com/document/d/...).",
      },
    };
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (host !== "docs.google.com" && !host.endsWith(".docs.google.com")) {
    return {
      isValid: false,
      documentId: null,
      error: {
        code: "INVALID_URL",
        title: "Unsupported URL Domain",
        message: "Only Google Docs links from docs.google.com are supported.",
        hint: "Open your file in Google Docs, copy its share link, and paste it here.",
      },
    };
  }

  if (
    parsedUrl.pathname.includes("/spreadsheets/") ||
    parsedUrl.pathname.includes("/presentation/") ||
    parsedUrl.pathname.includes("/forms/")
  ) {
    return {
      isValid: false,
      documentId: null,
      error: {
        code: "INVALID_URL",
        title: "Unsupported Google Workspace File",
        message: "This link points to Google Sheets, Slides, or Forms instead of Google Docs.",
        hint: "Please provide a Google Docs (/document/d/...) link.",
      },
    };
  }

  const match = parsedUrl.pathname.match(DOCS_PATH_PATTERN);
  if (!match || !match[1]) {
    return {
      isValid: false,
      documentId: null,
      error: {
        code: "INVALID_URL",
        title: "Document ID Not Found",
        message: "Could not extract a Google Doc ID from the provided link.",
        hint: "Ensure the URL follows docs.google.com/document/d/<DOCUMENT_ID>/edit.",
      },
    };
  }

  return { isValid: true, documentId: match[1] };
}

function safeHref(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return undefined;
  try {
    const u = new URL(rawUrl);
    if (u.protocol === "http:" || u.protocol === "https:") {
      return u.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

interface RawParagraphElement {
  textRun?: {
    content?: string;
    textStyle?: {
      bold?: boolean;
      italic?: boolean;
      underline?: boolean;
      link?: { url?: string };
    };
  };
  horizontalRule?: Record<string, unknown>;
}

interface RawStructuralElement {
  paragraph?: {
    elements?: RawParagraphElement[];
    paragraphStyle?: {
      namedStyleType?: string;
    };
    bullet?: Record<string, unknown>;
  };
  table?: {
    tableRows?: Array<{
      tableCells?: Array<{
        content?: RawStructuralElement[];
      }>;
    }>;
  };
}

interface RawTab {
  tabProperties?: {
    tabId?: string;
    title?: string;
    index?: number;
    nestingLevel?: number;
  };
  documentTab?: {
    body?: {
      content?: RawStructuralElement[];
    };
  };
  childTabs?: RawTab[];
}

function extractParagraphRuns(elements: RawParagraphElement[] = []): TextRunNode[] {
  const runs: TextRunNode[] = [];
  for (const el of elements) {
    if (el.textRun && typeof el.textRun.content === "string") {
      const cleaned = el.textRun.content.replace(/\n$/, "");
      if (!cleaned) continue;
      runs.push({
        text: cleaned,
        bold: Boolean(el.textRun.textStyle?.bold),
        italic: Boolean(el.textRun.textStyle?.italic),
        underline: Boolean(el.textRun.textStyle?.underline),
        linkUrl: safeHref(el.textRun.textStyle?.link?.url),
      });
    }
  }
  return runs;
}

function headingLevelFromStyle(namedStyleType?: string): number | null {
  switch (namedStyleType) {
    case "TITLE":
      return 1;
    case "SUBTITLE":
      return 2;
    case "HEADING_1":
      return 1;
    case "HEADING_2":
      return 2;
    case "HEADING_3":
      return 3;
    case "HEADING_4":
      return 4;
    case "HEADING_5":
      return 5;
    case "HEADING_6":
      return 6;
    default:
      return null;
  }
}

function parseStructuralContent(content: RawStructuralElement[] = []): {
  nodes: StructuralNode[];
  plainText: string;
  wordCount: number;
} {
  const nodes: StructuralNode[] = [];
  const textLines: string[] = [];

  for (const el of content) {
    if (el.paragraph) {
      const hasRule = el.paragraph.elements?.some((pe) => Boolean(pe.horizontalRule));
      if (hasRule) {
        nodes.push({ kind: "divider" });
        continue;
      }

      const runs = extractParagraphRuns(el.paragraph.elements);
      const lineText = runs.map((r) => r.text).join("").trim();
      if (!lineText) continue;

      const headingLevel = headingLevelFromStyle(
        el.paragraph.paragraphStyle?.namedStyleType
      );
      if (headingLevel !== null) {
        nodes.push({ kind: "heading", level: headingLevel, runs });
        textLines.push(lineText);
      } else {
        const isBullet = Boolean(el.paragraph.bullet);
        nodes.push({ kind: "paragraph", runs, isBullet });
        textLines.push(isBullet ? `- ${lineText}` : lineText);
      }
    } else if (el.table?.tableRows) {
      const rows: TextRunNode[][][] = [];
      for (const row of el.table.tableRows) {
        const rowCells: TextRunNode[][] = [];
        const rowText: string[] = [];
        for (const cell of row.tableCells ?? []) {
          const cellRuns: TextRunNode[] = [];
          for (const cellEl of cell.content ?? []) {
            if (cellEl.paragraph) {
              const extracted = extractParagraphRuns(cellEl.paragraph.elements);
              if (extracted.length > 0) {
                if (cellRuns.length > 0) cellRuns.push({ text: " " });
                cellRuns.push(...extracted);
              }
            }
          }
          rowCells.push(cellRuns);
          rowText.push(cellRuns.map((r) => r.text).join("").trim());
        }
        rows.push(rowCells);
        const joined = rowText.filter(Boolean).join(" | ");
        if (joined) textLines.push(joined);
      }
      if (rows.length > 0) {
        nodes.push({ kind: "table", rows });
      }
    }
  }

  const plainText = textLines.join("\n\n");
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  return { nodes, plainText, wordCount };
}

function flattenTabs(rawTabs: RawTab[], fallbackTitle: string): DocumentTabInfo[] {
  const collected: DocumentTabInfo[] = [];

  const visit = (tab: RawTab, idxFallback: number) => {
    const props = tab.tabProperties ?? {};
    const bodyContent = tab.documentTab?.body?.content ?? [];
    const { nodes, plainText, wordCount } = parseStructuralContent(bodyContent);
    collected.push({
      tabId: props.tabId || `tab-${collected.length + 1}`,
      title: props.title?.trim() || `${fallbackTitle} (Tab ${collected.length + 1})`,
      index: typeof props.index === "number" ? props.index : idxFallback,
      nestingLevel: typeof props.nestingLevel === "number" ? props.nestingLevel : 0,
      wordCount,
      plainText,
      nodes,
    });
    if (Array.isArray(tab.childTabs)) {
      tab.childTabs.forEach((child, cIdx) => visit(child, cIdx));
    }
  };

  rawTabs.forEach((tab, idx) => visit(tab, idx));
  return collected;
}

export class GoogleDocsConnectorError extends Error {
  info: SyncErrorInfo;
  constructor(info: SyncErrorInfo) {
    super(info.message);
    this.info = info;
  }
}

export async function fetchGoogleDoc(
  documentId: string,
  accessToken: string
): Promise<GoogleDocData> {
  const docsUrl = `https://docs.googleapis.com/v1/documents/${encodeURIComponent(
    documentId
  )}?includeTabsContent=true`;
  const driveUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    documentId
  )}?fields=id,name,mimeType,webViewLink,capabilities(canEdit,canComment,canCopy),permissions(id,type,role)&supportsAllDrives=true`;

  let docsRes: Response;
  let driveRes: Response | null = null;

  try {
    const [dRes, drRes] = await Promise.all([
      fetch(docsUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      fetch(driveUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => null),
    ]);
    docsRes = dRes;
    driveRes = drRes;
  } catch {
    throw new GoogleDocsConnectorError({
      code: "NETWORK_ERROR",
      title: "Network Connection Failed",
      message: "Unable to reach Google Docs API. Check your internet connection and retry.",
    });
  }

  if (!docsRes.ok) {
    const errPayload = await docsRes.json().catch(() => ({}));
    const apiMessage = errPayload?.error?.message || "";

    if (docsRes.status === 401) {
      throw new GoogleDocsConnectorError({
        code: "AUTH_REQUIRED",
        title: "Google Session Expired",
        message: "Your Google Workspace authorization expired. Please sign in with Google again.",
      });
    }
    if (docsRes.status === 403) {
      if (apiMessage.toLowerCase().includes("has not been used in project") || apiMessage.toLowerCase().includes("disabled")) {
        throw new GoogleDocsConnectorError({
          code: "API_DISABLED",
          title: "Google Docs API Not Enabled",
          message:
            "The Google Docs API must be enabled in your Google Cloud project to read live documents.",
          hint: apiMessage,
        });
      }
      throw new GoogleDocsConnectorError({
        code: "PERMISSION_DENIED",
        title: "Document Access Denied",
        message:
          "You do not have permission to access this Google Doc. Verify the link is shared with your account or set to Anyone with the link (Editor).",
        hint: apiMessage || undefined,
      });
    }
    if (docsRes.status === 404) {
      throw new GoogleDocsConnectorError({
        code: "NOT_FOUND",
        title: "Document Not Found",
        message:
          "No Google Doc exists at that link, or it is private and inaccessible to your signed-in Google account.",
      });
    }
    throw new GoogleDocsConnectorError({
      code: "NETWORK_ERROR",
      title: `Google Docs Error (${docsRes.status})`,
      message: apiMessage || "Failed to retrieve document from Google Docs API.",
    });
  }

  const docJson = await docsRes.json();
  const title: string = docJson.title?.trim() || "Untitled Google Doc";

  let tabs: DocumentTabInfo[] = [];
  if (Array.isArray(docJson.tabs) && docJson.tabs.length > 0) {
    tabs = flattenTabs(docJson.tabs as RawTab[], title);
  } else if (docJson.body?.content) {
    const { nodes, plainText, wordCount } = parseStructuralContent(
      docJson.body.content as RawStructuralElement[]
    );
    tabs = [
      {
        tabId: "default",
        title: "Main Document",
        index: 0,
        nestingLevel: 0,
        wordCount,
        plainText,
        nodes,
      },
    ];
  } else {
    tabs = [
      {
        tabId: "default",
        title: "Main Document",
        index: 0,
        nestingLevel: 0,
        wordCount: 0,
        plainText: "",
        nodes: [],
      },
    ];
  }

  const editability: DocumentEditabilityInfo = {
    canEdit: null,
    canComment: null,
    isPublicEditable: null,
    permissionSummary: "Access verified via Google Docs API",
  };

  if (driveRes && driveRes.ok) {
    const driveJson = await driveRes.json().catch(() => null);
    if (driveJson) {
      const canEdit =
        typeof driveJson.capabilities?.canEdit === "boolean"
          ? driveJson.capabilities.canEdit
          : null;
      const canComment =
        typeof driveJson.capabilities?.canComment === "boolean"
          ? driveJson.capabilities.canComment
          : null;
      const perms = Array.isArray(driveJson.permissions) ? driveJson.permissions : null;
      const isPublicEditable = perms
        ? perms.some(
            (p: { type?: string; role?: string }) =>
              p.type === "anyone" && (p.role === "writer" || p.role === "editor")
          )
        : null;

      editability.canEdit = canEdit;
      editability.canComment = canComment;
      editability.isPublicEditable = isPublicEditable;

      if (canEdit === false) {
        editability.permissionSummary =
          "Read-only access detected. Share link is not editable by your account.";
      } else if (isPublicEditable === false) {
        editability.permissionSummary =
          "Editable by your account, though public 'Anyone with the link can edit' is not active.";
      } else {
        editability.permissionSummary = "Editable document permissions confirmed.";
      }
    }
  }

  return {
    documentId,
    title,
    revisionId: docJson.revisionId,
    tabs,
    embedUrl: `https://docs.google.com/document/d/${encodeURIComponent(
      documentId
    )}/edit?embedded=true`,
    openUrl: `https://docs.google.com/document/d/${encodeURIComponent(documentId)}/edit`,
    editability,
    fetchedAt: new Date().toISOString(),
  };
}
