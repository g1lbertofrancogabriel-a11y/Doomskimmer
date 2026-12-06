const EXTENSION_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export const ACCEPTED_FILE_EXTENSIONS = ".pdf,.docx,.xlsx,.pptx";
export const MAX_CLIENT_FILE_BYTES = 28 * 1024 * 1024;

export function resolveSupportedMimeType(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (EXTENSION_TO_MIME[ext]) {
    return EXTENSION_TO_MIME[ext];
  }
  if (Object.values(EXTENSION_TO_MIME).includes(file.type)) {
    return file.type;
  }
  return null;
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      if (commaIdx === -1) {
        reject(new Error("Failed to encode file data."));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error("Failed to read selected file."));
    reader.readAsDataURL(file);
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
