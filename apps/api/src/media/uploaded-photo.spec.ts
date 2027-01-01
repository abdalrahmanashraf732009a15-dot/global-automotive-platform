import { isUploadedPhoto, uploadedPhotoRef } from './uploaded-photo';

describe('uploadedPhotoRef', () => {
  it.each([
    '/community/photos/community/u1/a.jpg',
    '/api/community/photos/community/u1/a.jpg',
    '/api/community/photos/community/u1/a.jpg/',
    '/api/v1/community/photos/community/u1/a.jpg',
    'https://api.example.test/community/photos/community/u1/a.jpg?x=1',
    'https://api.example.test/api/v1/community/photos/community/u1/a%2Ejpg',
  ])('recognises community spelling %s', (url) => {
    expect(uploadedPhotoRef(url)).toEqual({ kind: 'community', owner: 'u1', name: 'a.jpg' });
  });

  it.each([
    '/part-offers/photos/parts/u1/a.webp',
    '/api/part-offers/photos/parts/u1/a.webp',
    'https://example.test/api/part-offers/photos/parts/u1/a.webp/',
    'https://example.test/api/part-offers/photos/parts/u1/a.webp#front',
  ])('recognises parts spelling %s', (url) => {
    expect(uploadedPhotoRef(url)).toEqual({ kind: 'parts', owner: 'u1', name: 'a.webp' });
  });

  it('does not classify genuinely external photos as uploads', () => {
    expect(isUploadedPhoto('https://cdn.example.test/photos/a.jpg')).toBe(false);
    expect(isUploadedPhoto('/community/photos/community/u1/a.gif')).toBe(false);
    expect(isUploadedPhoto(null)).toBe(false);
  });
});
