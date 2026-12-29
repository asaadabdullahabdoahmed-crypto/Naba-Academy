import { BadRequestException } from '@nestjs/common';

export const LEARNING_MEDIA_MAX_BYTES = 25 * 1024 * 1024;

export interface LearningMediaFile {
  buffer: Buffer;
  size: number;
  mimetype: string;
}

export function validateLearningMedia(file?: LearningMediaFile): {
  contentType: string;
  lessonType: 'document' | 'video';
} {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new BadRequestException('Select a lesson file.');
  }

  const bytes = file.buffer;
  if (
    !bytes.length ||
    bytes.length > LEARNING_MEDIA_MAX_BYTES ||
    file.size !== bytes.length
  ) {
    throw new BadRequestException('The file must be between 1 byte and 25 MiB.');
  }

  if (
    file.mimetype === 'application/pdf' &&
    bytes.subarray(0, 5).toString('ascii') === '%PDF-'
  ) {
    return { contentType: 'application/pdf', lessonType: 'document' };
  }

  if (
    file.mimetype === 'video/mp4' &&
    bytes.length >= 12 &&
    bytes.subarray(4, 8).toString('ascii') === 'ftyp'
  ) {
    return { contentType: 'video/mp4', lessonType: 'video' };
  }

  if (
    file.mimetype === 'video/webm' &&
    bytes.length >= 4 &&
    bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
  ) {
    return { contentType: 'video/webm', lessonType: 'video' };
  }

  throw new BadRequestException('Only matching PDF, MP4 and WebM files are supported.');
}
