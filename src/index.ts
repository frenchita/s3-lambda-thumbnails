import { Readable } from 'node:stream';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { S3Handler } from 'aws-lambda';
import sharp from 'sharp';

const s3 = new S3Client({});
const inputPrefix = 'uploads/';
const maxBytes = 10 * 1024 * 1024;
const maxPixels = 24_000_000;

export const handler: S3Handler = async (event) => {
  const outputBucket = process.env.OUTPUT_BUCKET;
  if (!outputBucket) throw new Error('Missing OUTPUT_BUCKET');

  for (const record of event.Records ?? []) {
    const bucket = record.s3.bucket.name;
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));
    if (bucket === outputBucket || !key.startsWith(inputPrefix)) continue;

    const outputKey = `thumbnails/${key.slice(inputPrefix.length)}.jpg`;
    if (record.s3.object.size > maxBytes || Buffer.byteLength(outputKey) > 1024) {
      console.warn('Skipping input outside size or key limits', { bucket, key });
      continue;
    }

    const { Body, ContentLength } = await s3.send(new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      IfMatch: `"${record.s3.object.eTag}"`,
    }));
    if (!Body) throw new Error('S3 returned no object body');
    if (ContentLength === undefined || ContentLength > maxBytes) {
      if (Body instanceof Readable) Body.destroy();
      console.warn('Skipping input outside byte limit', { bucket, key, ContentLength });
      continue;
    }

    const bytes = await Body.transformToByteArray();
    const image = sharp(bytes, { limitInputPixels: maxPixels });
    const { format } = await image.metadata();
    if (format !== 'jpeg' && format !== 'png') {
      console.warn('Skipping unsupported image format', { bucket, key, format });
      continue;
    }

    const thumbnail = await image.rotate()
      .resize(320, 320, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82 })
      .toBuffer();

    await s3.send(new PutObjectCommand({
      Bucket: outputBucket,
      Key: outputKey,
      Body: thumbnail,
      ContentType: 'image/jpeg',
    }));
    console.info('Thumbnail written', { bucket, key, outputBucket, outputKey });
  }
};
