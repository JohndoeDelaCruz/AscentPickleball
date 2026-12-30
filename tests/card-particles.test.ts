import assert from "node:assert/strict";
import test from "node:test";
import { createRenderer } from "../src/lib/card-renderer";
import { particleField } from "../src/lib/card-particles";

type Field = ReturnType<typeof particleField>;

test("paused cards draw one static frame per resize and ignore stale notifications after removal", () => {
  const render = createRenderer();
  let frames = 0;
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      canvas,
      setTransform() {},
      clearRect() {
        frames++;
      },
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
    }),
  };
  const size = { type: "size" as const, id: 1, w: 310, h: 150, density: 2 };
  render({ type: "mount", id: 1, variant: "metric", canvas: canvas as unknown as HTMLCanvasElement });
  render(size);
  assert.equal(canvas.width, 620);
  assert.equal(canvas.height, 300);
  assert.equal(frames, 1);
  render({ type: "remove", id: 1 });
  render(size);
  assert.equal(frames, 1);
});

function sample(field: Field, seconds: number, step = 0, width = 360) {
  const points: number[] = [];
  const context = {
    beginPath() {},
    moveTo(x: number, y: number) {
      points.push(x, y);
    },
    lineTo(x: number, y: number) {
      points.push(x, y);
    },
    stroke() {},
  };
  field.paint(context as CanvasRenderingContext2D, width, 210, seconds, step);
  return points;
}

test("card particles are deterministic when paused and stay within the preview budgets", () => {
  for (const [style, limit] of [
    ["club", 470],
    ["metric", 162],
    ["badge", 184],
  ] as const) {
    const field = particleField(style);
    assert.deepEqual(sample(field, 0, 0, 0), []);
    const first = sample(field, 0);
    assert.ok(first.length && first.length <= limit * 4);
    assert.ok(first.every(Number.isFinite));
    assert.deepEqual(sample(particleField(style), 0), first);
    assert.notDeepEqual(sample(field, 1), first);
  }
});

test("a pointer deflects only its own card and particles settle back into orbit", () => {
  const active = particleField("badge");
  const idle = particleField("badge");
  Object.assign(active.pointer, { active: true, x: 290, y: 90 });
  assert.notDeepEqual(sample(active, 0, 1), sample(idle, 0, 1));
  active.pointer.active = false;
  for (let i = 1; i <= 75; i++) sample(active, i / 30, 1);
  assert.deepEqual(sample(active, 2.5, 1), sample(idle, 2.5, 1));
});
