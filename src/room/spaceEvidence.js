// Printed labels provide stronger evidence than dimensions. Keep only words whose centers
// lie in the enclosure: a bounding-box crop can also contain a neighboring room's label.
export function classifySpaceWords(words) {
  const tokens = words.filter(word => (word.confidence ?? 100) >= 45).map(word => word.text.toUpperCase().replace(/[^A-Z/]/g, '')).filter(Boolean);
  const bathroom = tokens.some(word => /^(BATH|BATHROOM|WC|TOILET|POWDER|ENSUITE|LAVATORY)$/.test(word));
  const laundry = tokens.some(word => /^(LAUNDRY|UTILITY|WASHER|DRYER|WD|W\/D)$/.test(word)) || (tokens.includes('W') && tokens.includes('D'));
  const storage = tokens.some(word => /^(CLOSET|CLOSETS|LOSET|WIC|STORAGE|PANTRY|LINEN)$/.test(word));
  const living = tokens.some(word => /^(BEDROOM|LIVING|KITCHEN|DINING|OFFICE|STUDY|LOUNGE|BEDRM)$/.test(word));
  const excluded = bathroom || laundry || storage;
  const kind = living && excluded ? 'review' : bathroom ? 'bathroom' : laundry ? 'laundry' : storage ? 'storage' : living ? 'room' : 'unknown';
  return { kind, text: tokens.join(' ').slice(0, 300) };
}
