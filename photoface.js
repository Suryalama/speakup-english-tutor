// Photo avatar: animates a still face photo on the phone (no paid service).
// The jaw area under the mouth moves down with the loudness of Sam's voice,
// the eyes blink, and the head sways a little and nods while you talk.
// face = { blob, mouth: {x,y}, eyes: {x,y} } with x,y as 0..1 of the image size.
export class PhotoFace {
  constructor(canvas, img, face) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.img = img;
    this.face = face;
    this.open = 0;
    this.nextBlink = performance.now() + 2500;
    this.blinkUntil = 0;
    this.skin = this.sampleSkin();
  }

  // Average colour just above each eye, used to paint closed eyelids.
  sampleSkin() {
    try {
      const t = document.createElement('canvas');
      t.width = this.img.naturalWidth; t.height = this.img.naturalHeight;
      const g = t.getContext('2d');
      g.drawImage(this.img, 0, 0);
      const { x, y } = this.face.eyes;
      const d = (this.face.mouth.y - y) * t.height;
      const px = g.getImageData(Math.round(x * t.width - d * 0.4), Math.round(y * t.height - d * 0.35), 4, 4).data;
      let r = 0, gg = 0, b = 0;
      for (let i = 0; i < px.length; i += 4) { r += px[i]; gg += px[i + 1]; b += px[i + 2]; }
      const n = px.length / 4;
      return `rgb(${Math.round(r / n)},${Math.round(gg / n)},${Math.round(b / n)})`;
    } catch { return 'rgb(200,160,130)'; }
  }

  // level: Sam's voice loudness 0..1; listening: the learner is talking.
  draw(level, listening, now = performance.now()) {
    const { c, g, img } = this;
    const W = c.width, H = c.height;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const m = this.face.mouth, e = this.face.eyes;
    // Crop a square around the face so it fills the circle.
    const d = Math.max(0.05, m.y - e.y) * ih;                // eyes-to-mouth distance in image pixels
    const side = Math.min(iw, ih, d * 4.2);
    const cx = (e.x + m.x) / 2 * iw, cy = (e.y * ih + m.y * ih) / 2;
    let sx = Math.max(0, Math.min(iw - side, cx - side / 2));
    let sy = Math.max(0, Math.min(ih - side, cy - side * 0.48));
    const k = W / side;                                       // image px -> canvas px
    const toC = (x, y) => [(x - sx) * k, (y - sy) * k];

    this.open += (level - this.open) * (level > this.open ? 0.55 : 0.3);
    const drop = this.open * d * 0.22;                        // jaw drop in image px

    g.save();
    // Gentle sway, and a nod while the learner talks.
    const sway = Math.sin(now / 1700) * 0.012;
    const nod = listening ? Math.sin(now / 260) * 0.02 : 0;
    g.translate(W / 2, H * 0.9);
    g.rotate(sway);
    g.translate(-W / 2, -H * 0.9 + nod * H);
    g.drawImage(img, sx, sy, side, side, 0, 0, W, H);

    if (drop > 0.5) {
      const [mx, my] = toC(m.x * iw, m.y * ih);
      const jawW = d * 1.25 * k, jawH = d * 1.0 * k;
      // Dark inside of the mouth.
      g.fillStyle = 'rgb(55,20,22)';
      g.beginPath();
      g.ellipse(mx, my + drop * k * 0.5, d * 0.28 * k, Math.max(1, drop * k * 0.55), 0, 0, Math.PI * 2);
      g.fill();
      // Redraw the lower lip and chin, moved down, clipped to a soft oval.
      g.save();
      g.beginPath();
      g.ellipse(mx, my + jawH * 0.45, jawW / 2, jawH * 0.62, 0, 0, Math.PI * 2);
      g.rect(0, my + jawH * 1.05, W, H);                      // keep the neck below attached
      g.clip();
      const top = m.y * ih + d * 0.02;
      g.drawImage(img, sx, top, side, sy + side - top, 0, (top - sy) * k + drop * k, W, (sy + side - top) * k);
      g.restore();
    }

    // Blink every few seconds.
    if (now > this.nextBlink) { this.blinkUntil = now + 130; this.nextBlink = now + 2800 + Math.random() * 3200; }
    if (now < this.blinkUntil) {
      g.fillStyle = this.skin;
      for (const dx of [-0.42, 0.42]) {
        const [ex, ey] = toC(e.x * iw + dx * d, e.y * ih);
        g.beginPath();
        g.ellipse(ex, ey, d * 0.2 * k, d * 0.1 * k, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  }
}

export function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not open that picture.'));
    img.src = URL.createObjectURL(blob);
  });
}

// Shrinks a photo to at most 800 px so it stays light on the phone.
export async function shrinkPhoto(file) {
  const img = await loadImage(file);
  const s = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((resolve) => c.toBlob((b) => resolve(b || file), 'image/jpeg', 0.88));
}
