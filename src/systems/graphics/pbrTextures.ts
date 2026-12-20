import * as THREE from 'three';
import { HALF_LENGTH, HALF_WIDTH, PITCH_LENGTH, PITCH_WIDTH } from '../physics/ballPhysics';

/**
 * Studio-Grade Procedural PBR Texture & Sculpted Geometry Engine
 * Generates cached, high-resolution Albedo, Normal, Roughness, Face, Jersey, Concrete, and Contact-Shadow assets
 * so the 3D Stadium & Footballers look genuinely broadcast-realistic at 60 FPS with zero external network assets.
 */

const textureCache = new Map<string, THREE.CanvasTexture>();

function getCachedTexture(key: string, builder: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;
  const created = builder();
  textureCache.set(key, created);
  return created;
}

/** Deterministic PRNG for organic noise without flickering across renders */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft radial gradient contact shadow texture (replaces harsh flat dark discs) */
export function getSoftShadowTexture(): THREE.CanvasTexture {
  return getCachedTexture('soft-contact-shadow', () => {
    const s = 128;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
    g.addColorStop(0.45, 'rgba(0, 0, 0, 0.28)');
    g.addColorStop(0.78, 'rgba(0, 0, 0, 0.08)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  });
}

/** Breathable athletic jersey fabric micro-weave bump map */
export function getFabricBumpTexture(): THREE.CanvasTexture {
  return getCachedTexture('fabric-weave-bump', () => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        const bright = ((x + y) / 4) % 2 === 0;
        ctx.fillStyle = bright ? '#989898' : '#6c6c6c';
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // Subtle stitched horizontal athletic mesh bands
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 0; y < s; y += 16) {
      ctx.fillRect(0, y, s, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    return tex;
  });
}

/**
 * Full UV-mapped Pro Football Jersey Albedo Texture (wraps cylinder/lathe torso cleanly)
 * Note: Three.js Cylinder/Lathe UVs map u=0.5 to +Z (front) and u=0/1 to -Z (back).
 */
export function getProJerseyTexture(
  primary: string,
  secondary: string,
  number: number,
  isReferee: boolean,
  isGoalkeeper: boolean
): THREE.CanvasTexture {
  const key = `jersey-${primary}-${secondary}-${number}-${isReferee ? 1 : 0}-${isGoalkeeper ? 1 : 0}`;
  return getCachedTexture(key, () => {
    const w = 512;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    // Base rich jersey color with subtle vertical athletic shading
    const baseCol = new THREE.Color(primary);
    const luma = 0.299 * baseCol.r + 0.587 * baseCol.g + 0.114 * baseCol.b;
    const darker = baseCol.clone().multiplyScalar(0.84).getStyle();
    const lighter = baseCol.clone().lerp(new THREE.Color('#ffffff'), 0.12).getStyle();

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, lighter);
    grad.addColorStop(0.55, primary);
    grad.addColorStop(1, darker);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle tonal jacquard athletic stripe pattern (real modern kit detail)
    ctx.fillStyle = luma > 0.55 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.045)';
    for (let x = 0; x < w; x += 24) {
      ctx.fillRect(x, 0, 10, h);
    }

    // Breathable micro-perforated side panels (at u=0.25 left side & u=0.75 right side)
    ctx.fillStyle = secondary;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(w * 0.23, h * 0.16, w * 0.042, h * 0.78);
    ctx.fillRect(w * 0.728, h * 0.16, w * 0.042, h * 0.78);
    ctx.globalAlpha = 1;

    // Subtle realistic chest/ribcage cloth folds & muscle contour AO
    const shadeChest = ctx.createRadialGradient(w * 0.5, h * 0.34, 14, w * 0.5, h * 0.38, 128);
    shadeChest.addColorStop(0, 'rgba(255,255,255,0.09)');
    shadeChest.addColorStop(0.65, 'rgba(0,0,0,0.02)');
    shadeChest.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = shadeChest;
    ctx.fillRect(w * 0.25, 0, w * 0.5, h);

    // Bottom hem stitching
    ctx.fillStyle = secondary;
    ctx.fillRect(0, h - 18, w, 12);

    // Top ribbed athletic collar band
    ctx.fillStyle = secondary;
    ctx.fillRect(0, 0, w, 28);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 28, w, 6);

    const ink = luma > 0.62 ? '#0f172a' : '#ffffff';
    const outline = luma > 0.62 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.45)';

    if (!isReferee) {
      // FRONT CENTER is at x = w * 0.50 (LatheGeometry +Z seam offset)
      // Club Crest Shield (wearer's left chest -> slightly right of center in UV)
      const crestX = w * 0.585;
      const crestY = h * 0.255;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(crestX, crestY - 22);
      ctx.lineTo(crestX + 18, crestY - 14);
      ctx.lineTo(crestX + 15, crestY + 10);
      ctx.lineTo(crestX, crestY + 23);
      ctx.lineTo(crestX - 15, crestY + 10);
      ctx.lineTo(crestX - 18, crestY - 14);
      ctx.closePath();
      ctx.fillStyle = secondary;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#f8fafc';
      ctx.stroke();
      // Mini gold star inside crest
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(crestX, crestY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Athletic Kit Manufacturer Mark (wearer's right chest)
      const brandX = w * 0.415;
      const brandY = h * 0.255;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(brandX - 14, brandY + 4);
      ctx.quadraticCurveTo(brandX - 2, brandY + 14, brandX + 16, brandY - 8);
      ctx.stroke();

      // Sleek Front Sponsor Wordmark (Clean European Pro Style)
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 28px sans-serif';
      ctx.fillStyle = ink;
      ctx.fillText(isGoalkeeper ? 'PRO GK' : 'AERO FLY', w * 0.5, h * 0.46);
      ctx.font = '700 11px sans-serif';
      ctx.globalAlpha = 0.78;
      ctx.fillText('OFFICIAL MATCH KIT', w * 0.5, h * 0.525);
      ctx.restore();

      // BACK CENTER is at u = 0.0 / 1.0 (split cleanly across left/right edges of texture!)
      const drawBackNumber = (cx: number) => {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // Subtle player nameplate stripe above number
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(cx - 46, h * 0.19, 92, 12);
        ctx.globalAlpha = 1;
        // Bold pro-league jersey number with crisp contrast stroke
        ctx.font = '900 156px sans-serif';
        ctx.lineWidth = 7;
        ctx.strokeStyle = outline;
        ctx.strokeText(String(number), cx, h * 0.5);
        ctx.fillStyle = ink;
        ctx.fillText(String(number), cx, h * 0.5);
        ctx.restore();
      };
      drawBackNumber(0);
      drawBackNumber(w);
    } else {
      // Referee chest pockets + FIFA badge
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.37, h * 0.22, 48, 56);
      ctx.strokeRect(w * 0.535, h * 0.22, 48, 56);
      ctx.fillStyle = '#facc15';
      ctx.font = '900 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FIFA', w * 0.58, h * 0.28);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  });
}

/**
 * Painted Realistic Anatomical Face Texture (maps cleanly onto sculpted head UV where u=0.5 faces +Z!)
 */
export function getPlayerFaceTexture(
  skinTone: string,
  hairColor: string,
  seedNum: number
): THREE.CanvasTexture {
  const key = `face-${skinTone}-${hairColor}-${seedNum % 5}`;
  return getCachedTexture(key, () => {
    const w = 512;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    const skinCol = new THREE.Color(skinTone);
    const warmBlush = skinCol.clone().lerp(new THREE.Color('#c85a4a'), 0.22).getStyle();
    const shadowSkin = skinCol.clone().multiplyScalar(0.76).getStyle();
    const highlightSkin = skinCol.clone().lerp(new THREE.Color('#fff5eb'), 0.18).getStyle();

    ctx.fillStyle = skinTone;
    ctx.fillRect(0, 0, w, h);

    // Soft anatomical ambient occlusion: darker under jaw & back of neck, warmer cheeks
    const topLight = ctx.createLinearGradient(0, 0, 0, h);
    topLight.addColorStop(0, shadowSkin);
    topLight.addColorStop(0.28, highlightSkin);
    topLight.addColorStop(0.58, skinTone);
    topLight.addColorStop(0.86, shadowSkin);
    topLight.addColorStop(1, shadowSkin);
    ctx.fillStyle = topLight;
    ctx.fillRect(0, 0, w, h);

    // Front face center is at x = w * 0.5, y = h * 0.5
    const fx = w * 0.5;
    const fy = h * 0.52;

    // Warm realistic cheek flush & nose-bridge highlight
    for (const s of [-1, 1]) {
      const cg = ctx.createRadialGradient(fx + s * 46, fy + 22, 4, fx + s * 46, fy + 22, 34);
      cg.addColorStop(0, warmBlush);
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(fx + s * 46, fy + 22, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle nose bridge highlight & nostril shadows
    const noseG = ctx.createLinearGradient(fx, fy - 18, fx, fy + 28);
    noseG.addColorStop(0, 'rgba(255,255,255,0.16)');
    noseG.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = noseG;
    ctx.fillRect(fx - 8, fy - 16, 16, 40);
    ctx.fillStyle = shadowSkin;
    ctx.beginPath();
    ctx.ellipse(fx - 7, fy + 25, 5, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(fx + 7, fy + 25, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Realistic Eye Sockets, Eyelids, Sclera, Detailed Iris & Specular Catchlight
    for (const s of [-1, 1]) {
      const ex = fx + s * 36;
      const ey = fy - 12;

      // Soft eye-socket shading
      const sockG = ctx.createRadialGradient(ex, ey, 4, ex, ey, 24);
      sockG.addColorStop(0, 'rgba(30,15,10,0.22)');
      sockG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sockG;
      ctx.beginPath();
      ctx.arc(ex, ey, 24, 0, Math.PI * 2);
      ctx.fill();

      // Almond eye sclera
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 14, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iris (warm dark brown / hazel)
      ctx.fillStyle = seedNum % 4 === 0 ? '#3b5b76' : '#3a2417';
      ctx.beginPath();
      ctx.arc(ex, ey, 6.2, 0, Math.PI * 2);
      ctx.fill();

      // Pupil
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Specular stadium floodlight catchlight in eye!
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + 2, ey - 2, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Upper lash/eyelid crease
      ctx.strokeStyle = '#1c120d';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(ex, ey + 3, 14.5, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      // Natural sculpted eyebrow
      ctx.strokeStyle = hairColor;
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - s * 15, ey - 16);
      ctx.quadraticCurveTo(ex, ey - 22, ex + s * 16, ey - 14);
      ctx.stroke();
    }

    // Realistic Sculpted Lips & Mouth Line
    ctx.fillStyle = skinCol.clone().lerp(new THREE.Color('#9e4747'), 0.45).getStyle();
    ctx.beginPath();
    ctx.ellipse(fx, fy + 50, 21, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 14, 14, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(fx - 20, fy + 50);
    ctx.quadraticCurveTo(fx, fy + 52, fx + 20, fy + 50);
    ctx.stroke();

    // Subtle athletic stubble / short beard on ~40% of players for authentic variety!
    if (seedNum % 5 === 1 || seedNum % 5 === 3) {
      const beardG = ctx.createRadialGradient(fx, fy + 68, 12, fx, fy + 62, 66);
      beardG.addColorStop(0, 'rgba(20, 14, 10, 0.38)');
      beardG.addColorStop(0.7, 'rgba(20, 14, 10, 0.22)');
      beardG.addColorStop(1, 'rgba(20, 14, 10, 0)');
      ctx.fillStyle = beardG;
      ctx.beginPath();
      ctx.ellipse(fx, fy + 64, 64, 48, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hairline fade at crown, temples & back of neck
    const hairGrad = ctx.createLinearGradient(0, 0, 0, h * 0.4);
    hairGrad.addColorStop(0, hairColor);
    hairGrad.addColorStop(0.65, hairColor);
    hairGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hairGrad;
    ctx.fillRect(0, 0, w, h * 0.34);

    // Back-of-head tapered fade (u < 0.26 and u > 0.74)
    ctx.fillStyle = hairColor;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(0, h * 0.24, w * 0.24, h * 0.42);
    ctx.fillRect(w * 0.76, h * 0.24, w * 0.24, h * 0.42);
    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * 4K-Grade Photorealistic Broadcast Football Pitch Suite (Albedo + True Sobel Normal Map + Roughness Map)
 */
export function getProPitchTextureSuite(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const map = getCachedTexture('pro-pitch-albedo-v2', () => {
    const w = 2048;
    const h = 1360;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const rng = mulberry32(20260401);

    // Deep Premier League / Champions League lush ryegrass base
    ctx.fillStyle = '#1f6425';
    ctx.fillRect(0, 0, w, h);

    // Rich alternating mowed lawn bands (soft edge gradient, realistic lawn-roller light bend!)
    const stripeCount = 18;
    const stripeW = w / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      const g = ctx.createLinearGradient(i * stripeW, 0, (i + 1) * stripeW, 0);
      if (i % 2 === 0) {
        g.addColorStop(0, '#297c31');
        g.addColorStop(0.5, '#2e8836');
        g.addColorStop(1, '#27762f');
      } else {
        g.addColorStop(0, '#1e6425');
        g.addColorStop(0.5, '#226d2a');
        g.addColorStop(1, '#1d5e24');
      }
      ctx.fillStyle = g;
      ctx.fillRect(i * stripeW, 0, stripeW + 1, h);
    }

    // Subtle secondary cross-cut checkerboard sheen (classic Champions League stadium lawn)
    const hStripes = 12;
    const hStripeH = h / hStripes;
    for (let j = 0; j < hStripes; j++) {
      ctx.fillStyle = j % 2 === 0 ? 'rgba(255,255,235,0.036)' : 'rgba(5,28,8,0.042)';
      ctx.fillRect(0, j * hStripeH, w, hStripeH);
    }

    // Organic grass blade & soil micro-grain (45,000 tiny grass strokes!)
    for (let i = 0; i < 45000; i++) {
      const gx = rng() * w;
      const gy = rng() * h;
      const bright = rng();
      if (bright > 0.6) ctx.fillStyle = 'rgba(170, 230, 120, 0.045)';
      else if (bright > 0.25) ctx.fillStyle = 'rgba(12, 46, 15, 0.055)';
      else ctx.fillStyle = 'rgba(110, 96, 56, 0.03)';
      ctx.fillRect(gx, gy, 2.2, 1.4);
    }

    const marginX = 56;
    const marginY = 44;
    const innerW = w - marginX * 2;
    const innerH = h - marginY * 2;
    const px = (metersX: number) => marginX + ((metersX + HALF_LENGTH) / PITCH_LENGTH) * innerW;
    const py = (metersZ: number) => marginY + ((metersZ + HALF_WIDTH) / PITCH_WIDTH) * innerH;
    const scaleX = innerW / PITCH_LENGTH;
    const scaleY = innerH / PITCH_WIDTH;

    // Realistic worn turf in both 6-yard goalmouths, penalty spots, and center spot!
    for (const side of [-1, 1]) {
      const gx = px(side * (HALF_LENGTH - 1.9));
      const gy = py(0);
      const grad = ctx.createRadialGradient(gx, gy, 6, gx, gy, 76);
      grad.addColorStop(0, 'rgba(132, 108, 66, 0.34)');
      grad.addColorStop(0.5, 'rgba(122, 104, 62, 0.14)');
      grad.addColorStop(1, 'rgba(122, 104, 62, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 54, 92, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle penalty spot turf wear
      const spx = px(side * (HALF_LENGTH - 11));
      const spg = ctx.createRadialGradient(spx, gy, 2, spx, gy, 22);
      spg.addColorStop(0, 'rgba(132, 110, 68, 0.26)');
      spg.addColorStop(1, 'rgba(132, 110, 68, 0)');
      ctx.fillStyle = spg;
      ctx.beginPath();
      ctx.arc(spx, gy, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle stadium perimeter dark-green mown apron border outside touchlines
    ctx.fillStyle = 'rgba(8, 36, 12, 0.28)';
    ctx.fillRect(0, 0, w, marginY - 2);
    ctx.fillRect(0, h - marginY + 2, w, marginY);
    ctx.fillRect(0, 0, marginX - 2, h);
    ctx.fillRect(w - marginX + 2, 0, marginX, h);

    // Crisp FIFA Chalk Markings (soft double-pass for realistic grass-blade paint edge)
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.93)';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeRect(px(-HALF_LENGTH), py(-HALF_WIDTH), innerW, innerH);

    // Halfway line & center circle
    ctx.beginPath();
    ctx.moveTo(px(0), py(-HALF_WIDTH));
    ctx.lineTo(px(0), py(HALF_WIDTH));
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(px(0), py(0), 9.15 * scaleX, 9.15 * scaleY, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px(0), py(0), 6.2, 0, Math.PI * 2);
    ctx.fill();

    const drawBox = (side: -1 | 1) => {
      const goalX = side * HALF_LENGTH;
      const penX = side === -1 ? goalX : goalX - 16.5;
      ctx.strokeRect(px(penX), py(-20.16), 16.5 * scaleX, 40.32 * scaleY);

      const sixX = side === -1 ? goalX : goalX - 5.5;
      ctx.strokeRect(px(sixX), py(-9.16), 5.5 * scaleX, 18.32 * scaleY);

      const spotX = side === -1 ? goalX + 11 : goalX - 11;
      ctx.beginPath();
      ctx.arc(px(spotX), py(0), 5.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      if (side === -1) {
        ctx.ellipse(px(spotX), py(0), 9.15 * scaleX, 9.15 * scaleY, 0, -0.92, 0.92);
      } else {
        ctx.ellipse(
          px(spotX),
          py(0),
          9.15 * scaleX,
          9.15 * scaleY,
          0,
          Math.PI - 0.92,
          Math.PI + 0.92
        );
      }
      ctx.stroke();
    };
    drawBox(-1);
    drawBox(1);

    // Authentic FIFA 9.15m Corner Hash Marks outside touchlines & goal lines
    ctx.lineWidth = 4;
    [-1, 1].forEach((sx) => {
      [-1, 1].forEach((sz) => {
        const hx = px(sx * (HALF_LENGTH - 9.15));
        const hy = py(sz * HALF_WIDTH);
        ctx.beginPath();
        ctx.moveTo(hx, hy + sz * 5);
        ctx.lineTo(hx, hy + sz * 15);
        ctx.stroke();
      });
    });

    // Dashed FIFA Manager Technical Area Boxes outside North Dugouts!
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.strokeRect(px(-19.5), py(-HALF_WIDTH) - 34, 11 * scaleX, 26);
    ctx.strokeRect(px(8.5), py(-HALF_WIDTH) - 34, 11 * scaleX, 26);
    ctx.restore();

    // Corner arcs
    const corners: Array<[number, number, number, number]> = [
      [-HALF_LENGTH, -HALF_WIDTH, 0, Math.PI * 0.5],
      [HALF_LENGTH, -HALF_WIDTH, Math.PI * 0.5, Math.PI],
      [HALF_LENGTH, HALF_WIDTH, Math.PI, Math.PI * 1.5],
      [-HALF_LENGTH, HALF_WIDTH, Math.PI * 1.5, Math.PI * 2],
    ];
    for (const [cx, cz, a0, a1] of corners) {
      ctx.beginPath();
      ctx.arc(px(cx), py(cz), 1.3 * scaleX, a0, a1);
      ctx.stroke();
    }

    // Technical Area Boxes painted near team dugouts (south sideline)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(px(-19.5), py(HALF_WIDTH + 0.5), 11 * scaleX, 2.0 * scaleY);
    ctx.strokeRect(px(8.5), py(HALF_WIDTH + 0.5), 11 * scaleX, 2.0 * scaleY);
    ctx.setLineDash([]);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 16;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });

  // True Sobel-derived grass-blade Normal Map for photorealistic turf specular sheen!
  const normalMap = getCachedTexture('pro-pitch-normal-v2', () => {
    const s = 256;
    const rng = mulberry32(991122);
    const height = new Float32Array(s * s);
    for (let i = 0; i < s * s; i++) {
      height[i] = rng() * 0.65 + (i % 3 === 0 ? 0.35 : 0);
    }
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(s, s);
    const at = (x: number, y: number) => height[((y + s) % s) * s + ((x + s) % s)];
    const strength = 2.2;
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
        const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
        const nz = 1.0;
        const len = Math.hypot(dx, dy, nz);
        const idx = (y * s + x) * 4;
        img.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
        img.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
        img.data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 24);
    return tex;
  });

  const roughnessMap = getCachedTexture('pro-pitch-roughness-v2', () => {
    const s = 256;
    const rng = mulberry32(445566);
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 165 + Math.floor(rng() * 75);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(20, 14);
    return tex;
  });

  return { map, normalMap, roughnessMap };
}

/**
 * Transparent Broadcast Overlay Texture (Alternating Mowed Lawn Roller Stripes + Worn Goalmouths + Crisp FIFA Chalk Lines)
 * Designed to layer directly over the real 2K Photoscanned Grass004 PBR Texture so real grass detail shines through!
 */
export function getPitchMarkingsOverlayTexture(): THREE.CanvasTexture {
  return getCachedTexture('pro-pitch-markings-overlay-v1', () => {
    const w = 2048;
    const h = 1360;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    // Subtle alternating lawn-roller stripes (semi-transparent so real photoscanned Grass004 shows through!)
    const stripeCount = 18;
    const stripeW = w / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(180, 255, 160, 0.095)' : 'rgba(4, 26, 8, 0.16)';
      ctx.fillRect(i * stripeW, 0, stripeW + 1, h);
    }
    const hStripes = 10;
    const hStripeH = h / hStripes;
    for (let j = 0; j < hStripes; j++) {
      ctx.fillStyle = j % 2 === 0 ? 'rgba(255, 255, 240, 0.035)' : 'rgba(0, 18, 4, 0.045)';
      ctx.fillRect(0, j * hStripeH, w, hStripeH);
    }

    const marginX = 56;
    const marginY = 44;
    const innerW = w - marginX * 2;
    const innerH = h - marginY * 2;
    const px = (metersX: number) => marginX + ((metersX + HALF_LENGTH) / PITCH_LENGTH) * innerW;
    const py = (metersZ: number) => marginY + ((metersZ + HALF_WIDTH) / PITCH_WIDTH) * innerH;
    const scaleX = innerW / PITCH_LENGTH;
    const scaleY = innerH / PITCH_WIDTH;

    // Realistic worn sandy turf in both 6-yard goalmouths & penalty spots
    for (const side of [-1, 1]) {
      const gx = px(side * (HALF_LENGTH - 1.9));
      const gy = py(0);
      const grad = ctx.createRadialGradient(gx, gy, 8, gx, gy, 74);
      grad.addColorStop(0, 'rgba(128, 98, 56, 0.36)');
      grad.addColorStop(1, 'rgba(128, 98, 56, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 52, 88, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp FIFA Chalk Markings
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeRect(px(-HALF_LENGTH), py(-HALF_WIDTH), innerW, innerH);

    ctx.beginPath();
    ctx.moveTo(px(0), py(-HALF_WIDTH));
    ctx.lineTo(px(0), py(HALF_WIDTH));
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(px(0), py(0), 9.15 * scaleX, 9.15 * scaleY, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px(0), py(0), 6.2, 0, Math.PI * 2);
    ctx.fill();

    const drawBox = (side: -1 | 1) => {
      const goalX = side * HALF_LENGTH;
      const penX = side === -1 ? goalX : goalX - 16.5;
      ctx.strokeRect(px(penX), py(-20.16), 16.5 * scaleX, 40.32 * scaleY);

      const sixX = side === -1 ? goalX : goalX - 5.5;
      ctx.strokeRect(px(sixX), py(-9.16), 5.5 * scaleX, 18.32 * scaleY);

      const spotX = side === -1 ? goalX + 11 : goalX - 11;
      ctx.beginPath();
      ctx.arc(px(spotX), py(0), 5.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      if (side === -1) {
        ctx.ellipse(px(spotX), py(0), 9.15 * scaleX, 9.15 * scaleY, 0, -0.92, 0.92);
      } else {
        ctx.ellipse(
          px(spotX),
          py(0),
          9.15 * scaleX,
          9.15 * scaleY,
          0,
          Math.PI - 0.92,
          Math.PI + 0.92
        );
      }
      ctx.stroke();
    };
    drawBox(-1);
    drawBox(1);

    // Authentic FIFA 9.15m Corner Hash Marks outside touchlines & goal lines
    ctx.lineWidth = 4;
    [-1, 1].forEach((sx) => {
      [-1, 1].forEach((sz) => {
        const hx = px(sx * (HALF_LENGTH - 9.15));
        const hy = py(sz * HALF_WIDTH);
        ctx.beginPath();
        ctx.moveTo(hx, hy + sz * 5);
        ctx.lineTo(hx, hy + sz * 15);
        ctx.stroke();
      });
    });

    // Dashed FIFA Manager Technical Area Boxes outside North Dugouts!
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.strokeRect(px(-19.5), py(-HALF_WIDTH) - 34, 11 * scaleX, 26);
    ctx.strokeRect(px(8.5), py(-HALF_WIDTH) - 34, 11 * scaleX, 26);
    ctx.restore();

    const corners: Array<[number, number, number, number]> = [
      [-HALF_LENGTH, -HALF_WIDTH, 0, Math.PI * 0.5],
      [HALF_LENGTH, -HALF_WIDTH, Math.PI * 0.5, Math.PI],
      [HALF_LENGTH, HALF_WIDTH, Math.PI, Math.PI * 1.5],
      [-HALF_LENGTH, HALF_WIDTH, Math.PI * 1.5, Math.PI * 2],
    ];
    for (const [cx, cz, a0, a1] of corners) {
      ctx.beginPath();
      ctx.arc(px(cx), py(cz), 1.3 * scaleX, a0, a1);
      ctx.stroke();
    }

    // Technical Area Boxes
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(px(-19.5), py(HALF_WIDTH + 0.5), 11 * scaleX, 2.0 * scaleY);
    ctx.strokeRect(px(8.5), py(HALF_WIDTH + 0.5), 11 * scaleX, 2.0 * scaleY);
    ctx.setLineDash([]);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 16;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Realistic Architectural Stadium Concrete Terrace Texture (with yellow safety stairs & seating steps!) */
export function getStadiumConcreteTexture(accentColor: string): THREE.CanvasTexture {
  return getCachedTexture(`stadium-concrete-${accentColor}`, () => {
    const w = 512;
    const h = 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const rng = mulberry32(773311);

    ctx.fillStyle = '#1e2736';
    ctx.fillRect(0, 0, w, h);

    // Concrete grain & subtle weathering
    for (let i = 0; i < 4000; i++) {
      const v = rng() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      ctx.fillStyle = v;
      ctx.fillRect(rng() * w, rng() * h, 3, 2);
    }

    // Horizontal concrete riser edge highlight
    ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.fillRect(0, 0, w, 8);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(0, h - 14, w, 14);

    // Vertical stadium aisle stairways with yellow safety edge steps!
    for (const aisleX of [64, 192, 320, 448]) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(aisleX - 12, 0, 24, h);
      ctx.fillStyle = '#facc15';
      for (let sy = 8; sy < h; sy += 24) {
        ctx.fillRect(aisleX - 10, sy, 20, 4);
      }
    }

    // Subtle colored seat-row strip imprint
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(0, h * 0.38, w, 26);
    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Realistic VIP Glass Skybox Facade Texture (interior lounges, lit ceiling panels, dark mullions!) */
export function getVipSkyboxTexture(isNight: boolean): THREE.CanvasTexture {
  return getCachedTexture(`vip-skybox-${isNight ? 'night' : 'day'}`, () => {
    const w = 1024;
    const h = 128;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    const bayW = 64;
    for (let x = 0; x < w; x += bayW) {
      const lit = (x / bayW) % 5 !== 2;
      const g = ctx.createLinearGradient(x, 12, x, h - 12);
      if (lit) {
        g.addColorStop(0, isNight ? '#fef08a' : '#dbeafe');
        g.addColorStop(0.35, isNight ? '#d97706' : '#64748b');
        g.addColorStop(1, isNight ? '#291808' : '#1e293b');
      } else {
        g.addColorStop(0, '#1e293b');
        g.addColorStop(1, '#090e1a');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x + 4, 10, bayW - 8, h - 20);

      // Subtle glass diagonal specular reflection
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(x + 8, 10);
      ctx.lineTo(x + 26, 10);
      ctx.lineTo(x + 12, h - 10);
      ctx.lineTo(x + 4, h - 10);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp horizontal steel window frames
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 10, w, 10);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(6, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

// ============================================================================
// SHARED ANATOMICAL SCULPTED GEOMETRIES (Memoized once globally for 60 FPS!)
// ============================================================================

export interface SculptedPlayerGeometries {
  head: THREE.BufferGeometry;
  torso: THREE.BufferGeometry;
  shortsPelvis: THREE.BufferGeometry;
  thigh: THREE.BufferGeometry;
  calfSock: THREE.BufferGeometry;
  upperArm: THREE.BufferGeometry;
  forearm: THREE.BufferGeometry;
  cleatUpper: THREE.BufferGeometry;
  hand: THREE.BufferGeometry;
  gkGlove: THREE.BufferGeometry;
}

let cachedGeoms: SculptedPlayerGeometries | null = null;

/**
 * Builds organic, contoured athletic body meshes using LatheGeometry & vertex-sculpted BufferGeometry
 * so every footballer has natural pectoral/waist taper, muscular quadriceps/calves, a real jaw/cheekbone skull,
 * and sleek pointed football cleats — ZERO blocky boxes!
 */
export function getSculptedPlayerGeometries(): SculptedPlayerGeometries {
  if (cachedGeoms) return cachedGeoms;

  // 1. Sculpted Anatomical Head (continuous skull + brow ridge + cheekbones + tapered jaw + chin!)
  // phiStart = -PI/2 maps UV u=0.5 exactly to +Z front face and u=0/1 to -Z back of head!
  const head = new THREE.SphereGeometry(0.132, 24, 20, -Math.PI / 2, Math.PI * 2);
  const hPos = head.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    let x = hPos.getX(i);
    let y = hPos.getY(i);
    let z = hPos.getZ(i);

    // Slightly taller cranium-to-chin oval proportion
    y *= 1.14;
    // Slightly narrower temples than depth
    x *= 0.91;
    // Sculpt tapered jawline & chin below eye level (y < 0)
    if (y < 0) {
      const jawT = Math.min(1, -y / 0.14);
      x *= 1 - jawT * 0.28;
      // Forward chin prominence on front (+Z)
      if (z > 0) {
        z += jawT * 0.014 * (1 - Math.abs(x) * 4);
      } else {
        // Tuck occipital/neck under-skull cleanly
        z *= 1 - jawT * 0.18;
      }
    }
    // Subtle brow ridge & cheek fullness
    if (z > 0.05 && y > 0.01 && y < 0.055) {
      z += 0.008;
    }
    hPos.setXYZ(i, x, y, z);
  }
  head.computeVertexNormals();

  // 2. Sculpted Athletic V-Taper Torso (centered around y=0, height 0.56m, oval chest cross-section!)
  const torsoPts = [
    new THREE.Vector2(0.155, -0.28), // bottom jersey hem
    new THREE.Vector2(0.162, -0.2),  // athletic waist
    new THREE.Vector2(0.172, -0.08), // lower ribcage
    new THREE.Vector2(0.198, 0.06),  // broad chest / lats
    new THREE.Vector2(0.218, 0.19),  // pectoral peak / upper chest
    new THREE.Vector2(0.195, 0.255), // shoulder slope
    new THREE.Vector2(0.088, 0.285), // collar neck base
  ];
  // phiStart = PI maps UV u=0.5 exactly to +Z front chest and u=0/1 to -Z back number!
  // Flip uv.x (1 - u) so left-to-right text & back numbers read cleanly without horizontal mirroring!
  const torso = new THREE.LatheGeometry(torsoPts, 24, Math.PI, Math.PI * 2);
  const tUv = torso.attributes.uv;
  for (let i = 0; i < tUv.count; i++) {
    tUv.setX(i, 1 - tUv.getX(i));
  }
  tUv.needsUpdate = true;
  // Flatten Z slightly for authentic human chest-vs-shoulder proportions!
  torso.scale(1.06, 1.0, 0.78);
  torso.computeVertexNormals();

  // 3. Athletic Shorts Pelvis
  const pelvisPts = [
    new THREE.Vector2(0.178, -0.11),
    new THREE.Vector2(0.188, -0.02),
    new THREE.Vector2(0.172, 0.08),
    new THREE.Vector2(0.162, 0.12),
  ];
  const shortsPelvis = new THREE.LatheGeometry(pelvisPts, 18);
  shortsPelvis.scale(1.04, 1.0, 0.84);
  shortsPelvis.computeVertexNormals();

  // 4. Muscular Thigh (quadriceps bulge tapering smoothly to knee, origin at top hip)
  const thighPts = [
    new THREE.Vector2(0.056, -0.38), // knee top
    new THREE.Vector2(0.065, -0.28), // lower quad
    new THREE.Vector2(0.082, -0.14), // mid muscular thigh
    new THREE.Vector2(0.088, -0.03), // upper thigh
    new THREE.Vector2(0.078, 0.02),
  ];
  const thigh = new THREE.LatheGeometry(thighPts, 16);
  thigh.computeVertexNormals();

  // 5. Sculpted Calf & Compression Sock (gastrocnemius bulge tapering sharply to slender ankle!)
  const calfPts = [
    new THREE.Vector2(0.039, -0.34), // ankle bone
    new THREE.Vector2(0.044, -0.25), // lower achilles
    new THREE.Vector2(0.058, -0.14), // calf muscle peak + shin guard
    new THREE.Vector2(0.056, -0.05), // upper sock cuff
    new THREE.Vector2(0.052, 0.0),   // knee joint
  ];
  const calfSock = new THREE.LatheGeometry(calfPts, 16);
  calfSock.computeVertexNormals();

  // 6. Sculpted Upper Arm (deltoid + bicep taper)
  const upperArmPts = [
    new THREE.Vector2(0.046, -0.23), // elbow
    new THREE.Vector2(0.056, -0.13), // bicep / sleeve
    new THREE.Vector2(0.064, -0.04), // deltoid
    new THREE.Vector2(0.048, 0.03),
  ];
  const upperArm = new THREE.LatheGeometry(upperArmPts, 14);
  upperArm.computeVertexNormals();

  // 7. Sculpted Forearm (muscular upper forearm tapering to wrist)
  const forearmPts = [
    new THREE.Vector2(0.031, -0.22), // wrist
    new THREE.Vector2(0.038, -0.12),
    new THREE.Vector2(0.046, -0.03), // upper forearm
    new THREE.Vector2(0.042, 0.01),
  ];
  const forearm = new THREE.LatheGeometry(forearmPts, 12);
  forearm.computeVertexNormals();

  // 8. Sleek Contoured Pro Football Cleat (organic streamlined silhouette — NO brick box!)
  const cleatUpper = new THREE.SphereGeometry(1, 16, 12);
  const cPos = cleatUpper.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    let x = cPos.getX(i) * 0.054;
    let y = cPos.getY(i) * 0.048;
    let z = cPos.getZ(i) * 0.138;
    // Flat sole bottom
    if (y < -0.028) y = -0.032;
    // Sleek low-profile aerodynamic toe-box toward +Z
    if (z > 0.02) {
      const toeT = (z - 0.02) / 0.118;
      y = Math.min(y, 0.038 - toeT * 0.032);
      x *= 1 - toeT * 0.24;
    }
    // Raised Achilles heel counter toward -Z
    if (z < -0.04 && y > 0) {
      y *= 1.15;
    }
    cPos.setXYZ(i, x, y, z);
  }
  cleatUpper.computeVertexNormals();

  // 9. Sculpted Anatomical Hand & Padded GK Glove
  const hand = new THREE.SphereGeometry(0.042, 10, 10);
  hand.scale(0.85, 1.35, 0.58);
  const gkGlove = new THREE.SphereGeometry(0.056, 12, 10);
  gkGlove.scale(0.92, 1.38, 0.68);

  cachedGeoms = {
    head,
    torso,
    shortsPelvis,
    thigh,
    calfSock,
    upperArm,
    forearm,
    cleatUpper,
    hand,
    gkGlove,
  };
  return cachedGeoms;
}

let cachedGrassTuft: THREE.BufferGeometry | null = null;

/** Crossed-blade realistic 3D grass tuft geometry (2 intersecting tapered grass blades) */
export function getGrassTuftGeometry(): THREE.BufferGeometry {
  if (cachedGrassTuft) return cachedGrassTuft;
  const g = new THREE.BufferGeometry();
  // Two crossed triangles (blade A along X, blade B along Z) forming a lush micro grass tuft
  const verts = new Float32Array([
    // Blade A
    -0.32, 0.0, 0.0,
     0.32, 0.0, 0.0,
     0.04, 1.0, 0.06,
    // Blade B
     0.0, 0.0, -0.32,
     0.0, 0.0,  0.32,
    -0.05, 0.92, -0.04,
  ]);
  const normals = new Float32Array([
    0, 0.4, 0.9,  0, 0.4, 0.9,  0, 0.8, 0.6,
    0.9, 0.4, 0,  0.9, 0.4, 0,  0.6, 0.8, 0,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  cachedGrassTuft = g;
  return g;
}
