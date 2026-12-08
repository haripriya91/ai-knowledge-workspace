import { BadRequestException, Injectable } from '@nestjs/common';
import { S3Service } from '../../common/storage/s3.service';
import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';

@Injectable()
export class PdfExtractorService {
  constructor(private readonly s3Service: S3Service) {}
  async extract(fileKey: string): Promise<string> { return this.extractBuffer(await this.s3Service.getBuffer(fileKey)); }
  async extractBuffer(buffer: Buffer): Promise<string> {
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    let pdf: Awaited<ReturnType<typeof getDocument>['promise']> | undefined;
    try {
      pdf = await getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise;
      if (pdf.numPages > 100) throw new BadRequestException('Use a PDF with no more than 100 pages.');
      const pages: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map((item: TextItem | TextMarkedContent) => 'str' in item ? item.str : '').join(' '));
      }
      const text = pages.join('\n').trim();
      if (text.length < 20) throw new BadRequestException('No readable text found. Use a text-based PDF; scanned PDFs need OCR, which is not included.');
      if (text.length > 120000) throw new BadRequestException('Document is too long. Use a shorter PDF (up to 120,000 extracted characters).');
      return text;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Could not read this PDF. Check that it is valid and not password-protected.');
    } finally { await pdf?.destroy(); }
  }
}
