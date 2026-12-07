export interface Workspace {
  id: string;
  name: string;
  description?: string;
  category?: string;
  isPublic: boolean;
  thumbnail?: string;
  createdAt: string;
  assets?: { id: string }[];
}
