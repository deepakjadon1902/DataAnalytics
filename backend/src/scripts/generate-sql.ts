import { mkdir, writeFile } from 'node:fs/promises';
import { sqlCatalog } from '../services/sql-catalog.js';
for (const query of sqlCatalog) {
  const content = [
    `-- Query ID: ${query.id}`,
    `-- Business question: ${query.question}`,
    `-- Objective: ${query.objective}`,
    `-- SQL concepts: ${query.concepts.join(', ')}`,
    `-- Metric definitions: ${query.metricDefinitions}`,
    `-- Output columns: ${query.outputColumns.join(', ')}`,
    `-- Interpretation: ${query.interpretation}`,
    `-- Limitations: ${query.limitations}`,
    query.sql,
    '',
  ].join('\n');
  for (const root of ['./sql', '../database/queries']) {
    const dir = `${root}/${query.folder}`;
    await mkdir(dir, { recursive: true });
    await writeFile(`${dir}/${query.id}.sql`, content);
  }
}
console.info(`Generated ${sqlCatalog.length} executable SQL analysis files in backend/sql and database/queries.`);
