import { ChangeDetectionStrategy, Component, ElementRef, NgZone, afterNextRender, effect, inject, input, viewChild, DestroyRef } from '@angular/core';

type Point = [x: number, y: number, z: number];

const CELL = 1.7;
const COLUMNS = 11; // each side of the centre line
const ROWS = 24;
const PLANE_Z = 5.4;
const GATE_GAP = 15;
const GATE_COLORS = ['120, 200, 222', '255, 196, 110', '134, 224, 160'];
const SKY = [13, 43, 46];
const HAZE = [196, 104, 72];

// A folded paper plane, nose along +z.
const NOSE: Point = [0, 0, 1.15];
const WING_L: Point = [-0.9, 0.14, -0.75];
const WING_R: Point = [0.9, 0.14, -0.75];
const FOLD_L: Point = [-0.1, 0.06, -0.75];
const FOLD_R: Point = [0.1, 0.06, -0.75];
const KEEL: Point = [0, -0.38, -0.7];
const PLANE = [
  { points: [NOSE, FOLD_L, KEEL], color: '#d96a3c' },
  { points: [NOSE, FOLD_R, KEEL], color: '#b9522a' },
  { points: [NOSE, WING_L, FOLD_L], color: '#fff3ea' },
  { points: [NOSE, WING_R, FOLD_R], color: '#f3d5c4' }
];

const pathX = (z: number) => Math.sin(z * 0.11) * 1.5;
const pathY = (z: number) => Math.sin(z * 0.17) * 0.35;
// A valley: flat under the flight path, hills to either side.
const ground = (x: number, z: number) =>
  -2.3 + Math.min(Math.abs(x) * 0.07, 0.9) * (1.6 + 1.5 * Math.sin(x * 0.9 + z * 0.35) + Math.sin(z * 0.8 - x * 0.5));
const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;

/** A paper plane flying through the stages of a job search. Decorative; a single still frame when motion is reduced. */
@Component({
  selector: 'app-flight-scene',
  template: '<canvas #canvas aria-hidden="true"></canvas>',
  styles: ':host, canvas { display: block; width: 100%; height: 100%; }',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FlightSceneComponent {
  /** Where the flight path meets the horizon, as a fraction of the width. */
  readonly centre = input(0.5);
  /** What the three gates say, in flying order. */
  readonly labels = input(['Applied', 'Interview', 'Offer']);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly pointer = { x: 0, y: 0 };
  private distance = 6;
  private shownCentre = 0.5;
  private roll = 0;
  private steerX = 0;
  private steerY = 0;

  constructor() {
    const zone = inject(NgZone);
    const destroyRef = inject(DestroyRef);

    let first = true;
    effect(() => {
      const centre = this.centre();
      if (first) this.shownCentre = centre;
      else if (centre !== this.shownCentre) this.roll = Math.PI * 2;
      first = false;
    });

    afterNextRender(() =>
      zone.runOutsideAngular(() => {
        const canvas = this.canvas().nativeElement;
        const context = canvas.getContext('2d');
        if (!context) return;

        const resize = new ResizeObserver(() => {
          const ratio = Math.min(devicePixelRatio, 1.5);
          canvas.width = canvas.clientWidth * ratio;
          canvas.height = canvas.clientHeight * ratio;
          if (this.still) {
            this.shownCentre = this.centre();
            this.draw(context);
          }
        });
        resize.observe(canvas);

        const steer = (event: PointerEvent) => {
          this.pointer.x = (event.clientX / innerWidth) * 2 - 1;
          this.pointer.y = (event.clientY / innerHeight) * 2 - 1;
        };
        addEventListener('pointermove', steer);

        let frame = 0;
        let last = performance.now();
        const tick = (now: number) => {
          const seconds = Math.min((now - last) / 1000, 0.05);
          last = now;
          const ease = 1 - Math.exp(-seconds * 3);
          this.distance += seconds * 3.4;
          this.shownCentre += (this.centre() - this.shownCentre) * ease;
          this.roll += (0 - this.roll) * ease;
          this.steerX += (this.pointer.x * 0.7 - this.steerX) * ease;
          this.steerY += (-this.pointer.y * 0.35 - this.steerY) * ease;
          this.draw(context);
          frame = requestAnimationFrame(tick);
        };
        // Scrolled out of view, the scene rests instead of using battery.
        const visible = new IntersectionObserver(([entry]) => {
          cancelAnimationFrame(frame);
          if (entry.isIntersecting && !this.still) {
            last = performance.now();
            frame = requestAnimationFrame(tick);
          }
        });
        visible.observe(canvas);

        destroyRef.onDestroy(() => {
          cancelAnimationFrame(frame);
          resize.disconnect();
          visible.disconnect();
          removeEventListener('pointermove', steer);
        });
      })
    );
  }

  private draw(c: CanvasRenderingContext2D): void {
    const { width, height } = c.canvas;
    const horizon = height * 0.46;
    const middle = width * this.shownCentre;
    const focal = height * 0.85;
    const cameraX = pathX(this.distance + PLANE_Z) * 0.55;
    const project = ([x, y, z]: Point): [number, number] => [middle + ((x - cameraX) / z) * focal, horizon - (y / z) * focal];
    const trace = (points: Point[]) => {
      c.beginPath();
      points.forEach((point, i) => (i ? c.lineTo(...project(point)) : c.moveTo(...project(point))));
      c.closePath();
    };

    const sky = c.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#08191c');
    sky.addColorStop(0.55, mix(SKY, SKY, 0));
    sky.addColorStop(1, mix(SKY, HAZE, 0.85));
    c.fillStyle = sky;
    c.fillRect(0, 0, width, height);

    // The sun sits at the end of the flight path.
    const sun = height * 0.12;
    const glow = c.createRadialGradient(middle, horizon, 0, middle, horizon, sun * 3.2);
    glow.addColorStop(0, 'rgba(255, 190, 140, 0.55)');
    glow.addColorStop(1, 'rgba(255, 138, 92, 0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, width, horizon);
    c.fillStyle = '#ff9f70';
    c.beginPath();
    c.arc(middle, horizon, sun, 0, Math.PI * 2);
    c.fill();

    c.lineWidth = Math.max(1, height / 900);
    const row = Math.floor(this.distance / CELL);
    for (let r = row + ROWS; r > row; r--) {
      const near = r * CELL - this.distance;
      if (near < 0.35) continue;
      const fog = Math.min(1, near / (ROWS * CELL)) ** 1.3;
      for (let i = -COLUMNS; i < COLUMNS; i++) {
        const corner = (dx: number, dz: number): Point => {
          const x = (i + dx) * CELL;
          return [x, ground(x, (r + dz) * CELL), near + dz * CELL];
        };
        const left = project([i * CELL, 0, near + CELL])[0];
        if (left > width || left + (CELL / near) * focal < 0) continue;
        const [a, b, d, e] = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
        // Slopes facing the sun catch its colour.
        const light = Math.max(0, Math.min(0.45, (a[1] - e[1]) * 0.35 + 0.08));
        const lit = [16 + light * 130, 58 + light * 50, 62 + light * 20];
        trace([a, b, d, e]);
        c.fillStyle = mix(lit, HAZE, fog * 0.8);
        c.fill();
        c.strokeStyle = `rgba(255, 190, 150, ${0.1 + fog * 0.12})`;
        c.stroke();
      }
    }

    const planeX = pathX(this.distance + PLANE_Z) + this.steerX;
    const planeY = pathY(this.distance + PLANE_Z) - 0.35 + this.steerY;
    const firstGate = Math.floor(this.distance / GATE_GAP);
    let planeDrawn = false;
    for (let g = firstGate + 3; g >= firstGate; g--) {
      const z = g * GATE_GAP - this.distance;
      if (!planeDrawn && z < PLANE_Z) {
        this.drawPlane(trace, c, planeX, planeY);
        planeDrawn = true;
      }
      if (z < 0.9) continue;
      const stage = ((g % 3) + 3) % 3;
      const color = GATE_COLORS[stage];
      const label = this.labels()[stage];
      const world = g * GATE_GAP;
      const turn = this.distance * 0.06 * (g % 2 ? 1 : -1);
      const ring = (radius: number) =>
        Array.from({ length: 6 }, (_, k): Point => {
          const angle = turn + (k * Math.PI) / 3;
          return [pathX(world) + Math.cos(angle) * radius, pathY(world) - 0.2 + Math.sin(angle) * radius, z];
        });
      const fade = Math.min(1, (3.1 * GATE_GAP - z) / 12) * Math.min(1, (z - 0.9) / 1.6);
      for (const [thickness, alpha] of [[0.34, 0.16], [0.09, 0.95]]) {
        trace(ring(1.75));
        c.lineWidth = (thickness / z) * focal;
        c.lineJoin = 'round';
        c.strokeStyle = `rgba(${color}, ${alpha * fade})`;
        c.stroke();
      }
      const [labelX, labelY] = project([pathX(world), pathY(world) + 1.95, z]);
      c.font = `700 ${(0.42 / z) * focal}px "Archivo Variable", sans-serif`;
      c.textAlign = 'center';
      c.lineWidth = (0.12 / z) * focal;
      c.strokeStyle = `rgba(8, 25, 28, ${0.85 * fade})`;
      c.strokeText(label, labelX, labelY);
      c.fillStyle = `rgba(${color}, ${fade})`;
      c.fillText(label, labelX, labelY);
    }
    if (!planeDrawn) this.drawPlane(trace, c, planeX, planeY);
  }

  private drawPlane(trace: (points: Point[]) => void, c: CanvasRenderingContext2D, x: number, y: number): void {
    const ahead = this.distance + PLANE_Z;
    const bank = (pathX(ahead) - pathX(ahead + 1.5)) * 1.6 - (this.pointer.x * 0.7 - this.steerX) * 0.9 + this.roll;
    const pitch = 0.42 + Math.sin(this.distance * 0.5) * 0.05;
    const place = ([px, py, pz]: Point): Point => {
      const rolledX = px * Math.cos(bank) - py * Math.sin(bank);
      const rolledY = px * Math.sin(bank) + py * Math.cos(bank);
      return [
        x + rolledX,
        y + rolledY * Math.cos(pitch) + pz * Math.sin(pitch),
        PLANE_Z + pz * Math.cos(pitch) - rolledY * Math.sin(pitch)
      ];
    };
    const depth = (points: Point[]) => points.reduce((sum, p) => sum + p[2], 0);
    PLANE.map((face) => ({ color: face.color, points: face.points.map(place) }))
      .sort((a, b) => depth(b.points) - depth(a.points))
      .forEach((face) => {
        trace(face.points);
        c.fillStyle = face.color;
        c.fill();
      });
  }
}
