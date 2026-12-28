// 登録特典の PDF。提供開始日より前のビルドでは書き出さない（日付は scripts/guide.mjs）。
import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDE, guideOpen } from '../../../scripts/guide.mjs';

export const getStaticPaths = () => (guideOpen() ? [{ params: { file: GUIDE.file } }] : []);

export const GET: APIRoute = ({ params }) =>
  new Response(new Uint8Array(readFileSync(join(process.cwd(), 'assets', 'downloads', `${params.file}.pdf`))), { headers: { 'Content-Type': 'application/pdf' } });
