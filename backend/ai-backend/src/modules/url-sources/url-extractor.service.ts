import { URL_CHAR_LIMIT } from '../../common/source-limits';
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import * as ipaddr from 'ipaddr.js';
import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';

export class UrlImportError extends BadRequestException {
  constructor(
    public readonly reason: string,
    message: string,
  ) {
    super({ code: reason, message });
  }
}
export function checkedUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new UrlImportError(
      'invalid_url',
      'Enter a complete public HTTPS URL.',
    );
  }
  if (
    input.length > 2048 ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    (url.port && url.port !== '443')
  )
    throw new UrlImportError(
      'blocked_url',
      'Only public HTTPS URLs on port 443 without embedded credentials are supported.',
    );
  if (
    isIP(url.hostname.replace(/^\[|\]$/g, '')) ||
    !url.hostname.includes('.') ||
    url.hostname.endsWith('.')
  )
    throw new UrlImportError(
      'blocked_url',
      'Use a public website hostname, not a local address or IP literal.',
    );
  url.hash = '';
  return url;
}
export function publicAddress(address: string): boolean {
  try {
    const parsed = ipaddr.parse(address);
    // Reject mapped IPv4 as well as local, reserved, multicast and transition ranges.
    return parsed.range() === 'unicast';
  } catch {
    return false;
  }
}
export interface ArticleText {
  url: string;
  finalUrl: string;
  title: string;
  text: string;
  author: string | null;
  publisher: string;
  fetchedAt: Date;
}
@Injectable()
export class UrlExtractorService {
  async resolve(host: string) {
    const records = await lookup(host, { all: true, verbatim: true });
    if (
      !records.length ||
      records.some((record) => !publicAddress(record.address))
    )
      throw new UrlImportError(
        'blocked_url',
        'This hostname does not resolve exclusively to public internet addresses.',
      );
    return records[0];
  }
  async download(
    url: URL,
    address: { address: string; family: number },
    timeout: number,
  ): Promise<{
    status: number;
    location?: string;
    type: string;
    body: Buffer;
  }> {
    return new Promise((resolve, reject) => {
      let complete = false;
      const finish = (error?: Error, value?: any) => {
        if (complete) return;
        complete = true;
        clearTimeout(timer);
        error ? reject(error) : resolve(value);
      };
      const req = request(
        url,
        {
          method: 'GET',
          agent: false,
          rejectUnauthorized: true,
          servername: url.hostname,
          family: address.family,
          maxHeaderSize: 16384,
          // TLS SNI and certificate checking still use the hostname. Only DNS is pinned.
          lookup: (_hostname, _options, callback) =>
            callback(null, address.address, address.family),
          headers: {
            'User-Agent':
              'AIKnowledgeWorkspace/1.0 (public article text import)',
            Accept: 'text/html,application/xhtml+xml,text/plain',
            'Accept-Encoding': 'identity',
          },
        },
        (res) => {
          const status = res.statusCode || 0;
          if ([301, 302, 303, 307, 308].includes(status)) {
            res.destroy();
            finish(undefined, {
              status,
              location: res.headers.location,
              type: '',
              body: Buffer.alloc(0),
            });
            return;
          }
          if (status !== 200) {
            res.destroy();
            finish(
              new UrlImportError(
                status === 401 || status === 403
                  ? 'access_denied'
                  : 'fetch_failed',
                `The website returned HTTP ${status}. No content was imported.`,
              ),
            );
            return;
          }
          const type = String(res.headers['content-type'] || '').toLowerCase();
          if (
            !/^(text\/html|application\/xhtml\+xml|text\/plain)(;|$)/.test(type)
          ) {
            res.destroy();
            finish(
              new UrlImportError(
                'unsupported_content',
                'This URL does not return a supported HTML or text article.',
              ),
            );
            return;
          }
          if (
            res.headers['content-encoding'] &&
            res.headers['content-encoding'] !== 'identity'
          ) {
            res.destroy();
            finish(
              new UrlImportError(
                'unsupported_encoding',
                'This website requires unsupported transfer compression.',
              ),
            );
            return;
          }
          if (/charset\s*=\s*["']?(?!utf-8|utf8|us-ascii)[\w-]+/i.test(type)) {
            res.destroy();
            finish(
              new UrlImportError(
                'unsupported_encoding',
                'Only UTF-8 web text is supported.',
              ),
            );
            return;
          }
          let size = 0;
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > 2 * 1024 * 1024) {
              res.destroy();
              finish(
                new UrlImportError(
                  'too_large',
                  'The article response exceeds 2 MB.',
                ),
              );
            } else chunks.push(chunk);
          });
          res.on('end', () =>
            finish(undefined, { status, type, body: Buffer.concat(chunks) }),
          );
          res.on('error', () =>
            finish(
              new UrlImportError(
                'fetch_failed',
                'The website connection ended before content was received.',
              ),
            ),
          );
          res.on('aborted', () =>
            finish(
              new UrlImportError(
                'fetch_failed',
                'The website response was incomplete.',
              ),
            ),
          );
        },
      );
      const timer = setTimeout(() => {
        req.destroy();
        finish(
          new UrlImportError(
            'timeout',
            'The website did not respond within the import time limit.',
          ),
        );
      }, timeout);
      req.on('error', () =>
        finish(
          new UrlImportError(
            'fetch_failed',
            'The website could not be reached securely.',
          ),
        ),
      );
      req.end();
    });
  }
  parse(body: Buffer, type: string, original: URL, final: URL): ArticleText {
    let html: string;
    try {
      html = new TextDecoder('utf-8', { fatal: true }).decode(body);
    } catch {
      throw new UrlImportError(
        'unsupported_encoding',
        'The page is not valid UTF-8 text.',
      );
    }
    let title = final.hostname,
      text = html,
      author: string | null = null;
    if (!type.startsWith('text/plain')) {
      // Default JSDOM does not run scripts or load subresources. Never enable those options.
      if (html.split('<').length > 30000)
        throw new UrlImportError(
          'too_complex',
          'The page markup is too complex to import.',
        );
      const dom = new JSDOM(html, { url: final.href });
      try {
        const doc = dom.window.document;
        if (
          doc.querySelector(
            '[itemprop="isAccessibleForFree"][content="false"]',
          ) ||
          /"isAccessibleForFree"\s*:\s*(false|"false")/i.test(html)
        )
          throw new UrlImportError(
            'restricted_content',
            'The publisher marks this page as restricted. Import an authorised text copy instead.',
          );
        if (
          /^(just a moment|access denied|sign in|log in|captcha)/i.test(
            doc.title.trim(),
          ) ||
          doc.querySelector('input[type="password"]')
        )
          throw new UrlImportError(
            'restricted_content',
            'This page appears to require authentication or an access challenge.',
          );
        doc
          .querySelectorAll('h1,h2,h3,p,li,pre,tr')
          .forEach((element) =>
            element.appendChild(doc.createTextNode('\n\n')),
          );
        const article = new Readability(doc, {
          maxElemsToParse: 30000,
        }).parse();
        if (!article)
          throw new UrlImportError(
            'no_readable_text',
            'No readable article was found. The page may require login or JavaScript.',
          );
        title = article.title || title;
        text = article.textContent || '';
        author = article.byline || null;
      } finally {
        dom.window.close();
      }
    }
    text = text
      .replace(/\r\n?/g, '\n')
      .replace(/[\t ]+/g, ' ')
      .replace(/\n[\t ]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (text.length < 200)
      throw new UrlImportError(
        'no_readable_text',
        'The page has too little readable article text. Paste an authorised copy instead.',
      );
    if (text.length > URL_CHAR_LIMIT)
      throw new UrlImportError(
        'too_large',
        'The extracted article exceeds the 600,000-character URL limit. Use a shorter source.',
      );
    return {
      url: original.href,
      finalUrl: final.href,
      title: title.slice(0, 120),
      text,
      author: author?.slice(0, 200) || null,
      publisher: final.hostname,
      fetchedAt: new Date(),
    };
  }
  async extract(input: string): Promise<ArticleText> {
    const original = checkedUrl(input);
    let current = original;
    const deadline = Date.now() + 15000;
    for (let hop = 0; hop <= 3; hop++) {
      const remaining = deadline - Date.now();
      if (remaining <= 0)
        throw new UrlImportError('timeout', 'The URL import timed out.');
      let address;
      try {
        address = await Promise.race([
          this.resolve(current.hostname),
          new Promise<never>((_, reject) => {
            const t = setTimeout(
              () =>
                reject(new UrlImportError('timeout', 'DNS lookup timed out.')),
              remaining,
            );
            t.unref();
          }),
        ]);
      } catch (error) {
        if (error instanceof UrlImportError) throw error;
        throw new UrlImportError(
          'fetch_failed',
          'The website hostname could not be resolved.',
        );
      }
      const response = await this.download(
        current,
        address,
        Math.max(1, deadline - Date.now()),
      );
      if (response.status >= 300 && response.status < 400) {
        if (!response.location || hop === 3)
          throw new UrlImportError(
            'redirect_limit',
            'This website redirects too many times.',
          );
        let destination: string;
        try {
          destination = new URL(response.location, current).href;
        } catch {
          throw new UrlImportError(
            'invalid_url',
            'The website returned an invalid redirect.',
          );
        }
        current = checkedUrl(destination);
        continue;
      }
      return this.parse(response.body, response.type, original, current);
    }
    throw new ServiceUnavailableException('Import failed.');
  }
}
