import { UrlImportService } from './url-sources.module';
describe('URL import permissions and quotas', () => {
  it('does not fetch before authorisation and counts failed attempts against its local quota', async () => {
    const access = {
      requirePrivate: jest
        .fn()
        .mockRejectedValueOnce(new Error('Denied'))
        .mockResolvedValue(undefined),
    };
    const extractor = {
      extract: jest.fn().mockRejectedValue(new Error('Blocked site')),
    };
    const service = new UrlImportService(
      {} as any,
      access as any,
      extractor as any,
    );
    const dto = { workspaceId: 'w', url: 'https://example.com' };
    await expect(service.create('u', dto)).rejects.toThrow('Denied');
    expect(extractor.extract).not.toHaveBeenCalled();
    for (let i = 0; i < 10; i++)
      await expect(service.create('u', dto)).rejects.toThrow('Blocked site');
    await expect(service.create('u', dto)).rejects.toThrow('limit');
    expect(extractor.extract).toHaveBeenCalledTimes(10);
  });
});
