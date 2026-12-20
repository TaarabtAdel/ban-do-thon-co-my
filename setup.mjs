import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

if (!existsSync('.env') || !/^MAP_PASSWORD=/m.test(readFileSync('.env', 'utf8'))) {
  appendFileSync('.env', '\nMAP_PASSWORD=' + randomBytes(24).toString('hex') + '\n');
}
