import { defineConfig } from 'astro/config';

// ドメインを移すときは、GitHub のリポジトリ変数 SITE_URL（と public/CNAME）を変えるだけでよい。
// BASE_PATH は独自ドメインが有効になるまでの仮公開（github.io/sotonote/）用。
const site = process.env.SITE_URL || 'https://media.okunote.tokyo';
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  build: { format: 'directory' },
});
