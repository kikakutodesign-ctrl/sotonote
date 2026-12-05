// 世界地図（ビルド時に SVG の線にする。外部の地図サービスには頼らない）。
// 地図データ：world-atlas（Natural Earth 1:110m、パブリックドメイン）。正距円筒図法で、南極は省く。
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';

export const MAP_W = 1000;
const LAT_TOP = 84;
const LAT_BOTTOM = -58;
export const MAP_H = Math.round((MAP_W * (LAT_TOP - LAT_BOTTOM)) / 360);

const px = (lon: number) => ((lon + 180) / 360) * MAP_W;
const py = (lat: number) => ((LAT_TOP - lat) / 360) * MAP_W;

/** サイトの国名 → 地図データの国名 */
const ATLAS_NAME: Record<string, string> = {
  イタリア: 'Italy', スペイン: 'Spain', ポルトガル: 'Portugal', フランス: 'France', ドイツ: 'Germany', オランダ: 'Netherlands',
  デンマーク: 'Denmark', スウェーデン: 'Sweden', ノルウェー: 'Norway', フィンランド: 'Finland', イギリス: 'United Kingdom',
  アメリカ: 'United States of America', メキシコ: 'Mexico', ブラジル: 'Brazil', インドネシア: 'Indonesia', インド: 'India',
  ネパール: 'Nepal', 中国: 'China', 台湾: 'Taiwan', 韓国: 'South Korea', オーストラリア: 'Australia',
};

/** 印を置く位置（経度・緯度）。国土の重心ではなく、見て分かりやすい位置 */
const PIN: Record<string, [number, number]> = {
  イタリア: [12.5, 42.8], スペイン: [-3.7, 40.2], ポルトガル: [-8.2, 39.6], フランス: [2.4, 46.6], ドイツ: [10.4, 51.1],
  オランダ: [5.3, 52.2], デンマーク: [9.5, 56], スウェーデン: [15.5, 62.5], ノルウェー: [9, 61], フィンランド: [26, 63],
  イギリス: [-1.8, 52.8], アメリカ: [-98, 39], メキシコ: [-102, 23.6], ブラジル: [-51, -10], インドネシア: [113, -1.5],
  インド: [78.9, 22], ネパール: [84, 28.3], 中国: [104, 35], 台湾: [121, 23.7], 韓国: [127.8, 36.4], オーストラリア: [134, -25],
};

type Ring = [number, number][];
type Geo = { type: string; coordinates: unknown; properties?: { name?: string } };

function ringPath(ring: Ring) {
  return ring.map(([lon, lat], i) => `${i ? 'L' : 'M'}${px(lon).toFixed(1)} ${py(lat).toFixed(1)}`).join('') + 'Z';
}
function geoPath(g: Geo) {
  const polys = g.type === 'Polygon' ? [g.coordinates as Ring[]] : g.type === 'MultiPolygon' ? (g.coordinates as Ring[][]) : [];
  return polys.map((p) => p.map(ringPath).join('')).join('');
}

const fc = feature(world as never, (world as { objects: { countries: never } }).objects.countries) as unknown as {
  features: { properties: { name: string }; geometry: Geo }[];
};
const byName = new Map(fc.features.map((f) => [f.properties.name, f]));

/** 陸地（すべての国）。南極は除く */
export const landPath = fc.features
  .filter((f) => f.properties.name !== 'Antarctica' && f.geometry)
  .map((f) => geoPath(f.geometry))
  .join('');

export function countryShape(name: string) {
  const f = byName.get(ATLAS_NAME[name] ?? '');
  return f?.geometry ? geoPath(f.geometry) : '';
}

export function pinOf(name: string) {
  const p = PIN[name];
  return p ? { x: px(p[0]), y: py(p[1]) } : null;
}

/* ---------- 欧州の拡大図（太平洋の南東の空いた所に置く） ---------- */
const EU = { lon0: -11, lon1: 30, lat0: 35, lat1: 63.5 };
const EU_K = Math.cos((49 * Math.PI) / 180); // 横方向を緯度に合わせて縮め、形をつぶさない
export const INSET = { x: 6, y: 0, w: 170, h: 0 };
INSET.h = Math.round((INSET.w * (EU.lat1 - EU.lat0)) / ((EU.lon1 - EU.lon0) * EU_K));
INSET.y = MAP_H - INSET.h - 6;
const ix = (lon: number) => INSET.x + ((lon - EU.lon0) / (EU.lon1 - EU.lon0)) * INSET.w;
const iy = (lat: number) => INSET.y + ((EU.lat1 - lat) / (EU.lat1 - EU.lat0)) * INSET.h;
const inBox = (lon: number, lat: number) => lon >= EU.lon0 - 15 && lon <= EU.lon1 + 25 && lat >= EU.lat0 - 12 && lat <= EU.lat1 + 15;

function insetGeoPath(g: Geo) {
  const polys = g.type === 'Polygon' ? [g.coordinates as Ring[]] : g.type === 'MultiPolygon' ? (g.coordinates as Ring[][]) : [];
  return polys
    .filter((p) => p[0].some(([lon, lat]) => inBox(lon, lat)))
    .map((p) => p.map((ring) => ring.map(([lon, lat], i) => `${i ? 'L' : 'M'}${ix(lon).toFixed(1)} ${iy(lat).toFixed(1)}`).join('') + 'Z').join(''))
    .join('');
}
export const insetLand = fc.features.filter((f) => f.geometry && f.properties.name !== 'Antarctica').map((f) => insetGeoPath(f.geometry)).join('');
export const insetShape = (name: string) => {
  const f = byName.get(ATLAS_NAME[name] ?? '');
  return f?.geometry ? insetGeoPath(f.geometry) : '';
};
/** 欧州の国なら、拡大図の中の位置 */
export function insetPinOf(name: string) {
  const p = PIN[name];
  if (!p || !(p[0] >= EU.lon0 && p[0] <= EU.lon1 && p[1] >= EU.lat0 && p[1] <= EU.lat1)) return null;
  return { x: ix(p[0]), y: iy(p[1]) };
}
