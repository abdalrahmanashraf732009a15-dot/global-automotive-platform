import { assertPublicExternalPhotoUrl } from './external-photo-url';

describe('external photo URL gate', () => {
  it('accepts public http(s) links', () => {
    expect(() => assertPublicExternalPhotoUrl('https://example.test/a.jpg')).not.toThrow();
    expect(() => assertPublicExternalPhotoUrl('http://cdn.example.com/a.jpg?x=1')).not.toThrow();
    expect(() => assertPublicExternalPhotoUrl('https://8.8.8.8/a.jpg')).not.toThrow();
    expect(() =>
      assertPublicExternalPhotoUrl('https://[2606:4700:4700::1111]/a.jpg'),
    ).not.toThrow();
    expect(() => assertPublicExternalPhotoUrl('https://[::ffff:808:808]/a.jpg')).not.toThrow();
    // RFC 8215 /48 embedding of public 8.8.8.8.
    expect(() =>
      assertPublicExternalPhotoUrl('https://[64:ff9b:1:808:8:800::]/a.jpg'),
    ).not.toThrow();
  });

  it('refuses private, loopback, credentialed and non-http links', () => {
    for (const url of [
      'http://127.0.0.1/admin',
      'http://10.0.0.5/a.jpg',
      'http://192.168.1.1/a.jpg',
      'http://172.16.0.9/a.jpg',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]/a.jpg',
      'http://[::ffff:127.0.0.1]/a.jpg',
      'http://[::ffff:7f00:1]/a.jpg',
      'http://[::127.0.0.1]/a.jpg',
      'http://[0:0:0:0:0:ffff:a00:1]/a.jpg',
      'http://[::ffff:a9fe:a9fe]/a.jpg',
      'http://[64:ff9b::a9fe:a9fe]/a.jpg',
      'http://[2002:7f00:1::]/a.jpg',
      'http://[fe80::1]/a.jpg',
      'http://[::ffff:0:127.0.0.1]/a.jpg',
      'http://[64:ff9b:1::a9fe:a9fe]/a.jpg',
      // RFC 8215 /48 embedding of 169.254.169.254 with a public-looking suffix.
      'http://[64:ff9b:1:a9fe:a9:fe00:808:808]/a.jpg',
      'http://[fec0::1]/a.jpg',
      'http://[fd00::1]/a.jpg',
      'http://intranet/a.jpg',
      'http://printer.lan/a.jpg',
      'http://localhost:4000/metrics',
      'https://user:pass@example.test/a.jpg',
      'https://example.test:8443/a.jpg',
      'http://cdn.example.com:8080/a.jpg',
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
