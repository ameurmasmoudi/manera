/** "bouton, celebrate!": fired by the rating and "Wearing this" buttons, heard by the screen's bouton. */
const listeners = new Set<() => void>();

export function celebrate() {
  listeners.forEach((l) => l());
}

export function onCelebrate(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
