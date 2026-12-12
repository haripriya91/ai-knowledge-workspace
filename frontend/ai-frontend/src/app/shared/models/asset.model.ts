export interface Asset {
  finalUrl?: string;
  sourceTitle?: string;
  sourceAuthor?: string;
  sourcePublisher?: string;
  sourceLicense?: string;
  sourceLicenseUrl?: string;
  fetchedAt?: string;
  id: string;
  name: string;
  type: string;
  contentVersion?: number;
  url?: string;
  filePath?: string;
  userId?: string;
  workspaceId: string;
  isPublic: boolean;
  fileUrl?: string;
}
