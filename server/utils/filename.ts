const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function sanitizeSegment(input: string): string {
  return input
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
}

function getExtension(mimeType: string, originalName: string): string {
  if (MIME_TO_EXT[mimeType]) {
    return MIME_TO_EXT[mimeType];
  }
  const dotIdx = originalName.lastIndexOf('.');
  if (dotIdx !== -1 && dotIdx < originalName.length - 1) {
    const ext = originalName
      .slice(dotIdx + 1)
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase();
    if (ext) return ext;
  }
  return 'bin';
}

function getIdProofShortLabel(idProofType: string | null): string {
  switch (idProofType) {
    case 'Aadhaar Card':
      return 'Aadhaar';
    case 'PAN Card':
      return 'PAN_Card';
    case 'Driving Licence':
      return 'Driving_Licence';
    case 'Voter ID Card':
      return 'Voter_ID';
    default:
      return 'Identity_Proof';
  }
}

export function buildDocumentDownloadFilename(params: {
  studentName: string;
  kind: 'PHOTO' | 'ID_FRONT' | 'ID_BACK';
  idProofType: string | null;
  mimeType: string;
  originalName: string;
}): string {
  const safeName = sanitizeSegment(params.studentName) || 'Student';
  const ext = getExtension(params.mimeType, params.originalName);

  if (params.kind === 'PHOTO') {
    return `${safeName}_Profile_Photo.${ext}`;
  }

  const docLabel = getIdProofShortLabel(params.idProofType);
  if (params.idProofType === 'PAN Card' && params.kind === 'ID_FRONT') {
    return `${safeName}_${docLabel}.${ext}`;
  }

  const sideLabel = params.kind === 'ID_FRONT' ? 'Front' : 'Back';
  return `${safeName}_${docLabel}_${sideLabel}.${ext}`;
}
