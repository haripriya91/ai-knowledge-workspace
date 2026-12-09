export interface Asset {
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
