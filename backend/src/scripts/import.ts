import 'dotenv/config';
import { resolve } from 'node:path';
import { importOlist } from '../services/import.service.js';
import { closeDatabase } from '../database/client.js';

try { await importOlist(process.argv[2] ? resolve(process.argv[2]) : undefined); }
catch (error) { console.error(error); process.exitCode = 1; }
finally { await closeDatabase(); }
