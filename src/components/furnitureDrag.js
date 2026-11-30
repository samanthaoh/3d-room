// Furniture dragged from the catalog onto the room carries its catalog type under this
// data type, so drops of other things (files, text) are ignored.
export const FURNITURE_DRAG_TYPE = 'application/x-3d-room-furniture';

export const carriesFurniture = event => Array.from(event.dataTransfer?.types ?? []).includes(FURNITURE_DRAG_TYPE);
export const draggedFurniture = event => event.dataTransfer?.getData(FURNITURE_DRAG_TYPE) || '';
