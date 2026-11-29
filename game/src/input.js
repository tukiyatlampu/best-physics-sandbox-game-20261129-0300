// Pointer and keyboard input, translated into plain events the app acts on.
// Canvas coordinates are world coordinates: the canvas is fixed-size, so a
// click is a place in the yard with no camera maths to get wrong.

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

export function bindPointer(canvas, handlers) {
  let drag = null;
  canvas.addEventListener('pointerdown', (event) => {
    const p = canvasPoint(canvas, event);
    drag = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    canvas.setPointerCapture(event.pointerId);
    handlers.down(p, drag);
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = canvasPoint(canvas, event);
    if (drag) {
      drag.x2 = p.x;
      drag.y2 = p.y;
    }
    handlers.move(p, drag);
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = canvasPoint(canvas, event);
    if (drag) {
      drag.x2 = p.x;
      drag.y2 = p.y;
    }
    handlers.up(p, drag);
    drag = null;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

export function bindKeys(handlers) {
  window.addEventListener('keydown', (event) => {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
    handlers.key(event.key, event);
  });
}
