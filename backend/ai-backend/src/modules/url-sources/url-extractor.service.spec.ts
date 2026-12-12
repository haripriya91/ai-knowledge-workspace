import {
  UrlExtractorService,
  checkedUrl,
  publicAddress,
} from './url-extractor.service';
import { lookup } from 'node:dns/promises';
import * as https from 'node:https';
import { EventEmitter } from 'node:events';
jest.mock('node:dns/promises', () => ({ lookup: jest.fn() }));
jest.mock('node:https', () => ({ request: jest.fn() }));
const article =
  '<html><head><title>Learning sources</title></head><body><article><h1>Learning sources</h1>' +
  Array.from(
    { length: 8 },
    () =>
      '<p>Learning from a public article helps people review evidence and understand source material. PostgreSQL stores metadata while S3 stores files.</p>',
  ).join('') +
  '<script>globalThis.BAD=true</script></article></body></html>';
describe('Public URL boundary', () => {
  const service = new UrlExtractorService();
  afterEach(() => {
    jest.restoreAllMocks();
    (https.request as jest.Mock).mockReset();
  });
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '169.254.169.254',
    '172.16.0.1',
    '192.168.1.1',
    '100.64.0.1',
    '0.0.0.0',
    '224.1.1.1',
    '::1',
    '::ffff:8.8.8.8',
    'fc00::1',
    'fe80::1',
    '2001:db8::1',
  ])('rejects non-public destination %s', (address) =>
    expect(publicAddress(address)).toBe(false),
  );
  it('accepts ordinary public IPv4/IPv6 addresses', () => {
    expect(publicAddress('8.8.8.8')).toBe(true);
    expect(publicAddress('2606:4700:4700::1111')).toBe(true);
  });
  it.each([
    'http://example.com',
    'https://user:pass@example.com',
    'https://example.com:8443',
    'https://127.1',
    'https://[::1]',
    'https://localhost',
    'file:///etc/passwd',
  ])('rejects unsafe URL %s', (url) => expect(() => checkedUrl(url)).toThrow());
  it('normalizes fragments and rejects mixed DNS records before a request', async () => {
    expect(checkedUrl('https://example.com/article#part').href).toBe(
      'https://example.com/article',
    );
    (lookup as jest.Mock).mockResolvedValue([
      { address: '8.8.8.8', family: 4 },
      { address: '10.0.0.1', family: 4 },
    ]);
    await expect(service.resolve('example.com')).rejects.toThrow(
      'public internet',
    );
  });
  it('extracts readable text without executing scripts or returning HTML', () => {
    const result = service.parse(
      Buffer.from(article),
      'text/html',
      checkedUrl('https://example.com/a'),
      checkedUrl('https://example.com/a'),
    );
    expect(result.text).toContain('PostgreSQL');
    expect(result.text).not.toContain('<p>');
    expect((globalThis as any).BAD).toBeUndefined();
    expect(result.title).toBe('Learning sources');
  });
  it('rejects restricted, too-short, oversized and invalid UTF-8 content', () => {
    const url = checkedUrl('https://example.com');
    expect(() =>
      service.parse(
        Buffer.from(
          article.replace(
            '<head>',
            '<head><meta itemprop="isAccessibleForFree" content="false">',
          ),
        ),
        'text/html',
        url,
        url,
      ),
    ).toThrow('restricted');
    expect(() =>
      service.parse(Buffer.from('short'), 'text/plain', url, url),
    ).toThrow('little readable');
    expect(() =>
      service.parse(Buffer.from('x'.repeat(600001)), 'text/plain', url, url),
    ).toThrow('600,000');
    expect(() =>
      service.parse(Buffer.from([0xff, 0xff]), 'text/plain', url, url),
    ).toThrow('UTF-8');
  });
  it('retains the complete text of longer articles within the URL extraction cap', () => {
    const url = checkedUrl('https://example.com/long');
    const text = 'START ' + 'x'.repeat(160000) + ' END';
    const result = service.parse(Buffer.from(text), 'text/plain', url, url);
    expect(result.text).toBe(text);
    expect(result.text.endsWith(' END')).toBe(true);
  });
  it('validates redirect destinations rather than following them blindly', async () => {
    jest
      .spyOn(service, 'resolve')
      .mockResolvedValue({ address: '8.8.8.8', family: 4 });
    const download = jest.spyOn(service, 'download').mockResolvedValue({
      status: 302,
      location: 'https://169.254.169.254/latest/meta-data/',
      type: '',
      body: Buffer.alloc(0),
    });
    await expect(service.extract('https://example.com')).rejects.toThrow(
      'IP literal',
    );
    expect(download).toHaveBeenCalledTimes(1);
  });
  it('bounds redirect chains', async () => {
    jest
      .spyOn(service, 'resolve')
      .mockResolvedValue({ address: '8.8.8.8', family: 4 });
    const download = jest.spyOn(service, 'download').mockResolvedValue({
      status: 302,
      location: '/loop',
      type: '',
      body: Buffer.alloc(0),
    });
    await expect(service.extract('https://example.com')).rejects.toThrow(
      'redirect',
    );
    expect(download).toHaveBeenCalledTimes(4);
  });
  function transport(headers: any, chunks: Buffer[], status = 200) {
    return (https.request as jest.Mock).mockImplementation(((
      url: any,
      options: any,
      callback: any,
    ) => {
      const req: any = new EventEmitter();
      req.destroy = jest.fn();
      req.end = () =>
        setImmediate(() => {
          const res: any = new EventEmitter();
          res.headers = headers;
          res.statusCode = status;
          res.destroy = jest.fn();
          callback(res);
          for (const chunk of chunks) res.emit('data', chunk);
          res.emit('end');
        });
      return req;
    }) as any);
  }
  it('pins DNS at connection time and sends no credentials or compression', async () => {
    const mock = transport({ 'content-type': 'text/plain; charset=utf-8' }, [
      Buffer.from('x'.repeat(300)),
    ]);
    await service.download(
      checkedUrl('https://example.com'),
      { address: '8.8.8.8', family: 4 },
      1000,
    );
    const options = (mock.mock.calls[0] as any)[1];
    const callback = jest.fn();
    options.lookup('example.com', {}, callback);
    expect(callback).toHaveBeenCalledWith(null, '8.8.8.8', 4);
    expect(options.agent).toBe(false);
    expect(options.rejectUnauthorized).toBe(true);
    expect(options.servername).toBe('example.com');
    expect(options.family).toBe(4);
    expect(options.headers.Authorization).toBeUndefined();
    expect(options.headers.Cookie).toBeUndefined();
    expect(options.headers['Accept-Encoding']).toBe('identity');
  });
  it('rejects oversized transport responses', async () => {
    transport({ 'content-type': 'text/html' }, [
      Buffer.alloc(2 * 1024 * 1024 + 1),
    ]);
    await expect(
      service.download(
        checkedUrl('https://example.com'),
        { address: '8.8.8.8', family: 4 },
        1000,
      ),
    ).rejects.toThrow('2 MB');
  });
  it('rejects non-article responses without parsing', async () => {
    transport({ 'content-type': 'application/pdf' }, []);
    await expect(
      service.download(
        checkedUrl('https://example.com'),
        { address: '8.8.8.8', family: 4 },
        1000,
      ),
    ).rejects.toThrow('supported HTML');
  });
  it('rejects unexpected compression and access-denied responses', async () => {
    transport({ 'content-type': 'text/html', 'content-encoding': 'gzip' }, []);
    await expect(
      service.download(
        checkedUrl('https://example.com'),
        { address: '8.8.8.8', family: 4 },
        1000,
      ),
    ).rejects.toThrow('compression');
    transport({ 'content-type': 'text/html' }, [], 403);
    await expect(
      service.download(
        checkedUrl('https://example.com'),
        { address: '8.8.8.8', family: 4 },
        1000,
      ),
    ).rejects.toThrow('HTTP 403');
  });
});
