import { Prisma } from '@prisma/client';

// Explicit allowlists: never serialize complete public database records.
export const PUBLIC_ASSET_SELECT = {
  id: true,
  name: true,
  type: true,
  url: true,
  workspaceId: true,
  isPublic: true,
} satisfies Prisma.AssetSelect;

export const WORKSPACE_CARD_SELECT = {
  id: true,
  name: true,
  description: true,
  category: true,
  thumbnail: true,
  isPublic: true,
  createdAt: true,
  assets: { select: { id: true } },
} satisfies Prisma.WorkspaceSelect;

export const PUBLIC_WORKSPACE_SELECT = {
  ...WORKSPACE_CARD_SELECT,
  assets: { where: { isPublic: true }, select: PUBLIC_ASSET_SELECT },
} satisfies Prisma.WorkspaceSelect;
