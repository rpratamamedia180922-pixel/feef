import fryingImg from '../assets/images/kds_station_frying_1796755192016.jpg';
import grillingImg from '../assets/images/kds_station_grilling_1796755192120.jpg';
import beverageImg from '../assets/images/kds_station_beverage_1796755192410.jpg';
import assemblyImg from '../assets/images/kds_station_assembly_1796755192610.jpg';
import packingImg from '../assets/images/kds_station_packing_1796755193419.jpg';

const STATION_IMG_MAP: Record<string, string> = {
  FRYING: fryingImg,
  frying: fryingImg,
  GRILLING: grillingImg,
  grilling: grillingImg,
  BEVERAGE: beverageImg,
  beverage: beverageImg,
  ASSEMBLY: assemblyImg,
  assembly: assemblyImg,
  PACKING: packingImg,
  packing: packingImg,
};

export function resolveKdsStationImage(codeOrKey?: string | null): string | null {
  if (!codeOrKey) return null;
  return STATION_IMG_MAP[codeOrKey] ?? null;
}
