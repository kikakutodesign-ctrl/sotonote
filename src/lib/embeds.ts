// SNS 埋め込み（中身は scripts/embeds.mjs。Notion から取り込むときと共有する）
export { EMBED_PLATFORMS, MAX_EMBEDS, parseEmbedUrl, parseEmbeds, embedFrameSrc } from '../../scripts/embeds.mjs';

export interface Embed {
  platform: 'instagram' | 'youtube' | 'x' | 'vimeo' | 'linkedin';
  id: string;
  url: string;
  by: string;
  kind?: string;
  user?: string;
  hash?: string;
}
