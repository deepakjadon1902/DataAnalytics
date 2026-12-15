import { mkdir, copyFile, readdir } from 'node:fs/promises';
await mkdir('dist/database', { recursive: true });
await copyFile('src/database/schema.sql','dist/database/schema.sql');
await mkdir('dist/database/migrations', { recursive: true });
for (const filename of await readdir('src/database/migrations')) {
  if (filename.endsWith('.sql')) await copyFile(`src/database/migrations/${filename}`, `dist/database/migrations/${filename}`);
}
