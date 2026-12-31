import { Meter, meters, type Reading } from '../scene/meter';
import { settings } from '../settings';
import { VERSION } from '../version';

const mb = (bytes: number) => `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`;

export function lines(r: Reading): string[] {
  return [
    `${r.name.toUpperCase()} · ${r.level}`,
    r.fps ? `${r.fps.toFixed(0)} fps · longest gap ${r.worst.toFixed(0)} ms` : 'at rest, nothing is drawn',
    `per picture: CPU ${r.cpu.toFixed(1)} ms · GPU ${r.gpu === null ? '?' : `${r.gpu.toFixed(1)} ms`}`,
    `${r.size} px · ${r.calls} calls · ${r.triangles.toLocaleString('en')} triangles`,
    `${r.textures} textures ≈ ${mb(r.textureBytes)} · ${r.geometries} shapes`,
  ];
}

/** Hidden numbers about speed and memory. Ctrl + Shift + D shows them in the corner and puts them away. */
export function installStats() {
  const box = Object.assign(document.createElement('pre'), { id: 'stats' });
  let clock = 0, screen = 0, ticks = 0, from = 0;
  const count = () => { ticks++; screen = requestAnimationFrame(count); };
  const write = () => {
    const now = performance.now(), hertz = (ticks * 1000) / Math.max(1, now - from);
    ticks = 0;
    from = now;
    const { memory } = performance as { memory?: { usedJSHeapSize: number } }; // only in Chrome and Edge
    const loaded = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).reduce((sum, e) => sum + e.encodedBodySize, 0);
    box.textContent = [
      `KASSETTENKIND ${VERSION} · Graphics: ${settings.graphics}`,
      `screen ${hertz.toFixed(0)} Hz × ${devicePixelRatio.toFixed(2)} · JS memory ${memory ? mb(memory.usedJSHeapSize) : '?'} · files ${mb(loaded)}`,
      ...meters.flatMap((m) => ['', ...lines(m.read())]),
    ].join('\n');
  };
  const toggle = () => {
    const on = !box.isConnected;
    Meter.watch(on);
    clearInterval(clock);
    cancelAnimationFrame(screen);
    if (!on) { box.remove(); return; }
    document.body.append(box);
    from = performance.now();
    ticks = 0;
    count();
    write();
    clock = window.setInterval(write, 500);
  };
  // First in line, because browsers and the collection have uses for these keys as well.
  window.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || !e.shiftKey || e.altKey || e.code !== 'KeyD') return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) toggle();
  }, true);
}
