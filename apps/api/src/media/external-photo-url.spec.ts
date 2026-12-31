import { assertPublicExternalPhotoUrl } from './external-photo-url';

describe('external photo URL gate', () => {
  it('accepts public http(s) links', () => {
    expect(() => assertPublicExternalPhotoUrl('https://example.test/a.jpg')).not.toThrow();
    expect(() => assertPublicExternalPhotoUrl('http://cdn.example.com/a.jpg?x=1')).not.toThrow();
    expect(() => assertPublicExternalPhotoUrl('https://8.8.8.8/a.jpg')).not.toThrow();
  });

  it('refuses private, loopback, credentialed and non-http links', () => {
    for (const url of [
      'http://127.0.0.1/admin',
      'http://10.0.0.5/a.jpg',
      'http://192.168.1.1/a.jpg',
      'http://172.16.0.9/a.jpg',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]/a.jpg',
      'http://localhost:4000/metrics',
      'https://user:pass@example.test/a.jpg',
      'javascript:alert(1)',
      'data:image/png;base64,AAAA',
      'not a url',
    ]) {
      expect(() => assertPublicExternalPhotoUrl(url)).toThrow(
        expect.objectContaining({
          response: expect.objectContaining({ code: 'EXTERNAL_PHOTO_URL_NOT_PUBLIC' }),
        }),
      );
    }
  });
});
