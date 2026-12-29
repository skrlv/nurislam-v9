// Файлы комплекта используют ghost, журнал с первых версий принимает rolls.
export const fleet = [
  ['rolls', 'ghost', 'Rolls-Royce', 'Ghost'],
  ['maybach', 'maybach', 'Mercedes', 'Maybach'],
  ['w221', 'w221', 'Mercedes-Benz', 'W221'],
  ['w222', 'w222', 'Mercedes-Benz', 'W222'],
  ['w223', 'w223', 'Mercedes-Benz', 'W223'],
  ['vclass', 'vclass', 'Mercedes-Benz', 'V-Класс']
].map(([id,slug,brand,model]) => ({
  id, slug, brand, model,
  name: id === 'maybach' ? 'Mercedes-Maybach' : brand+' '+model,
  src: './web/cars/'+slug+'.webp'
}))
