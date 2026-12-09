import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

@Injectable()
export class S3Service {
  private client = new S3Client({
    region: process.env.AWS_REGION || 'eu-central-1',
  });
  private get bucket(): string {
    if (!process.env.AWS_S3_BUCKET)
      throw new ServiceUnavailableException(
        'Set AWS_S3_BUCKET and local AWS credentials/profile to use PDF storage.',
      );
    return process.env.AWS_S3_BUCKET;
  }
  async uploadFile(file: Express.Multer.File): Promise<string> {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `assets/${randomUUID()}-${safeName}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        ContentDisposition:
          file.mimetype === 'application/pdf' ? 'inline' : 'attachment',
      }),
    );
    return key;
  }
  async getSignedUrl(key: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: 300 },
    );
  }
  async deleteFile(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
  async getBuffer(key: string): Promise<Buffer> {
    const result = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!result.Body)
      throw new ServiceUnavailableException('Stored PDF is empty.');
    return Buffer.from(await result.Body.transformToByteArray());
  }
}
