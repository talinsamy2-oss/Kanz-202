import harajCarImg from '../assets/images/haraj_sedan_car_1795634363287.jpg';
import harajSofaImg from '../assets/images/haraj_wooden_sofa_1795634362983.jpg';
import harajLaptopImg from '../assets/images/haraj_laptop_pro_1795634363580.jpg';
import harajSolarImg from '../assets/images/haraj_solar_inverter_1795634364843.jpg';

const ASSET_MAP: Record<string, string> = {
  'asset://haraj_sedan_car': harajCarImg,
  'asset://haraj_wooden_sofa': harajSofaImg,
  'asset://haraj_laptop_pro': harajLaptopImg,
  'asset://haraj_solar_inverter': harajSolarImg,
};

export function resolveHarajImageSrc(src: string | undefined | null): string {
  if (!src) return '';
  const clean = src.trim();
  if (ASSET_MAP[clean]) {
    return ASSET_MAP[clean];
  }
  return clean;
}
