// Dimensions are metres; each model is centered on X/Z and rests at Y = 0. Sizes are common
// US retail sizes (Bassett, Wayfair, Raymour & Flanigan and Sleep Foundation size guides):
// bed frames a few inches larger than their mattress (twin 38 x 75 in, full 54 x 75, queen
// 60 x 80, king 76 x 80), a 48 x 24 in coffee table at 18 in, nightstands about 22 x 17 x 25 in,
// a 30 in dining height with 48 x 30 in for four and 72 x 36 in for six, and 26 in counter
// stools. `room` groups the catalog; `flat` pieces (rugs) lie on the floor, so furniture can
// stand on them.
export const furnitureRooms = ['Living room', 'Bedroom', 'Kitchen & dining', 'Decor'];
export const furnitureCatalog = [
  { type: 'sofa', name: 'Couch', room: 'Living room', width: 2, depth: 0.9, height: 0.85, color: '#b8c3ab', symbol: '▰' },
  { type: 'sectional', name: 'Sectional', room: 'Living room', width: 2.64, depth: 1.93, height: 0.86, color: '#c9c2b2', symbol: '▙' },
  { type: 'loveseat', name: 'Loveseat', room: 'Living room', width: 1.57, depth: 0.91, height: 0.86, color: '#b9c4cc', symbol: '▬' },
  { type: 'armchair', name: 'Armchair', room: 'Living room', width: 0.84, depth: 0.89, height: 0.84, color: '#d6b79a', symbol: '▣' },
  { type: 'coffeeTable', name: 'Coffee table', room: 'Living room', width: 1.22, depth: 0.61, height: 0.46, color: '#b58b62', symbol: '▭' },
  { type: 'sideTable', name: 'Side table', room: 'Living room', width: 0.51, depth: 0.51, height: 0.61, color: '#b58b62', symbol: '▪' },
  { type: 'tvStand', name: 'TV stand with TV', room: 'Living room', width: 1.52, depth: 0.41, height: 1.32, color: '#2b2f33', symbol: '▭' },
  { type: 'bookshelf', name: 'Bookshelf', room: 'Living room', width: 0.9, depth: 0.35, height: 1.8, color: '#b49470', symbol: '▥' },
  { type: 'bed', name: 'Queen bed', room: 'Bedroom', width: 1.6, depth: 2.1, height: 1.05, color: '#c1cbb4', symbol: '▤' },
  { type: 'twinBed', name: 'Twin bed', room: 'Bedroom', width: 1.04, depth: 2.01, height: 0.95, color: '#c7d0dc', symbol: '▤' },
  { type: 'fullBed', name: 'Full bed', room: 'Bedroom', width: 1.45, depth: 2.01, height: 1.0, color: '#d8c9b4', symbol: '▤' },
  { type: 'kingBed', name: 'King bed', room: 'Bedroom', width: 2.03, depth: 2.16, height: 1.1, color: '#c1cbb4', symbol: '▤' },
  { type: 'nightstand', name: 'Nightstand', room: 'Bedroom', width: 0.56, depth: 0.43, height: 0.64, color: '#f1eee6', symbol: '▪' },
  { type: 'dresser', name: 'Dresser', room: 'Bedroom', width: 1.2, depth: 0.5, height: 0.9, color: '#bc9771', symbol: '☷' },
  { type: 'wardrobe', name: 'Wardrobe', room: 'Bedroom', width: 1.02, depth: 0.61, height: 2.0, color: '#f1eee6', symbol: '▯' },
  { type: 'table', name: 'Table', room: 'Kitchen & dining', width: 1.2, depth: 0.75, height: 0.75, color: '#b58b62', symbol: '▱' },
  { type: 'diningTable6', name: 'Dining table for 6', room: 'Kitchen & dining', width: 1.83, depth: 0.91, height: 0.76, color: '#b58b62', symbol: '▱' },
  { type: 'roundTable', name: 'Round table', room: 'Kitchen & dining', width: 1.07, depth: 1.07, height: 0.76, color: '#b58b62', symbol: '●' },
  { type: 'chair', name: 'Chair', room: 'Kitchen & dining', width: 0.5, depth: 0.5, height: 0.9, color: '#ba9874', symbol: '▣' },
  { type: 'barStool', name: 'Counter stool', room: 'Kitchen & dining', width: 0.43, depth: 0.43, height: 0.66, color: '#ba9874', symbol: '◍' },
  { type: 'kitchenIsland', name: 'Kitchen island', room: 'Kitchen & dining', width: 1.22, depth: 0.61, height: 0.91, color: '#e8e4da', symbol: '▬' },
  { type: 'fridge', name: 'Refrigerator', room: 'Kitchen & dining', width: 0.76, depth: 0.79, height: 1.73, color: '#c9ccce', symbol: '▮' },
  { type: 'rug', name: 'Rug 8 x 10 ft', room: 'Decor', width: 2.44, depth: 3.05, height: 0.01, color: '#d9cbb4', symbol: '▦', flat: true },
  { type: 'floorLamp', name: 'Floor lamp', room: 'Decor', width: 0.41, depth: 0.41, height: 1.63, color: '#f3efe6', symbol: '✺' },
  { type: 'plant', name: 'Potted plant', room: 'Decor', width: 0.5, depth: 0.5, height: 1.1, color: '#6c8852', symbol: '✳' },
  { type: 'painting', name: 'Painting', room: 'Decor', width: 0.9, depth: 0.3, height: 0.8, color: '#8fa488', symbol: '▭' },
];
export function getFurniture(type) {
  return furnitureCatalog.find(asset => asset.type === type);
}

/** Display names numbered within each type, e.g. "Chair 1", "Chair 2", "Couch 1". */
export function furnitureLabels(furniture) {
  const counts = new Map();
  return new Map(furniture.map(item => {
    const count = (counts.get(item.type) ?? 0) + 1;
    counts.set(item.type, count);
    return [item.id, `${getFurniture(item.type)?.name ?? 'Item'} ${count}`];
  }));
}

export const dimensionKeys = ['width', 'depth', 'height'];
// From 1 cm (a rug's thickness) to 30 m.
export const MIN_FURNITURE_DIMENSION = 0.01;
export const validFurnitureDimension = value => typeof value === 'number' && Number.isFinite(value) && value >= MIN_FURNITURE_DIMENSION && value <= 30;
// Instance dimensions override catalog defaults; older saves need no migration.
export function furnitureAsset(item) {
  const asset = getFurniture(item.type);
  if (!asset) return undefined;
  return { ...asset, ...Object.fromEntries(dimensionKeys.map(key => [key, item[key] ?? asset[key]])) };
}
