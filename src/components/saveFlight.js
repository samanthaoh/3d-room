// After a save, a small house flies from the save button to "My Spaces" in the header, which
// gives a little bump, so it's clear where the room went. Skipped when motion is reduced.
const HOUSE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function flyToSpaces(from) {
  const target = document.querySelector('header nav a[href="#library"]');
  if (!from || !target || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const start = { x: a.left + a.width / 2, y: a.top + a.height / 2 };
  const end = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  const peak = { x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - 70 };
  const chip = document.createElement('div');
  chip.className = 'save-flight';
  chip.setAttribute('aria-hidden', 'true');
  chip.innerHTML = HOUSE;
  document.body.appendChild(chip);
  const at = (point, scale) => `translate(${point.x}px, ${point.y}px) scale(${scale})`;
  const flight = chip.animate([
    { transform: at(start, 0.4), opacity: 0 },
    { transform: at({ x: start.x, y: start.y - 26 }, 1), opacity: 1, offset: 0.18 },
    { transform: at(peak, 0.9), opacity: 1, offset: 0.55 },
    { transform: at(end, 0.35), opacity: 0.85 },
  ], { duration: 950, easing: 'cubic-bezier(.45,0,.2,1)' });
  const land = () => {
    chip.remove();
    target.classList.remove('spaces-bump');
    void target.offsetWidth; // restart the bump if it is still running
    target.classList.add('spaces-bump');
    setTimeout(() => target.classList.remove('spaces-bump'), 700);
  };
  flight.finished.then(land, () => chip.remove());
}
