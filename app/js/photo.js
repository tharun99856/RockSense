// Photo clean-up shared by the app and the reader test. Works on plain pixel arrays, so it runs anywhere.

/** Average over a (2r+1)-wide square, in time that does not depend on r. */
function blur(src, width, height, radius) {
  const rowsDone = new Float32Array(width * height);
  const out = new Float32Array(width * height);
  const pass = (from, to, n, m, step, jump) => {
    for (let j = 0; j < m; j++) {
      const o = j * jump;
      let s = 0;
      let c = 0;

      for (let i = 0; i <= Math.min(radius, n - 1); i++) {
        s += from[o + i * step];
        c++;
      }

      for (let i = 0; i < n; i++) {
        to[o + i * step] = s / c;
        if (i + radius + 1 < n) {
          s += from[o + (i + radius + 1) * step];
          c++;
        }

        if (i - radius >= 0) {
          s -= from[o + (i - radius) * step];
          c--;
        }
      }
    }
  };

  pass(src, rowsDone, width, height, 1, width);
  pass(rowsDone, out, height, width, width, 1);
  return out;
}

/** Tilt of the writing in degrees: the angle at which rows of ink line up most sharply. */
export function tilt(ink, width, height) {
  const step = Math.max(1, Math.round(width / 500));
  let best = 0;
  let sharpest = -1;

  for (let a = -5; a <= 5; a += 0.25) {
    const slope = Math.tan((a * Math.PI) / 180);
    const rows = new Float32Array(height + width);

    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const v = ink[y * width + x];
        if (v > 60) {
          rows[Math.round((y - x * slope) / step) + Math.ceil((width * 0.1) / step)] += v;
        }
      }
    }

    let sharpness = 0;

    for (let i = 1; i < rows.length; i++) {
      sharpness += (rows[i] - rows[i - 1]) ** 2;
    }

    if (sharpness > sharpest) {
      sharpest = sharpness;
      best = a;
    }
  }

  return best;
}

/** RGBA pixels in, evenly lit grey pixels out (0 = ink, 255 = paper), plus the tilt to undo. */
export function cleanPhoto(rgba, width, height) {
  const grey = new Float32Array(width * height);

  for (let i = 0; i < grey.length; i++) {
    grey[i] = 0.7 * rgba[i * 4] + 0.3 * rgba[i * 4 + 1];
  } // blue pen shows best without the blue channel

  const paper = blur(grey, width, height, Math.round(width / 25));
  const out = new Uint8ClampedArray(width * height);
  const ink = new Uint8ClampedArray(width * height);

  for (let i = 0; i < grey.length; i++) {
    const light = grey[i] / Math.max(1, paper[i]); // 1 = same as the paper around it
    out[i] = Math.max(0, Math.min(255, ((light - 0.45) / 0.45) * 255));
    ink[i] = 255 - out[i];
  }

  return { grey: out, tilt: tilt(ink, width, height) };
}
