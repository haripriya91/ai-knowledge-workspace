import { readFileSync } from 'fs';
import { join } from 'path';
import { TextExtractorService } from './text-extractor.service';
const file = (name: string, buffer: Buffer) =>
  ({
    originalname: name,
    buffer,
    size: buffer.length,
    mimetype: 'untrusted/client-type',
  }) as Express.Multer.File;
const fixture = (name: string) =>
  file(name, readFileSync(join(__dirname, '../../../test/fixtures', name)));
describe('Document input extraction', () => {
  const pdf = {
    extractBuffer: jest.fn().mockResolvedValue('Extracted PDF source text.'),
  };
  const service = new TextExtractorService(pdf as any);
  it('extracts DOCX paragraphs, tables, XML entities and multilingual text', async () => {
    const result = await service.extract(fixture('sample.docx'));
    expect(result.type).toBe('docx');
    expect(result.text).toContain('metadata & study');
    expect(result.text).toContain('കേരളം');
  });
  it.each(['entity.docx', 'macro.docx', 'large.docx'])(
    'rejects unsafe archive %s',
    async (name) => {
      await expect(service.extract(fixture(name))).rejects.toThrow();
    },
  );
  it('rejects corrupt and very short DOCX bytes without a range error', async () => {
    await expect(
      service.extract(file('bad.docx', Buffer.from('P'))),
    ).rejects.toThrow('Unsupported file');
    await expect(
      service.extract(file('bad.docx', Buffer.from('PKnot a valid zip'))),
    ).rejects.toThrow('unreadable');
  });
  it('accepts UTF-8 BOM, normalises line endings, and preserves text', async () => {
    const result = await service.extract(
      file('notes.txt', Buffer.from('\uFEFFHello\r\nMünchen കേരളം')),
    );
    expect(result.text).toBe('Hello\nMünchen കേരളം');
    expect(result.mime).toContain('text/plain');
  });
  it.each([
    Buffer.from([0xff, 0xfe, 0x61]),
    Buffer.from('binary\0data'),
    Buffer.from('  \n '),
  ])('rejects invalid or empty TXT content', async (bytes) => {
    await expect(service.extract(file('bad.txt', bytes))).rejects.toThrow();
  });
  it('enforces the character limit without silently truncating', () => {
    expect(service.normalize('a'.repeat(120000))).toHaveLength(120000);
    expect(() => service.normalize('a'.repeat(120001))).toThrow('120,000');
  });
  it('keeps PDF extraction on the existing PDF.js path', async () => {
    expect(
      (await service.extract(file('source.pdf', Buffer.from('%PDF-1.7 data'))))
        .type,
    ).toBe('pdf');
    expect(pdf.extractBuffer).toHaveBeenCalled();
  });
});
