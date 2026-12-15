import { describe, expect, it } from 'vitest';
import { parseGoogleMapsLocation } from './google-maps-location';

const EMBED =
  '<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3587.5!2d32.5732!3d-25.9692!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x1ee69a!2sHotel!5e0!3m2!1spt-PT!2smz!4v1700000000000!5m2!1spt-PT!2smz" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy"></iframe>';

const ok = (input: string) => {
  const result = parseGoogleMapsLocation(input);
  if (!result.ok) throw new Error('falhou: ' + result.reason);
  return result.location;
};
const reason = (input: string) => {
  const result = parseGoogleMapsLocation(input);
  return result.ok ? 'ok' : result.reason;
};

describe('coordenadas do Google Maps', () => {
  it('lê o código "Incorporar um mapa" (iframe)', () => {
    expect(ok(EMBED)).toEqual({ lat: -25.9692, lng: 32.5732, inMozambique: true });
  });

  it('lê o iframe com &amp; e com aspas simples', () => {
    const html = "<iframe src='https://www.google.com/maps/embed?pb=!1m3!2d34.85!3d-19.84&amp;hl=pt'></iframe>";
    expect(ok(html)).toEqual({ lat: -19.84, lng: 34.85, inMozambique: true });
  });

  it('prefere o marcador exacto do lugar ao centro do mapa', () => {
    const url = 'https://www.google.com/maps/place/Hotel/@-25.9689,32.5722,17z/data=!3m1!4b1!4m6!3m5!1s0x1ee69a:0x1!8m2!3d-25.9692!4d32.5732';
    expect(ok(url)).toEqual({ lat: -25.9692, lng: 32.5732, inMozambique: true });
  });

  it('lê o centro @lat,lng e os parâmetros q=', () => {
    expect(ok('https://www.google.com/maps/@-25.9689,32.5722,17z').lat).toBe(-25.9689);
    expect(ok('https://maps.google.com/?q=-25.9692,32.5732')).toMatchObject({ lat: -25.9692, lng: 32.5732 });
    expect(ok('https://www.google.com/maps?q=-25.9692%2C32.5732')).toMatchObject({ lat: -25.9692, lng: 32.5732 });
  });

  it('lê coordenadas simples copiadas do mapa', () => {
    expect(ok('-25.969200, 32.573200')).toEqual({ lat: -25.9692, lng: 32.5732, inMozambique: true });
  });

  it('avisa quando as coordenadas ficam fora de Moçambique', () => {
    expect(ok('51.5072, -0.1276').inMozambique).toBe(false);
  });

  it('recusa links curtos, que o site não consegue abrir', () => {
    expect(reason('https://maps.app.goo.gl/abc123')).toBe('curto');
  });

  it('recusa tudo o que não for do Google Maps, incluindo código perigoso', () => {
    expect(reason('<iframe src="javascript:alert(1)"></iframe>')).toBe('dominio');
    expect(reason('<iframe src="https://evil.example.com/@-25.9,32.5"></iframe>')).toBe('dominio');
    expect(reason('http://www.google.com/maps/@-25.9,32.5,15z')).toBe('dominio');
    expect(reason('https://www.google.com.evil.com/maps/@-25.9,32.5,15z')).toBe('dominio');
    expect(reason('olá')).toBe('dominio');
  });

  it('recusa texto vazio e links sem coordenadas', () => {
    expect(reason('   ')).toBe('vazio');
    expect(reason('https://www.google.com/maps')).toBe('sem-coordenadas');
    expect(reason('<iframe></iframe>')).toBe('dominio');
  });

  it('recusa valores impossíveis', () => {
    expect(reason('https://www.google.com/maps/@95.1,32.5,15z')).toBe('sem-coordenadas');
    expect(reason('0, 0')).toBe('sem-coordenadas');
  });
});
