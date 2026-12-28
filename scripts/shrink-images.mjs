// Reduz as fotos dos hotéis antes do build no Render. Os originais no repositório não mudam.
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

try {
  execSync('npm install --prefix /tmp/img-tools --no-audit --no-fund sharp@0.33.5', { stdio: 'inherit' });
  const sharp = createRequire('/tmp/img-tools/')('sharp');
  for (const name of readdirSync('public/hotels').filter((f) => /\.jpe?g$/i.test(f))) {
    const file = 'public/hotels/' + name;
    const input = readFileSync(file);
    const output = await sharp(input).rotate().resize({ width: 900, withoutEnlargement: true }).jpeg({ quality: 70, mozjpeg: true }).toBuffer();
    if (output.length < input.length) writeFileSync(file, output);
  }
} catch (error) {
  console.warn('Fotos não reduzidas:', error.message);
}
