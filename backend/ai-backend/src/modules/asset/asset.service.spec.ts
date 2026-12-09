import { TextExtractorService } from './text-extractor.service';
import { WorkspaceAccessService } from '../../common/access/workspace-access.service';
import { AssetService } from './asset.service';
const file = {
  buffer: Buffer.from('%PDF-1.7 document'),
  size: 20,
  originalname: 'new.pdf',
  mimetype: 'application/pdf',
} as Express.Multer.File;
describe('PDF source lifecycle', () => {
  let db: any, storage: any, pdf: any, service: AssetService;
  beforeEach(() => {
    db = {
      workspace: {
        findUnique: jest.fn().mockResolvedValue({ isPublic: false }),
      },
      workspaceUser: {
        findUnique: jest.fn().mockResolvedValue({ role: 'OWNER' }),
      },
      asset: {
        create: jest.fn(),
        findUnique: jest.fn().mockResolvedValue({
          id: 'a',
          userId: 'u',
          workspaceId: 'w',
          filePath: 'old',
        }),
        update: jest.fn().mockResolvedValue({ id: 'a' }),
        delete: jest.fn(),
      },
    };
    storage = {
      uploadFile: jest.fn().mockResolvedValue('new'),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };
    pdf = { extractBuffer: jest.fn().mockResolvedValue('New PDF content') };
    service = new AssetService(
      db,
      storage,
      new TextExtractorService(pdf),
      new WorkspaceAccessService(db),
    );
  });
  it('rejects fake PDFs before storage upload', async () => {
    await expect(
      service.createAsset(
        'u',
        { workspaceId: 'w', name: 'Bad', type: 'pdf' },
        { ...file, buffer: Buffer.from('not pdf') },
      ),
    ).rejects.toThrow('Unsupported file');
    expect(storage.uploadFile).not.toHaveBeenCalled();
  });
  it('cleans the newly uploaded object if DB creation fails', async () => {
    db.asset.create.mockRejectedValue(new Error('db offline'));
    await expect(
      service.createAsset(
        'u',
        { workspaceId: 'w', name: 'PDF', type: 'pdf' },
        file,
      ),
    ).rejects.toThrow('db offline');
    expect(storage.deleteFile).toHaveBeenCalledWith('new');
  });
  it('replaces extracted content and invalidates every cache', async () => {
    await service.replaceFile('u', 'a', file);
    const change = db.asset.update.mock.calls[0][0].data;
    expect(change.extractedText).toBe('New PDF content');
    expect(change.summaryCache).toBeNull();
    expect(change.flashcardCache).toBeDefined();
    expect(change.quizCache).toBeDefined();
    expect(storage.deleteFile).toHaveBeenCalledWith('old');
  });
  it('keeps the original if replacement upload fails', async () => {
    storage.uploadFile.mockRejectedValue(new Error('upload failed'));
    await expect(service.replaceFile('u', 'a', file)).rejects.toThrow(
      'upload failed',
    );
    expect(storage.deleteFile).not.toHaveBeenCalled();
    expect(db.asset.update).not.toHaveBeenCalled();
  });
  it('removes only the replacement if DB update fails', async () => {
    db.asset.update.mockRejectedValue(new Error('db failed'));
    await expect(service.replaceFile('u', 'a', file)).rejects.toThrow(
      'db failed',
    );
    expect(storage.deleteFile).toHaveBeenCalledWith('new');
    expect(storage.deleteFile).not.toHaveBeenCalledWith('old');
  });
});
