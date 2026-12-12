import chickenBowlImg from '../assets/images/pos_chicken_bowl_1796754020576.jpg';
import beefBowlImg from '../assets/images/pos_beef_bowl_1796754021184.jpg';
import karaageBoxImg from '../assets/images/pos_karaage_box_1796754021882.jpg';
import grillPlatterImg from '../assets/images/pos_grill_platter_1796754019495.jpg';
import pandanLatteImg from '../assets/images/pos_pandan_latte_1796754019646.jpg';
import rempahFriesImg from '../assets/images/pos_rempah_fries_1796754021641.jpg';
import comboHematImg from '../assets/images/pos_combo_hemat_1796913811282.jpg';

const IMAGE_KEY_MAP: Record<string, string> = {
  chicken_bowl: chickenBowlImg,
  beef_bowl: beefBowlImg,
  karaage_box: karaageBoxImg,
  grill_platter: grillPlatterImg,
  pandan_latte: pandanLatteImg,
  rempah_fries: rempahFriesImg,
  combo_hemat: comboHematImg,
};

export function resolvePosProductImage(imageKey?: string | null, sku?: string | null): string | null {
  if (imageKey && IMAGE_KEY_MAP[imageKey]) {
    return IMAGE_KEY_MAP[imageKey];
  }
  switch (sku) {
    case 'SKU-01':
      return chickenBowlImg;
    case 'SKU-02':
      return beefBowlImg;
    case 'SKU-03':
      return karaageBoxImg;
    case 'SKU-04':
      return grillPlatterImg;
    case 'SKU-05':
      return pandanLatteImg;
    case 'SKU-06':
      return rempahFriesImg;
    case 'SKU-07':
      return comboHematImg;
    default:
      return null;
  }
}
