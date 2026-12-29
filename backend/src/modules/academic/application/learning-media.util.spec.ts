import { validateLearningMedia, LEARNING_MEDIA_MAX_BYTES } from './learning-media.util';

describe('Lesson media validation', () => {
  it('accepts a matching PDF signature', () => {
    const buffer = Buffer.from('%PDF-1.7 test');
    expect(validateLearningMedia({
      buffer, size: buffer.length, mimetype: 'application/pdf',
    })).toEqual({
      contentType: 'application/pdf',
      lessonType: 'document',
    });
  });

  it('accepts MP4 and WebM container signatures', () => {
    const mp4 = Buffer.from([0,0,0,20,102,116,121,112,105,115,111,109]);
    expect(validateLearningMedia({
      buffer: mp4, size: mp4.length, mimetype: 'video/mp4',
    }).lessonType).toBe('video');

    const webm = Buffer.from([0x1a,0x45,0xdf,0xa3,0]);
    expect(validateLearningMedia({
      buffer: webm, size: webm.length, mimetype: 'video/webm',
    }).lessonType).toBe('video');
  });

  it('rejects missing, empty, mismatched and oversized files', () => {
    expect(() => validateLearningMedia()).toThrow();
    expect(() => validateLearningMedia({
      buffer: Buffer.alloc(0), size: 0, mimetype: 'application/pdf',
    })).toThrow();

    const fake = Buffer.from('<script>not a PDF</script>');
    expect(() => validateLearningMedia({
      buffer: fake, size: fake.length, mimetype: 'application/pdf',
    })).toThrow();

    const large = Buffer.alloc(LEARNING_MEDIA_MAX_BYTES + 1);
    expect(() => validateLearningMedia({
      buffer: large, size: large.length, mimetype: 'video/mp4',
    })).toThrow();
  });
});
