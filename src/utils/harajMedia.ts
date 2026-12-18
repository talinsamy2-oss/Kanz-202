const ASSET_MAP: Record<string, string> = {
  'asset://haraj_sedan_car': '/src/assets/images/haraj_sedan_car_1795634363287.jpg',
  'asset://haraj_wooden_sofa': '/src/assets/images/haraj_wooden_sofa_1795634362983.jpg',
  'asset://haraj_laptop_pro': '/src/assets/images/haraj_laptop_pro_1795634363580.jpg',
  'asset://haraj_solar_inverter': '/src/assets/images/haraj_solar_inverter_1795634364843.jpg',
};

export function resolveHarajImageSrc(src: string | undefined | null): string {
  if (!src) return '';
  const clean = src.trim();
  if (ASSET_MAP[clean]) {
    return ASSET_MAP[clean];
  }
  return clean;
}
