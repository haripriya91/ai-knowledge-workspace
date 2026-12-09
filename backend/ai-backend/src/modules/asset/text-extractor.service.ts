import { BadRequestException, Injectable } from '@nestjs/common';
import { TextDecoder } from 'util';
import { extname } from 'path';
import { fromBuffer, Entry } from 'yauzl';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { PdfExtractorService } from '../ai/pdf-extractor.service';
export const MAX_SOURCE_TEXT = 120000;
export const SOURCE_MIME = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  text: 'text/plain; charset=utf-8',
};
@Injectable()
export class TextExtractorService {
  constructor(private readonly pdf: PdfExtractorService) {}
  normalize(text: string): string {
    const value = text
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .trim();
    if (!value || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))
      throw new BadRequestException('Use readable, non-empty plain text.');
    if (value.length > MAX_SOURCE_TEXT)
      throw new BadRequestException(
        'Sources support up to 120,000 characters. Shorten this source.',
      );
    return value;
  }
  async extract(file?: Express.Multer.File) {
    if (!file?.buffer?.length || file.buffer.length > 5 * 1024 * 1024)
      throw new BadRequestException(
        'Choose a PDF, DOCX or UTF-8 TXT file up to 5 MB.',
      );
    const extension = extname(file.originalname).toLowerCase();
    let type: 'pdf' | 'docx' | 'text', text: string;
    if (
      extension === '.pdf' &&
      file.buffer.subarray(0, 1024).includes(Buffer.from('%PDF-'))
    ) {
      type = 'pdf';
      text = await this.pdf.extractBuffer(file.buffer);
    } else if (
      extension === '.docx' &&
      file.buffer.length >= 4 &&
      file.buffer.readUInt16LE(0) === 0x4b50
    ) {
      type = 'docx';
      text = await this.docx(file.buffer);
    } else if (extension === '.txt') {
      type = 'text';
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer);
      } catch {
        throw new BadRequestException('TXT files must use UTF-8 encoding.');
      }
    } else
      throw new BadRequestException(
        'Unsupported file contents. Use a PDF, DOCX or UTF-8 TXT file.',
      );
    return { type, text: this.normalize(text), mime: SOURCE_MIME[type] };
  }
  private async docx(buffer: Buffer): Promise<string> {
    const files = await new Promise<Map<string, Buffer>>((resolve, reject) => {
      fromBuffer(
        buffer,
        { lazyEntries: true, validateEntrySizes: true, strictFileNames: true },
        (error, zip) => {
          if (error || !zip)
            return reject(
              new BadRequestException('This DOCX archive is unreadable.'),
            );
          let count = 0,
            expanded = 0,
            ended = false;
          const result = new Map<string, Buffer>();
          const fail = () => {
            if (!ended) {
              ended = true;
              zip.close();
              reject(
                new BadRequestException(
                  'Unsupported or oversized DOCX archive.',
                ),
              );
            }
          };
          zip.on('error', fail);
          zip.on('end', () => {
            if (!ended) {
              ended = true;
              zip.close();
              resolve(result);
            }
          });
          zip.on('entry', (entry: Entry) => {
            if (ended) return;
            expanded += entry.uncompressedSize;
            if (
              ++count > 1000 ||
              expanded > 32 * 1024 * 1024 ||
              entry.generalPurposeBitFlag & 1 ||
              /vbaProject|\.bin$/i.test(entry.fileName)
            )
              return fail();
            if (
              !['word/document.xml', '[Content_Types].xml'].includes(
                entry.fileName,
              )
            ) {
              zip.readEntry();
              return;
            }
            if (
              entry.uncompressedSize > 2 * 1024 * 1024 ||
              result.has(entry.fileName)
            )
              return fail();
            zip.openReadStream(entry, (err, stream) => {
              if (err || !stream) return fail();
              const chunks: Buffer[] = [];
              let size = 0;
              stream.on('error', fail);
              stream.on('data', (chunk) => {
                size += chunk.length;
                if (size > 2 * 1024 * 1024) {
                  stream.destroy();
                  fail();
                } else chunks.push(chunk);
              });
              stream.on('end', () => {
                if (!ended) {
                  result.set(entry.fileName, Buffer.concat(chunks));
                  zip.readEntry();
                }
              });
            });
          });
          zip.readEntry();
        },
      );
    });
    const xml = files.get('word/document.xml')?.toString('utf8');
    const types = files.get('[Content_Types].xml')?.toString('utf8');
    if (
      !xml ||
      !types?.includes('wordprocessingml.document.main+xml') ||
      /<!DOCTYPE|<!ENTITY/i.test(xml + types) ||
      XMLValidator.validate(xml) !== true
    )
      throw new BadRequestException(
        'Use a valid DOCX document without macros or custom XML entities.',
      );
    const nodes = new XMLParser({
      preserveOrder: true,
      ignoreAttributes: true,
      trimValues: false,
      parseTagValue: false,
      ignoreDeclaration: true,
    }).parse(xml);
    let text = '';
    const walk = (items: any[], depth = 0) => {
      if (depth > 100)
        throw new BadRequestException('DOCX structure is too deeply nested.');
      for (const node of items)
        for (const [key, value] of Object.entries(node)) {
          const local = key.split(':').pop();
          if (local === 't' && Array.isArray(value))
            text += value.map((v) => v['#text'] ?? '').join('');
          else if (local === 'tab') text += '\t';
          else if (local === 'br' || local === 'cr') text += '\n';
          else if (Array.isArray(value)) {
            walk(value, depth + 1);
            if (local === 'p') text += '\n';
            if (local === 'tc') text += '\t';
          }
          if (text.length > MAX_SOURCE_TEXT)
            throw new BadRequestException(
              'Sources support up to 120,000 characters.',
            );
        }
    };
    walk(nodes);
    return text;
  }
}
