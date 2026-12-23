/* Pirate Island — procedural scenery, target models and destruction. */
(function () {
'use strict';

const PI = Math.PI, TAU = 2 * PI;
const random = (lo, hi) => lo + Math.random() * (hi - lo);
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const paint = (color, roughness = .78, metalness = 0, map = null) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, map });

function texture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.encoding = THREE.sRGBEncoding;
  return map;
}

function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

const box = (p, m, w, h, d, x, y, z) => mesh(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
const round = (p, m, a, b, h, x, y, z, n = 12) =>
  mesh(p, new THREE.CylinderGeometry(a, b, h, n), m, x, y, z);

function spar(parent, material, radius, start, end, taper = 1) {
  const delta = end.clone().sub(start), center = start.clone().lerp(end, .5);
  const o = round(parent, material, radius * taper, radius, delta.length(), center.x, center.y, center.z, 7);
  o.quaternion.setFromUnitVectors(vector(0, 1, 0), delta.normalize());
  return o;
}

// Bake rigid details once, preserving UVs and tinting each part with vertex colors.
// Repeated targets then share the same geometry and materials across all resets.
function bake(root, shadows = true) {
  const batches = new Map();
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    const key = [m.map && m.map.id, m.metalness, m.roughness, m.side].join(':');
    if (!batches.has(key)) {
      const material = m.clone();
      material.color.set(0xffffff);
      material.vertexColors = true;
      batches.set(key, { material, position: [], normal: [], uv: [], color: [] });
    }
    const data = batches.get(key);
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
    for (const name of ['position', 'normal', 'uv']) {
      for (const value of g.attributes[name].array) data[name].push(value);
    }
    for (let i = 0; i < g.attributes.position.count; i++) data.color.push(m.color.r, m.color.g, m.color.b);
    g.dispose();
    o.geometry.dispose();
  });
  root.clear();
  for (const data of batches.values()) {
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color']) {
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(data[name], name === 'uv' ? 2 : 3));
    }
    mesh(root, geometry, data.material).castShadow = shadows;
  }
}

function woodGrain() {
  return texture(256, 128, ctx => {
    ctx.fillStyle = '#f6dfc5';
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 310; i++) {
      const y = random(0, 128), x = random(-100, 250);
      ctx.strokeStyle = i % 3 ? 'rgba(108,47,17,.21)' : 'rgba(255,255,238,.65)';
      ctx.lineWidth = random(.3, 2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + 32, y - 4, x + 60, y + 4, x + random(75, 200), y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fff1be';
    ctx.strokeRect(1, 1, 254, 126);
  });
}

function chest(type, grain) {
  const g = new THREE.Group(), rare = type === 'rare', iron = type === 'oak';
  const wood = paint(rare ? 0x177786 : iron ? 0x9d4a25 : 0xaf301b, .65, 0, grain);
  const highlight = paint(rare ? 0x2ab6ad : iron ? 0xc87537 : 0xe45020, .65, 0, grain);
  const band = paint(iron ? 0x485060 : 0xffb72d, .35, .55);
  const gold = paint(0xffce53, .35, .55), dark = paint(0x301a1e, .65, 0, grain);
  box(g, dark, 1.49, .65, 1.04, 0, -.17, 0);
  for (let i = 0; i < 3; i++) box(g, i === 1 ? highlight : wood, 1.52, .182, 1.07, 0, -.36 + i * .196, 0);
  // A half-round lid, with raised iron or gold straps following the arch.
  function lid(x, width, r, material) {
    const geo = new THREE.CylinderGeometry(r, r, width, 10, 1, false, 0, PI);
    geo.scale(1, 1, 1.23);
    mesh(g, geo, material, x, .08, 0).rotation.z = PI / 2;
  }
  lid(0, 1.52, .426, highlight);
  for (const side of [-1, 1]) {
    const x = side * .58;
    lid(x, .145, .45, band);
    box(g, band, .145, .62, 1.12, x, -.21, 0);
    for (const y of [-.37, -.055, .2]) {
      round(g, gold, .037, .045, .04, x, y, .57, 7).rotation.x = PI / 2;
    }
    if (!iron) box(g, gold, .045, .62, 1.1, side * .74, -.2, 0);
  }
  box(g, band, 1.58, .09, 1.11, 0, -.47, 0);
  box(g, band, 1.58, .095, 1.13, 0, .082, 0);
  box(g, gold, .318, .31, .077, 0, .025, .592).rotation.z = iron ? 0 : PI / 4;
  if (iron) {
    round(g, dark, .059, .059, .02, 0, .06, .636).rotation.x = PI / 2;
    box(g, dark, .069, .123, .02, 0, -.004, .638);
  } else {
    const gem = paint(rare ? 0xff2093 : 0x00ecff, .35, .55);
    mesh(g, new THREE.OctahedronGeometry(.165), gem, 0, .026, .65);
    if (rare) for (const x of [-.33, .33]) box(g, gold, .13, .13, .04, x, -.18, .55).rotation.z = PI / 4;
  }
  bake(g);
  return g;
}

function barrel(grain) {
  const g = new THREE.Group(), iron = paint(0x333844, .37, .58);
  const staves = [0xcc5525, 0x9e341b, 0xe57531].map(c => paint(c, .65, 0, grain));
  round(g, staves[1], .505, .505, 1.23, 0, 0, 0, 16);
  for (let j = 0; j < 16; j++) {
    const a = TAU * j / 16;
    for (const side of [-1, 1]) {
      const plank = box(g, staves[j % 3], .219, .62, .084, 0, side * .304, 0);
      plank.rotation.order = 'YXZ';
      plank.rotation.set(-side * .15, a, 0);
      plank.position.x = .546 * Math.sin(a);
      plank.position.z = .546 * Math.cos(a);
    }
  }
  for (const y of [-.56, -.32, .32, .56]) {
    const r = Math.abs(y) > .4 ? .575 : .61;
    round(g, iron, r, r, .092, 0, y, 0, 16);
  }
  spar(g, iron, .043, vector(0, .6, 0), vector(.12, .78, 0));
  mesh(g, new THREE.IcosahedronGeometry(.069), paint(0xff5612), .12, .78, 0);
  bake(g);
  const label = texture(256, 128, ctx => {
    ctx.fillStyle = '#ca100c';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = ctx.fillStyle = '#ffedac';
    ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.font = '1000 106px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('TNT', 128, 101, 235);
  });
  const m = new THREE.MeshBasicMaterial({ map: label, toneMapped: false });
  mesh(g, new THREE.CylinderGeometry(.654, .654, .58, 18, 1, true, -1.11, 2.22), m).castShadow = false;
  return g;
}

function skull(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineWidth = .092;
  ctx.lineCap = 'round';
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-.48, sign * .39);
    ctx.lineTo(.48, -sign * .39);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, -.09, .34, 0, TAU);
  ctx.fill();
  for (const a of [-.16, -.05, .06]) ctx.fillRect(a, .13, .09, .22);
  ctx.fillStyle = '#211c26';
  for (const a of [-.134, .134]) {
    ctx.beginPath();
    ctx.arc(a, -.078, .087, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function ship(scene, grain) {
  const hull = group(scene), frame = group(hull), sails = [];
  const oak = paint(0x7b3920, .72, 0, grain), tar = paint(0x311c25, .72, 0, grain);
  const trim = paint(0xf3ae44, .45, .36), rope = paint(0x382226), light = paint(0xffda72);
  const sections = [[-6, .1, 1.46], [-4.4, 1.44, .86], [-2.6, 1.68, .34],
    [0, 1.75, .24], [2.9, 1.56, .34], [4.45, .94, .66], [5.95, .05, 1.28]];
  for (const side of [-1, 1]) {
    const point = (section, t) => vector(section[0] * (.84 + t * .16), -.5 + (2.28 + section[2]) * t,
      side * section[1] * (.48 + .52 * Math.sin(t * 1.77)));
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1], b = sections[i];
      for (let j = 0; j < 9; j++) {
        const geo = new THREE.PlaneGeometry(1, 1), v = geo.attributes.position;
        [point(a, (j + 1) / 9), point(b, (j + 1) / 9), point(a, j / 9), point(b, j / 9)]
          .forEach((p, k) => v.setXYZ(k, p.x, p.y, p.z));
        geo.computeVertexNormals();
        mesh(frame, geo, j % 3 === 0 ? tar : oak);
      }
      for (const t of [.46, .79, 1, 1.16]) spar(frame, t === .46 ? tar : trim, .052, point(a, t), point(b, t));
      for (let j = 0; j < 6; j++) {
        const section = a.map((n, k) => n + (b[k] - n) * j / 6);
        spar(frame, oak, .043, point(section, 1), point(section, 1.16));
      }
    }
  }
  oak.side = tar.side = THREE.DoubleSide;
  for (let j = -4; j <= 4; j++) {
    const z = 1.72 - .026 * j * j, y = 1.04 + .027 * j * j;
    box(frame, trim, .54, .52, .13, j, y, z);
    box(frame, tar, .44, .41, .15, j, y, z + .03);
    round(frame, rope, .123, .155, .48, j, y, z + .22).rotation.x = PI / 2;
  }
  box(frame, oak, 1.9, 1.08, 2.12, -4.31, 2.72, 0);
  box(frame, trim, 2.1, .13, 2.32, -4.31, 3.27, 0);
  for (let j = 0; j < 4; j++) box(frame, light, .28, .45, .08, -4.97 + j * .43, 2.87, 1.08);
  spar(frame, oak, .124, vector(4.06, 1.97, 0), vector(7.92, 3.66, 0), .45);
  const cloth = emblem => texture(256, 192, ctx => {
    ctx.fillStyle = '#ffedbf';
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#9a3a24';
    for (const y of [8, 178]) ctx.fillRect(0, y, 256, 5);
    for (let i = 0; i < 256; i += 32) {
      ctx.fillStyle = 'rgba(124,71,25,.17)';
      ctx.fillRect(i, 0, 2, 192);
    }
    for (let i = 0; i < 1500; i++) ctx.fillRect(random(0, 256), random(0, 192), 1, 2);
    if (emblem) skull(ctx, 128, 94, 149, '#30212a');
  });
  const canvas = [paint(0xffffff, .95, 0, cloth(false)), paint(0xffffff, .95, 0, cloth(true))];
  const flag = paint(0xffffff, .9, 0, texture(256, 160, ctx => {
    ctx.fillStyle = '#181421';
    ctx.fillRect(0, 0, 256, 160);
    skull(ctx, 128, 80, 146, '#fff5d6');
  }));
  function sail(x, y, width, height, mat, pennant = false) {
    const geo = new THREE.PlaneGeometry(width, height, 14, 7), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / width, v = pos.getY(i) / height;
      pos.setXYZ(i, u * width * (pennant ? 1 : .94 - v * .14),
        v * height + (pennant ? .13 * Math.sin(7 * u) : .52 * u * u + random(-.028, .028)),
        pennant ? .22 * Math.sin(u * 10) : .58 * (1 - 4 * v * v) + .04 * Math.sin(u * 32));
    }
    geo.computeVertexNormals();
    mat.side = THREE.DoubleSide;
    sails.push(mesh(hull, geo, mat, x, y, .16));
  }
  for (const [x, h, w] of [[-3.4, 8, 2.7], [-.42, 10.7, 3.9], [3, 8.55, 2.92]]) {
    spar(frame, oak, .16, vector(x, 1, 0), vector(x, h, 0), .48);
    const yard = h - 1.72;
    round(frame, tar, .48, .31, .42, x, yard + .27, 0);
    for (let i = 0; i < 2; i++) {
      const height = (yard - 2.45) * .46, y = yard - i * (height + .23), span = w * (.84 + i * .16);
      spar(frame, oak, .072, vector(x - span * .6, y, .12), vector(x + span * .6, y, .12));
      sail(x, y - height / 2, span, height, canvas[Number(x === -.42 && i === 1)]);
    }
    for (const dir of [-1, 1]) {
      spar(frame, rope, .022, vector(x, h - .25, 0), vector(x + dir * 2.69, 2.6, .9));
      for (let n = 0; n < 3; n++) spar(frame, rope, .016, vector(x, yard, 0), vector(x + dir * (n * .25 + .5), 2.1, 1.55));
    }
  }
  spar(frame, rope, .026, vector(3, 8.36, 0), vector(7.88, 3.64, 0));
  sail(-1.73, 10.22, 2.65, 1.48, flag, true);
  bake(frame, false);
  hull.rotation.y = -.27;
  const materials = new Set();
  hull.traverse(o => { if (o.isMesh) materials.add(o.material); });
  return { hull, sails, materials: [...materials] };
}

function palm(parent, x, z, height, lean) {
  const trunk = group(parent, x, -.18, z);
  const curve = t => vector(lean * t * t, height * t, Math.sin(t * PI) * .28);
  let last = vector(0, 0, 0);
  const bark = [paint(0x934728), paint(0xc27b42), paint(0x704129)];
  for (let i = 1; i <= 15; i++) {
    const t = i / 15, top = curve(t);
    spar(trunk, bark[i % 3], height * (.048 - t * .026), last, top, .89);
    last = top;
  }
  bake(trunk);
  const crown = group(trunk, last.x, last.y, last.z);
  const leaves = [0x147346, 0x38a33f, 0x89bf2b, 0x207c35, 0x58aa33].map(c => paint(c));
  for (const m of leaves) m.side = THREE.DoubleSide;
  for (let i = 0; i < 13; i++) {
    const length = height * random(.37, .56), lift = i < 7 ? .13 : .39;
    const geo = new THREE.PlaneGeometry(1, 1, 2, 30), pos = geo.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const t = .5 - pos.getY(j), side = pos.getX(j) * 2;
      const notch = j % 9 < 3 ? random(.28, .84) : 1;
      const width = Math.pow(Math.sin(t * PI), .65) * notch;
      pos.setXYZ(j, side * width * length * .151,
        length * (Math.sin(t * 3.3) * .23 + t * (lift - .43 * t) - Math.abs(side) * width * .08),
        length * t + Math.abs(side) * .09);
    }
    geo.computeVertexNormals();
    mesh(crown, geo, leaves[i % 5]).rotation.y = i * 2.4;
  }
  for (let j = 0; j < 5; j++) mesh(crown, new THREE.IcosahedronGeometry(.235, 1), bark[2],
    .24 * Math.cos(j * 1.3), -.13, .24 * Math.sin(j * 1.3));
  bake(crown);
  const materials = [], crownMaterials = [];
  trunk.traverse(o => { if (o.isMesh) materials.push(o.material); });
  crown.traverse(o => { if (o.isMesh) crownMaterials.push(o.material); });
  return { trunk, crown, curve, height, x, z, alive: true, materials, crownMaterials, burning: -1, fires: [], ember: 0 };
}

function beach(scene, grain) {
  const sand = texture(512, 512, ctx => {
    ctx.fillStyle = '#edbc7b';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 33000; i++) {
      ctx.fillStyle = i % 2 ? '#ac5c2154' : '#fffbd879';
      ctx.fillRect(random(0, 512), random(0, 512), random(1, 3), random(.6, 2));
    }
    for (let i = 0; i < 140; i++) {
      const x = random(0, 512), y = random(0, 512);
      ctx.strokeStyle = i % 2 ? '#fffed337' : '#ac5c211b';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 15, y - 5, x + random(22, 54), y);
      ctx.stroke();
    }
  });
  sand.wrapS = sand.wrapT = THREE.RepeatWrapping;
  sand.repeat.set(6, 9);
  sand.anisotropy = 4;
  const shore = new THREE.PlaneGeometry(26, 39, 100, 140).rotateX(-PI / 2).translate(0, 0, 9);
  const pos = shore.attributes.position, colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const edge = Math.max(Math.abs(x) - 7.2 + Math.sin(z * .56) * .66 + Math.sin(z * .23) * 1.1,
      -z - 4.5 + Math.sin(x * .85) * .52);
    const ripple = Math.sin(x * 1.8 + z) * Math.cos(z * 1.6) * .065 + random(-.024, .024);
    pos.setY(i, Math.min(0, -edge * .46) + ripple * THREE.MathUtils.smoothstep(edge, -2, .5));
    const l = .92 + .048 * Math.sin(x * 1.8 + z * .84) + random(-.028, .03) - .38 * THREE.MathUtils.smoothstep(edge, -.42, .66);
    colors.push(l, l, l);
  }
  shore.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shore.computeVertexNormals();
  const beachMat = paint(0xfff4de, 1, 0, sand);
  beachMat.vertexColors = true;
  mesh(scene, shore, beachMat).castShadow = false;

  const water = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      varying vec3 p;
      void main() {
        p = (modelMatrix * vec4(position,1.)).xyz;
        p.y += .052*sin(p.x*1.7+p.z*2.4+time*2.) + .04*sin(p.z*3.-time*1.8);
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 p;
      uniform float time;
      void main(){
        float t=time, x=p.x, z=p.z;
        float d=max(abs(x)-7.2+sin(z*.56)*.66+sin(z*.23)*1.1,-z-4.5+sin(x*.85)*.52);
        float wave=sin(z*13.+sin(x*3.+t)*1.6+t*2.)+sin(z*27.-x*1.7-t*2.5);
        float rim=d + .12*wave + .18*sin(t*1.7+z);
        vec3 sea=mix(vec3(.23,.92,.82),vec3(.01,.64,.76),smoothstep(.5,7.,d));
        sea=mix(sea,vec3(.035,.38,.67),smoothstep(5.,38.,d));
        sea=mix(sea,vec3(.58,.87,.96),smoothstep(38.,98.,d));
        float foam=1.-smoothstep(.45,.88,rim);
        foam+=.52*(1.-smoothstep(.03,.13,abs(rim-1.6)));
        sea+=vec3(.64,.77,.72)*(smoothstep(1.72,2.,wave)*.62+foam)+wave*.028;
        gl_FragColor=vec4(sea,mix(.73,.99,smoothstep(.25,1.4,d)));
      }`
  });
  const ocean = mesh(scene, new THREE.PlaneGeometry(260, 180, 88, 80).rotateX(-PI / 2), water, 0, -.17, -60);
  ocean.castShadow = ocean.receiveShadow = false;
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;
      void main(){
        vec3 v=normalize(ray);
        vec3 col=mix(vec3(.96,.98,.85),vec3(.23,.79,1.),smoothstep(-.045,.16,v.y));
        col=mix(col,vec3(.035,.36,.86),smoothstep(.08,.6,v.y));
        float s=distance(v,normalize(vec3(.117,.122,-1.)));
        col+=vec3(1.,.8,.33)*(.43*exp(-8.*s)+1.-smoothstep(.028,.033,s));
        gl_FragColor=vec4(col,1.);
      }`
  });
  const dome = mesh(scene, new THREE.SphereGeometry(155, 36, 24), sky, 0, 4, 24);
  dome.castShadow = dome.receiveShadow = false;
  const clouds = [];
  for (let i = 0; i < 3; i++) {
    const cloud = texture(512, 192, ctx => {
      for (let j = 0; j < 68; j++) {
        const x = random(55, 457), y = 125 - Math.sin((x - 55) * PI / 402) * random(0, 60);
        const r = random(18, 54), gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
        gradient.addColorStop(0, '#fffdf8');
        gradient.addColorStop(.68, '#fffdf8df');
        gradient.addColorStop(1, '#ffffff00');
        ctx.fillStyle = gradient;
        ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    });
    const mat = new THREE.SpriteMaterial({ map: cloud, transparent: true, opacity: .86, depthWrite: false, toneMapped: false });
    for (let j = 0; j < 3; j++) {
      const o = new THREE.Sprite(mat);
      o.position.set((i * 3 + j - 4) * 22, random(8, 19), -79);
      o.scale.set(random(23, 41), random(7, 15), 1);
      scene.add(o);
      clouds.push(o);
    }
  }
  const decor = group(scene);
  const rocks = [0x685966, 0x88706b, 0x725e56, 0x574b53].map(c => paint(c));
  const greens = [0x226445, 0x519e36, 0x94c83b, 0x148461].map(c => paint(c));
  const stone = (x, y, z, size, mat) => {
    const o = mesh(decor, new THREE.DodecahedronGeometry(1), mat, x, y, z);
    o.scale.set(size, size * random(.54, 1.28), size * .86);
    o.rotation.set(random(0, .55), random(0, PI), random(-.33, .33));
    return o;
  };
  for (const [x, z, h] of [[-39,-46,5], [-8,-63,2.6], [17,-52,4.4], [39,-39,6.5], [53,-24,3]]) {
    for (let i = -5; i <= 5; i++) {
      const r = h * random(.74, 1.22) * (1 - Math.abs(i) / 7);
      stone(x + i * h * .62, -.44, z, r, rocks[i & 3]);
      stone(x + i * h * .62, r * .48, z, r * .8, greens[(i + 1) & 3]);
    }
  }
  const petals = [paint(0xff592b), paint(0xffb90f)], pearl = paint(0xffefd4);
  for (const dir of [-1, 1]) {
    for (const z of (dir < 0 ? [-2, 3.2, 12.6, 16.5] : [-1, 2.6, 8.7, 14.2])) {
      const base = dir * (z > 8 ? 5.1 : 7.1);
      for (let k = 0; k < 9; k++) {
        const x = base + random(-.88, .88), depth = z + random(-1.6, 1.6);
        stone(x, -.11, depth, random(.34, 1.08), rocks[k % 4]);
        const bush = group(decor, x - dir * .52, .1, depth + .21);
        for (let j = 0; j < 9; j++) {
          const leaf = mesh(bush, new THREE.OctahedronGeometry(1), greens[j % 4]);
          leaf.scale.set(.155, random(.48, 1.05), .086);
          leaf.rotation.set(random(.22, 1.33), j * 2.39, 0, 'YXZ');
          leaf.translateY(leaf.scale.y * .75);
        }
        if (k % 2) for (let j = 0; j < 5; j++) {
          const a = j * TAU / 5;
          mesh(bush, new THREE.IcosahedronGeometry(.105), petals[k % 3 ? 0 : 1], Math.sin(a) * .13, .56 + Math.cos(a) * .11, .45);
        }
      }
    }
  }
  for (let i = 0; i < 270; i++) {
    const x = random(-5.7, 5.7), z = random(2, 17);
    stone(x, 0, z, random(.016, .068), i % 3 ? pearl : rocks[1]).scale.y *= .44;
  }
  for (const [x,z] of [[-2.34,14.4],[3.4,12],[-4.1,7],[1.88,15.82],[-1.76,13.65]]) {
    for (let j = 0; j < 5; j++) {
      spar(decor, petals[0], .083, vector(x, .055, z), vector(x + .29 * Math.cos(j * TAU / 5), .018, z + .29 * Math.sin(j * TAU / 5)), .16);
    }
  }
  bake(decor);
  const palms = [[7.2,-1,7.7,-1.45], [6.9,1.6,5.32,1.2], [-6.15,14,6,-.42],
    [-5.7,15,4.7,-.3], [6,9.2,6.2,-.26]].map(args => palm(scene, ...args));
  const vessel = ship(scene, grain), { hull, sails } = vessel;
  // Level drives depth/pitch/roll when the ship sinks; update() layers them on the idle bobbing.
  Object.assign(vessel, { depth: 0, pitch: 0, roll: 0 });
  const beam = [[-6.3,.2], [-4.4,1.5], [-2.6,1.75], [0,1.82], [2.9,1.62], [4.45,1], [6.15,.15]];
  // Coarse hull-space volume: hull, stern castle and the mast/sail rig.
  vessel.contains = (p, margin) => {
    if (p.y > -.75 - margin && p.y < 2.4 + margin && p.x > -6.3 - margin && p.x < 6.15 + margin) {
      let width = beam[0][1];
      for (let i = 1; i < beam.length; i++) {
        const [x0, w0] = beam[i - 1], [x1, w1] = beam[i];
        width = w0 + (w1 - w0) * THREE.MathUtils.clamp((p.x - x0) / (x1 - x0), 0, 1);
        if (p.x <= x1) break;
      }
      if (Math.abs(p.z) < width + margin) return true;
    }
    if (p.x > -5.3 - margin && p.x < -3.3 + margin && p.y > 2 && p.y < 3.35 + margin &&
        Math.abs(p.z) < 1.2 + margin) return true;
    return p.x > -5 - margin && p.x < 4.75 + margin && p.y > 2.3 && p.y < 10.4 + margin &&
      p.z > -.7 - margin && p.z < 1 + margin;
  };
  const motes = new THREE.BufferGeometry(), points = [];
  for (let i = 0; i < 72; i++) points.push(random(-8,8), random(.3,4.6), random(1,17));
  motes.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const dust = new THREE.Points(motes, new THREE.PointsMaterial({ size: .028, color: 0xfff9bf, transparent: true, opacity: .68 }));
  scene.add(dust);
  return {
    palms,
    ship: vessel,
    // Same shoreline function as the sand mesh and the water shader.
    isSea(x, z) {
      return Math.max(Math.abs(x) - 7.2 + Math.sin(z * .56) * .66 + Math.sin(z * .23) * 1.1,
        -z - 4.5 + Math.sin(x * .85) * .52) > .35;
    },
    resize(aspect) {
      const u = THREE.MathUtils.smoothstep(aspect, .68, 1.55);
      hull.position.set(-7.3 - 6.4 * u, -.14, -22 + 10 * u);
      hull.scale.setScalar(.97 - .1 * u);
    },
    update(t) {
      water.uniforms.time.value = t;
      hull.rotation.z = Math.sin(t * .82) * .014 + vessel.pitch;
      hull.rotation.x = vessel.roll;
      hull.position.y = -.13 + Math.sin(t * 1.12) * .094 - vessel.depth;
      sails.forEach((s, i) => { s.rotation.y = .09 * Math.sin(t * 1.63 + i); });
      // Sea breeze blowing toward +X: a steady lean plus slow gusts, with the crowns lagging behind the trunks.
      palms.forEach(({ trunk, crown, alive }, i) => {
        if (!alive) return;
        const gust = .5 + .32 * Math.sin(t * .63 + i * 1.7) + .18 * Math.sin(t * 1.9 + i);
        trunk.rotation.z = -.035 * gust;
        trunk.rotation.x = .008 * Math.sin(t * 1.1 + i);
        crown.rotation.z = -.07 * gust + .03 * Math.sin(t * 2.4 + i);
      });
      clouds.forEach((c, i) => { c.position.x = (i - 4) * 22 + Math.sin(t * .018 + i) * 7; });
      dust.position.set(Math.sin(t * .3), Math.sin(t * .8) * .25, 0);
    }
  };
}

class Effects {
  constructor(scene, physics, grain) {
    this.scene = scene;
    this.physics = physics;
    this.shake = 0;
    this.light = new THREE.PointLight(0xff8b27, 0, 8);
    scene.add(this.light);
    this.rings = Array.from({ length: 4 }, () => {
      const ring = mesh(scene, new THREE.RingGeometry(.92, 1, 48),
        new THREE.MeshBasicMaterial({ color: 0xffe095, transparent: true, depthWrite: false,
          blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      ring.rotation.x = -PI / 2;
      ring.visible = ring.castShadow = false;
      return ring;
    });
    const lid = new THREE.CylinderGeometry(.44, .44, .44, 7, 1, false, .46, PI - .92);
    lid.rotateZ(PI / 2).center();
    this.pieces = [
      [vector(.73,.14,.35), paint(0xa84219, .68, 0, grain)],
      [vector(.21,.12,.79), paint(0xef9443, .68, 0, grain)],
      [vector(.12,.49,.09), paint(0x736454, .3, .58)],
      [vector(.44,.42,.79), paint(0x813a1a, .68, 0, grain), lid]
    ].map(([size, material, geo]) => ({
      size, model: new THREE.Mesh(geo || new THREE.BoxGeometry(size.x, size.y, size.z), material)
    }));
    this.treasure = [];
    for (const [geo, color] of [[new THREE.CylinderGeometry(.146,.146,.045,12), 0xffbc0e],
      [new THREE.OctahedronGeometry(.193), 0x00faff]]) {
      const material = paint(color, .21, .55);
      material.emissive.set(color).multiplyScalar(.52);
      const pool = new THREE.InstancedMesh(geo, material, 56);
      pool.frustumCulled = false;
      pool.count = 0;
      scene.add(pool);
      this.treasure.push({ pool, drops: [] });
    }
    this.transform = new THREE.Object3D();
    this.particles = Array.from({ length: 720 }, () => ({ p: vector(), v: vector(), time: 0, alpha: 1 }));
    this.cursor = 0;
    this.smokers = [];
    // Shared palm debris: fragments clone these meshes, so nothing is allocated per break.
    const leaf = paint(0x2f9a3c, .8);
    leaf.side = THREE.DoubleSide;
    const frond = new THREE.PlaneGeometry(1.15, .34, 4, 1).rotateX(-PI / 2);
    const fp = frond.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i);
      fp.setXYZ(i, x, -.25 * x * x, fp.getZ(i) * (1 - Math.abs(x) * 1.2));
    }
    frond.computeVertexNormals();
    this.palmParts = {
      log: { size: vector(.38, .84, .38),
        model: new THREE.Mesh(new THREE.CylinderGeometry(.165, .2, .84, 7), paint(0x9a5431, .9, 0, grain)) },
      frond: { size: vector(1.1, .06, .32), model: new THREE.Mesh(frond, leaf) },
      nut: { size: vector(.3, .3, .3), model: new THREE.Mesh(new THREE.IcosahedronGeometry(.17, 1), paint(0x5a361b, .6)) }
    };
    for (const { model } of Object.values(this.palmParts)) model.castShadow = true;
    // Charred variants for palms that burn down: same geometry, darker materials.
    const ash = paint(0x2d2118, .95);
    ash.side = THREE.DoubleSide;
    this.burntParts = {
      log: { size: this.palmParts.log.size, model: new THREE.Mesh(this.palmParts.log.model.geometry, paint(0x2a1b13, .95, 0, grain)) },
      frond: { size: this.palmParts.frond.size, model: new THREE.Mesh(frond, ash) },
      nut: { size: this.palmParts.nut.size, model: new THREE.Mesh(this.palmParts.nut.model.geometry, paint(0x1c120c, .9)) }
    };
    for (const { model } of Object.values(this.burntParts)) model.castShadow = true;
    this.fireLight = new THREE.PointLight(0xff7a1c, 0, 16, 1.4);
    scene.add(this.fireLight);
    const geo = new THREE.BufferGeometry();
    for (const [name, n] of [['position',3], ['tint',3], ['size',1], ['alpha',1]]) {
      geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(this.particles.length * n), n));
    }
    this.attributes = geo.attributes;
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { focal: { value: 600 } },
      vertexShader: `attribute float size,alpha; attribute vec3 tint; uniform float focal; varying vec4 col;
        void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(focal*size/-p.z,1.,180.);col=vec4(tint,alpha);}`,
      fragmentShader: `varying vec4 col;
        void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(col.rgb,col.a*(1.-smoothstep(.06,.5,d)));}`
    });
    const cloud = new THREE.Points(geo, material);
    cloud.frustumCulled = false;
    cloud.renderOrder = 3;
    scene.add(cloud);
    this.focal = material.uniforms.focal;
  }

  reset() {
    this.shake = this.light.intensity = this.fireLight.intensity = 0;
    this.smokers.length = 0;
    for (const ring of this.rings) ring.visible = false;
    for (const p of this.particles) p.time = 0;
    for (const t of this.treasure) t.pool.count = t.drops.length = 0;
  }

  // `dir` (optional) adds a directed velocity on top of the random spread.
  burst(origin, count, color, width, speed, life, gravity, dir = null, alpha = 1) {
    for (let i = 0; i < count; i++) {
      const j = this.cursor++ % this.particles.length, p = this.particles[j];
      p.p.copy(origin);
      p.v.set(random(-1,1), random(.1,1.4), random(-1,1)).multiplyScalar(speed);
      if (dir) p.v.addScaledVector(dir, random(.55, 1.1));
      p.width = width * random(.65, 1.28);
      p.gravity = gravity;
      p.alpha = alpha;
      p.time = p.life = life * random(.62, 1.23);
      this.attributes.tint.setXYZ(j, ...color);
    }
  }

  // Cannon blast: flash, a forward-rolling smoke plume and wisps still leaking from the bore.
  muzzle(position, direction) {
    this.flash(position, false);
    const ahead = position.clone().addScaledVector(direction, .35);
    this.burst(ahead, 20, [.93,.9,.84], 1.6, .55, 1.9, -.35, direction.clone().multiplyScalar(5.5), .88);
    this.burst(ahead, 12, [.72,.7,.68], 2.2, .4, 2.6, -.22, direction.clone().multiplyScalar(2.2), .7);
    this.burst(position, 6, [1,.62,.16], .7, .6, .16, 0, direction.clone().multiplyScalar(7));
    this.smokers.push({ p: position.clone(), d: direction.clone(), time: 1.5, next: 0 });
  }

  splash(position) {
    const p = vector(position.x, -.05, position.z);
    this.burst(p, 26, [.86,.97,1], .34, 1.4, .9, 9, vector(0, 6.5, 0));
    this.burst(p, 10, [.62,.88,.93], 1.1, 1.2, .8, .4, null, .55);
  }

  // Continuous ship fire at a world position; `strength` grows with each hit on the same spot.
  burn(position, dt, strength, seed) {
    seed.flame = (seed.flame || 0) + dt * 34 * strength;
    seed.smoke = (seed.smoke || 0) + dt * 10 * strength;
    for (; seed.flame >= 1; seed.flame--) {
      this.burst(position, 1, Math.random() < .5 ? [1,.45,.05] : [1,.78,.22], .9 * strength, .42, .6, -2.8);
    }
    for (; seed.smoke >= 1; seed.smoke--) {
      this.burst(vector(position.x, position.y + .8, position.z), 1, [.27,.25,.24], 1.5 * strength, .3, 2.6, -.9, vector(.6, 0, 0), .5);
    }
  }

  flash(position, tnt) {
    const k = tnt ? 2.35 : 1;
    this.shake = tnt ? .155 : .072;
    this.light.position.copy(position);
    this.light.intensity = k * 16;
    this.burst(position, 13, [1,.4,.03], 1.4*k, 2*k, .24, .6);
    this.burst(position, 9, [1,.95,.48], .97*k, 2.6*k, .145, .1);
    this.burst(position, 28, [1,.74,.12], .103*k, 5*k, .64, 9);
    this.burst(position, 12, tnt ? [.32,.27,.28] : [.92,.87,.8], 1.3*k, 1.1*k, 1.24, -.52);
    if (tnt) {
      const ring = this.rings.find(o => !o.visible) || this.rings[0];
      ring.position.copy(position);
      ring.scale.setScalar(.18);
      ring.visible = true;
    }
  }

  shatter(item, point) {
    const { position, velocity } = item.body;
    const tnt = item.type === 'tnt';
    for (let i = 0; i < (tnt ? 8 : 4); i++) {
      const { size, model } = this.pieces[i % 4], part = model.clone();
      part.position.copy(position).add(vector(random(-.47,.47), random(-.3,.37), random(-.32,.32)));
      part.position.y = Math.max(.34, part.position.y);
      part.quaternion.copy(item.body.quaternion);
      const v = part.position.clone().sub(point).normalize().multiplyScalar(random(2, 5));
      v.addScaledVector(velocity, .28);
      v.y = Math.abs(v.y) + random(2, 5);
      this.physics.addFragment(part, size, v);
    }
    this.burst(position, 9, [.99,.8,.56], 1.27, 1.58, .69, .6);
    this.burst(position, 13, [.68,.3,.08], .13, 4.5, .63, 9);
    if (tnt) return;
    this.burst(position, 9, [1,.99,.52], .21, 2.76, .96, 2);
    for (let i = 0; i < (item.type === 'oak' ? 4 : 7); i++) {
      const drops = this.treasure[Number(i > 4)].drops;
      if (drops.length === 56) drops.shift();
      drops.push({ start: vector().copy(position), v: vector(random(-2,2), random(3,6), random(.7,3)), age: 0 });
    }
  }

  update(dt, collect) {
    this.shake *= Math.exp(-10 * dt);
    this.light.intensity *= Math.exp(-14 * dt);
    for (const ring of this.rings) {
      if (!ring.visible) continue;
      ring.scale.setScalar(ring.scale.x + dt * 12);
      ring.material.opacity = Math.max(0, 1 - ring.scale.x / 5);
      ring.visible = ring.scale.x < 5;
    }
    for (const shot of this.physics.projectiles) {
      if (shot.body.velocity.lengthSquared() > 64) this.burst(shot.body.position, 2, [1,.75,.37], .43, .28, .22, 0);
    }
    for (let i = this.smokers.length - 1; i >= 0; i--) {
      const s = this.smokers[i];
      s.time -= dt;
      if ((s.next -= dt) <= 0) {
        s.next = .05;
        const k = Math.max(0, s.time / 1.5);
        this.burst(s.p, 1, [.9,.88,.84], .55 + .5 * k, .12, 1.5, -.6, s.d.clone().multiplyScalar(.5 + 1.6 * k), .5 * k + .12);
      }
      if (s.time <= 0) this.smokers.splice(i, 1);
    }
    const a = this.attributes;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.time <= 0) { a.alpha.setX(i, 0); continue; }
      p.time -= dt;
      p.p.addScaledVector(p.v, dt);
      p.v.y -= p.gravity * dt;
      const fade = Math.max(0, p.time / p.life);
      a.position.setXYZ(i, p.p.x, p.p.y, p.p.z);
      a.size.setX(i, p.width * (1.6 - fade));
      a.alpha.setX(i, fade * p.alpha);
    }
    for (const attr of Object.values(a)) attr.needsUpdate = true;
    for (const { pool, drops } of this.treasure) {
      const o = this.transform;
      pool.count = 0;
      for (let j = drops.length - 1; j >= 0; j--) {
        const d = drops[j], t = d.age += dt;
        if (t >= 1.28) { drops.splice(j, 1); continue; }
        const u = THREE.MathUtils.smoothstep(t, .57, 1.28);
        o.position.copy(d.start).addScaledVector(d.v, t);
        o.position.y = Math.max(.22, o.position.y - 4.91 * t * t);
        o.position.lerp(collect, u);
        o.rotation.set(t * 8, j + t * 6, t * 4);
        o.scale.setScalar(1 - u * .78);
        o.updateMatrix();
        pool.setMatrixAt(pool.count++, o.matrix);
      }
      pool.instanceMatrix.needsUpdate = true;
    }
  }
}

// Each string describes a stack from sand to summit, back row first.
const layouts = [
  [['og','oogt','ogoor','oog','oogor','ogot','og'], ['ot','ogo','t','ogr','t','ogo','ot']],
  [['oor','ogogt','og','ogoogr','og','ogot','oor'], ['og','ot','ogo','t','ogo','ot','og']],
  [['ogot','oog','ogoor','og','ogoor','oog','ogot'], ['og','t','ogr','ogt','og','t','og']]
];
const SHIP_HITS = 5;
// After this many hits the ship returns fire: scripted arcs (not Cannon bodies) so chests are never hit.
const SHIP_RETURN_FIRE = 2, SHIP_RELOAD = [2.6, 4.2];
// A palm hit by a cannonball either shatters or catches fire, then burns down after PALM_BURN seconds.
const PALM_FIRE_CHANCE = .5, PALM_BURN = 7;

function seeded(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Difficulty curve: one TNT barrel fewer every level (7 on level 1, none from level 8 on).
// Barrels become chests (or chests become barrels) at seeded spots, keeping 40 targets.
function plan(number) {
  const rows = layouts[(number - 1) % layouts.length].map(row => row.map(stack => stack.split('')));
  const cells = [];
  for (const row of rows) for (const stack of row) stack.forEach((code, k) => cells.push({ stack, k }));
  const rng = seeded(number * 7919 + 13), pick = list => list.splice(Math.floor(rng() * list.length), 1)[0];
  const barrels = cells.filter(c => c.stack[c.k] === 't'), oak = cells.filter(c => c.stack[c.k] === 'o');
  const want = Math.max(0, 8 - number);
  while (barrels.length > want) {
    const c = pick(barrels);
    c.stack[c.k] = rng() < .72 ? 'o' : 'g';
  }
  while (barrels.length < want && oak.length) {
    const c = pick(oak);
    c.stack[c.k] = 't';
    barrels.push(c);
  }
  return rows;
}

class Level {
  constructor(scene, physics, sound) {
    this.physics = physics;
    this.sound = sound;
    const grain = woodGrain();
    this.beach = beach(scene, grain);
    this.ship = this.beach.ship;
    Object.assign(this.ship, { hits: 0, sinking: -1, fires: [], foam: 0, reload: 0 });
    this.palms = this.beach.palms;
    this.scene = scene;
    this.enemyBall = new THREE.Mesh(new THREE.SphereGeometry(.19, 16, 12), paint(0x1d1f22, .45, .6));
    this.enemyBall.castShadow = true;
    this.enemyShots = [];
    this.effects = new Effects(scene, physics, grain);
    this.models = { oak: chest('oak', grain), gold: chest('gold', grain), rare: chest('rare', grain), tnt: barrel(grain) };
    this.items = physics.items;
    this.local = vector();
    this.glow = vector();
    this.segment = new THREE.Line3();
    this.closest = vector();
    this.palmGlow = vector();
    this.crackle = 0;
    this.changed = false;
    const shade = texture(64, 64, ctx => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, '#38180ec9');
      g.addColorStop(.58, '#4c1f1280');
      g.addColorStop(1, '#46211800');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    const material = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false });
    this.shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), material, 41);
    this.shadows.frustumCulled = false;
    this.shadowMatrix = new THREE.Matrix4();
    this.shadows.setMatrixAt(0, this.shadowMatrix.makeScale(3.8, 1, 3.6).setPosition(1.05, .012, 16.9));
    scene.add(this.shadows);
  }

  reset(number) {
    this.physics.reset();
    this.effects.reset();
    this.treasure = this.barrels = this.chests = this.palmsDown = 0;
    this.shipSunk = false;
    const s = this.ship;
    Object.assign(s, { hits: 0, sinking: -1, depth: 0, pitch: 0, roll: 0, fires: [], foam: 0, reload: 0 });
    for (const shot of this.enemyShots) this.scene.remove(shot.mesh);
    this.enemyShots.length = 0;
    s.hull.visible = true;
    for (const m of s.materials) m.color.setScalar(1);
    for (const p of this.palms) {
      p.alive = p.trunk.visible = true;
      p.byShip = false;
      p.burning = -1;
      p.fires.length = 0;
      p.crown.scale.set(1, 1, 1);
      for (const m of p.materials) m.color.setScalar(1);
      for (const m of p.crownMaterials) m.emissive.setScalar(0);
    }
    this.crackle = 0;
    const types = { o: 'oak', g: 'gold', r: 'rare', t: 'tnt' };
    plan(number).forEach((stacks, row) => stacks.forEach((stack, column) => {
      let y = .004;
      for (const code of stack) {
        const type = types[code], h = type === 'tnt' ? 1.24 : 1.04;
        const o = this.models[type].clone();
        o.position.set((column - 3) * 1.72, y + h / 2, row ? 1.22 + Math.abs(column - 3) * .23 : -1.06);
        this.physics.addTarget(o, type);
        y += h + .004;
      }
    }));
    this.total = this.items.length;
    this.tnt = this.items.filter(item => item.type === 'tnt').length;
  }

  // Ship, palms and sea are not Cannon bodies: shots are tested against their volumes each substep.
  strike(shot) {
    const b = shot.body, p = b.position;
    if (b.velocity.lengthSquared() > 25) {
      const s = this.ship, local = this.local.set(p.x, p.y, p.z);
      if (s.sinking < 0 && s.contains(s.hull.worldToLocal(local), .3)) {
        shot.spent = true;
        this.hitShip(vector(p.x, p.y, p.z), local.clone());
        return;
      }
      for (const palm of this.palms) {
        if (!palm.alive || shot.palm === palm || Math.abs(p.x - palm.x) > 4 || Math.abs(p.z - palm.z) > 4 || !this.touchesPalm(palm, p)) continue;
        const point = vector(p.x, p.y, p.z);
        palm.byShip = false;
        if (palm.burning < 0 && Math.random() < PALM_FIRE_CHANCE) {
          // The ball glances off the trunk: it keeps flying but cannot hit this palm again.
          shot.palm = palm;
          b.velocity.scale(.45, b.velocity);
          this.ignitePalm(palm, point);
          return;
        }
        const push = vector(b.velocity.x, b.velocity.y, b.velocity.z);
        b.velocity.scale(.6, b.velocity);
        this.breakPalm(palm, point, push, palm.burning > PALM_BURN * .3);
        return;
      }
    }
    if (p.y < .45 && this.beach.isSea(p.x, p.z)) {
      shot.spent = true;
      this.effects.splash(p);
      this.sound('splash');
    }
  }

  touchesPalm(palm, p) {
    const local = palm.trunk.worldToLocal(this.local.set(p.x, p.y, p.z));
    if (local.y < -.5 || local.y > palm.height + 1.8) return false;
    for (let i = 0, n = 8; i < n; i++) {
      const r = palm.height * (.048 - (i + .5) / n * .026) + .3;
      this.segment.set(palm.curve(i / n), palm.curve((i + 1) / n)).closestPointToPoint(local, true, this.closest);
      if (this.closest.distanceToSquared(local) < r * r) return true;
    }
    return local.distanceToSquared(palm.curve(1)) < 1.7 * 1.7;
  }

  breakPalm(palm, point, push, charred = false) {
    palm.alive = palm.trunk.visible = false;
    palm.burning = -1;
    palm.fires.length = 0;
    // Palms felled by the ship's guns earn the player nothing.
    if (!palm.byShip) this.palmsDown++;
    this.changed = true;
    const fx = this.effects, { log, frond, nut } = charred ? fx.burntParts : fx.palmParts, m = palm.trunk.matrixWorld;
    const up = vector(0, 1, 0), count = Math.max(4, Math.round(palm.height / .88));
    for (let i = 0; i < count; i++) {
      const a = palm.curve(i / count).applyMatrix4(m), b = palm.curve((i + 1) / count).applyMatrix4(m);
      const part = log.model.clone();
      part.position.copy(a).lerp(b, .5);
      part.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
      const near = Math.exp(-part.position.distanceTo(point) / 2.2);
      const v = part.position.clone().sub(point).setY(0).normalize().multiplyScalar(random(1.2, 3.2) * (.45 + near));
      v.addScaledVector(push, .1 * near);
      v.y = random(.4, 2.6) + 3 * near;
      this.physics.addFragment(part, log.size, v, .9, 3.6);
    }
    const top = palm.curve(1).applyMatrix4(m);
    for (let i = 0; i < 9; i++) {
      const [{ model, size }, mass] = i < 6 ? [frond, .12] : [nut, .5];
      const part = model.clone();
      part.position.copy(top).add(vector(random(-.6, .6), random(-.3, .4), random(-.6, .6)));
      part.rotation.set(random(-.5, .5), random(0, TAU), random(-.5, .5));
      const v = vector(random(-3, 3), random(1, 4.5), random(-3, 3)).addScaledVector(push, .05);
      this.physics.addFragment(part, size, v, mass, 3.6);
    }
    if (charred) {
      fx.burst(top, 44, [.24,.22,.21], .22, 3.2, 1.9, 1.6, null, .8);
      fx.burst(top, 30, [1,.55,.1], .09, 4.2, 1.3, 3.2);
      fx.burst(vector(palm.x, .4, palm.z), 18, [.3,.27,.25], 1.4, 1.1, 2.2, -.5, null, .55);
    } else {
      fx.burst(top, 46, [.18,.52,.16], .17, 4.4, 1.7, 4.5);
      fx.burst(top, 24, [.52,.76,.2], .12, 3.2, 1.5, 3.5);
    }
    fx.burst(point, 30, charred ? [.2,.13,.09] : [.6,.34,.15], .13, 5.5, .9, 9);
    fx.burst(vector(palm.x, .3, palm.z), 12, [.95,.86,.68], 1.5, 1.2, 1.2, .4, null, .6);
    fx.shake = Math.max(fx.shake, .05);
    this.sound('palm');
  }

  ignitePalm(palm, point) {
    const fx = this.effects, local = palm.trunk.worldToLocal(point.clone());
    const t = THREE.MathUtils.clamp(local.y / palm.height, .08, .9);
    palm.burning = 0;
    palm.ember = 0;
    // Flames climb from the impact point up the trunk and then engulf the crown.
    palm.fires = [0, .4, .75].map((k, i) => ({
      local: palm.curve(t + (1 - t) * k), at: vector(), strength: 0, max: 1.2 - i * .1, delay: i * .5, seed: {}
    }));
    palm.fires.push({ local: palm.curve(1), at: vector(), strength: 0, max: 1.9, delay: 1.2, seed: {}, crown: true });
    fx.burst(point, 30, [.6,.34,.15], .13, 5.5, .9, 9);
    fx.burst(point, 26, [1,.62,.12], .11, 4.2, .55, 4);
    fx.burst(point, 14, [1,.48,.06], .75, 1.5, .45, -1.5);
    fx.burst(point, 8, [.3,.26,.25], 1.6, .9, 1.8, -.6, null, .6);
    fx.shake = Math.max(fx.shake, .04);
    this.sound('ignite', THREE.MathUtils.clamp(palm.x / 30, -.5, .5));
  }

  // Burning palms: the fire climbs into the crown, the palm chars and glows, then crumbles.
  updatePalms(dt, time) {
    const fx = this.effects, smooth = THREE.MathUtils.smoothstep;
    for (const palm of this.palms) {
      if (!palm.alive || palm.burning < 0) continue;
      const t = palm.burning += dt, u = Math.min(1, t / PALM_BURN), fade = 1 - .45 * smooth(u, .8, 1);
      const crownFire = palm.fires[palm.fires.length - 1], spread = palm.height * .15;
      for (const f of palm.fires) {
        f.strength = f.max * smooth(t, f.delay - .3, f.delay + .7) * fade;
        if (f.strength < .05) continue;
        const p = palm.trunk.localToWorld(f.at.copy(f.local));
        this.palmGlow.add(p);
        this.palmFlames++;
        if (f.crown) p.add(this.local.set(random(-1, 1), random(-.35, .45), random(-1, 1)).multiplyScalar(spread));
        fx.burn(p, dt, f.strength, f.seed);
      }
      for (palm.ember += dt * 7 * smooth(t, .8, 2.5); palm.ember >= 1; palm.ember--) {
        const p = palm.trunk.localToWorld(this.local.copy(crownFire.local));
        fx.burst(p.add(vector(random(-1, 1), 0, random(-1, 1)).multiplyScalar(spread)), 1, [1,.55,.1], .09, 1.2, 1.5, 2.4);
      }
      const k = 1 - .8 * smooth(u, 0, .85);
      for (const m of palm.materials) m.color.setRGB(k, k * (.78 + .22 * k), k * (.6 + .4 * k));
      const glow = smooth(t, .5, 2.5) * (1 - .7 * smooth(u, .8, 1)) * (.75 + .25 * Math.sin(time * 19 + palm.x * 3));
      for (const m of palm.crownMaterials) m.emissive.setRGB(.45 * glow, .11 * glow, 0);
      const shrink = 1 - .3 * smooth(u, .15, 1);
      palm.crown.scale.set(shrink, shrink * (1 - .3 * smooth(u, .2, 1)), shrink);
      if (t >= PALM_BURN) {
        this.breakPalm(palm, vector(palm.x, .3, palm.z), vector(random(-1, 1), 0, random(-1, 1)), true);
      }
    }
  }

  hitShip(point, local) {
    const s = this.ship, fx = this.effects;
    s.hits++;
    this.changed = true;
    fx.flash(point, false);
    fx.shake = .03;
    fx.burst(point, 34, [.55,.3,.14], .17, 6, 1.1, 9);
    fx.burst(point, 10, [.3,.26,.25], 2.2, 1, 2.2, -.45, null, .7);
    const near = s.fires.find(f => f.local.distanceTo(local) < 1.7);
    if (near) near.strength = Math.min(2.1, near.strength + .45);
    else if (s.fires.length < 7) s.fires.push({ local, at: vector(), strength: 1, seed: {} });
    for (const m of s.materials) m.color.setScalar(Math.max(.36, 1 - .12 * s.hits));
    this.sound('shipHit');
    // First return volley comes quickly once the crew is provoked.
    if (s.hits === SHIP_RETURN_FIRE) s.reload = 1.2;
    if (s.hits < SHIP_HITS) return;
    s.sinking = 0;
    this.shipSunk = true;
    fx.flash(point, true);
    this.sound('boom');
    this.sound('sink');
  }

  updateShip(dt, time) {
    const s = this.ship, fx = this.effects, smooth = THREE.MathUtils.smoothstep;
    if (s.sinking >= 0 && s.hull.visible) {
      const t = s.sinking += dt;
      s.depth = 12.5 * smooth(t, .6, 10.5);
      s.pitch = -.3 * smooth(t, 0, 5);
      s.roll = .2 * smooth(t, 0, 3.4);
      for (s.foam += dt * 26; s.foam >= 1; s.foam--) {
        const p = s.hull.localToWorld(vector(random(-6, 6), 0, random(-1.8, 1.8)));
        p.y = -.05;
        fx.burst(p, 1, [.9,.97,1], .7, .9, 1.1, 1.2, vector(0, 1.4, 0), .8);
      }
      if (t > 10.8) {
        s.hull.visible = false;
        s.fires.length = 0;
      }
    }
    const glow = this.glow;
    for (let i = s.fires.length - 1; i >= 0; i--) {
      const f = s.fires[i], p = s.hull.localToWorld(f.at.copy(f.local));
      if (p.y < -.12) {
        fx.burst(p.setY(0), 14, [.92,.94,.96], 1.3, 1.1, 1.6, -.8, null, .65);
        s.fires.splice(i, 1);
        continue;
      }
      fx.burn(p, dt, f.strength, f.seed);
      glow.add(p);
      this.shipFlames++;
    }
    if (s.sinking < 0 && s.hull.visible && s.hits >= SHIP_RETURN_FIRE && (s.reload -= dt) <= 0) {
      s.reload = random(...SHIP_RELOAD);
      this.shipFire();
    }
    this.updateEnemyShots(dt);
  }

  // Broadside shot from a gun port toward a palm or the sand in front of the player's cannon.
  shipFire() {
    const s = this.ship, fx = this.effects;
    const muzzle = s.hull.localToWorld(vector(Math.round(random(-4, 4)), 1.04, 2.1));
    const palms = this.palms.filter(p => p.alive);
    let palm = null, target;
    if (palms.length && Math.random() < .6) {
      palm = palms[Math.floor(Math.random() * palms.length)];
      target = palm.trunk.localToWorld(palm.curve(random(.25, .75)));
    } else {
      const a = random(PI * 1.1, PI * 1.9), r = random(2, 3.8);
      target = vector(1.05 + Math.cos(a) * r, .05, 16.9 + Math.sin(a) * r);
    }
    const dist = muzzle.distanceTo(target), out = target.clone().sub(muzzle).setY(0).normalize();
    const shot = { mesh: this.enemyBall.clone(), from: muzzle, to: target, palm, t: 0, time: 1.5 + dist / 28, arc: 3 + dist * .14 };
    shot.mesh.position.copy(muzzle);
    this.scene.add(shot.mesh);
    this.enemyShots.push(shot);
    fx.burst(muzzle, 8, [1,.62,.16], .7, 1.4, .2, 0, out.clone().multiplyScalar(6));
    fx.burst(muzzle, 14, [.9,.88,.84], 1.6, .5, 2, -.3, out.clone().multiplyScalar(2.5), .8);
    this.sound('fire');
  }

  updateEnemyShots(dt) {
    const fx = this.effects;
    for (let i = this.enemyShots.length - 1; i >= 0; i--) {
      const shot = this.enemyShots[i], u = Math.min(1, (shot.t += dt) / shot.time), p = shot.mesh.position;
      p.lerpVectors(shot.from, shot.to, u).y += shot.arc * 4 * u * (1 - u);
      fx.burst(p, 1, [.85,.83,.8], .35, .15, .6, -.2, null, .5);
      if (u < 1) continue;
      this.scene.remove(shot.mesh);
      this.enemyShots.splice(i, 1);
      this.enemyImpact(shot);
    }
  }

  enemyImpact(shot) {
    const fx = this.effects, palm = shot.palm, p = shot.to.clone();
    if (palm && palm.alive) {
      palm.byShip = true;
      if (palm.burning < 0 && Math.random() < PALM_FIRE_CHANCE) return this.ignitePalm(palm, p);
      const push = shot.to.clone().sub(shot.from).setY(0).setLength(18);
      return this.breakPalm(palm, p, push, palm.burning > PALM_BURN * .3);
    }
    p.y = .05;
    fx.burst(p, 34, [.95,.86,.68], .16, 5, 1, 9);
    fx.burst(p, 14, [.93,.84,.66], 1.6, 1.3, 1.5, .3, null, .65);
    fx.burst(p, 8, [1,.6,.15], .6, 1.8, .2, 0);
    fx.light.position.copy(p);
    fx.light.intensity = Math.max(fx.light.intensity, 10);
    fx.shake = Math.max(fx.shake, .09);
    this.sound('shipHit');
  }

  // One shared point light follows the bigger blaze (ship or palms); crackles are panned toward it.
  updateFireLight(dt, time) {
    const fx = this.effects, ship = this.shipFlames, palms = this.palmFlames, n = ship + palms;
    fx.fireLight.intensity = n ? (5 + 2.5 * Math.min(n, 7)) * (.82 + .14 * Math.sin(time * 23) + .1 * Math.random()) : 0;
    if (!n) return;
    const center = ship >= palms ? this.glow.divideScalar(ship) : this.palmGlow.divideScalar(palms);
    fx.fireLight.position.copy(center).y += 1;
    if ((this.crackle -= dt) <= 0) {
      this.crackle = random(.1, .35);
      this.sound('crackle', THREE.MathUtils.clamp(center.x / 30, -.5, .5));
    }
  }

  ignite(item) {
    if (item.fuse !== undefined) return;
    item.fuse = .165;
    item.body.wakeUp();
    item.body.velocity.scale(.16, item.body.velocity);
    this.effects.burst(item.body.position, 18, [1,.59,.03], .28, 3, .38, 3);
    this.sound('fuse');
  }

  destroy(item, point) {
    const b = item.body, center = b.position, tnt = item.type === 'tnt';
    this.physics.remove(this.items, item);
    this.effects.shatter(item, point);
    if (tnt) {
      this.barrels++;
      this.effects.flash(center, true);
      this.sound('boom');
    } else {
      this.chests++;
      this.treasure += { oak: 10, gold: 25, rare: 60 }[item.type];
      this.sound('wood');
      this.sound('loot');
    }
    if (tnt) {
      for (const palm of this.palms) {
        const dx = palm.x - center.x, dz = palm.z - center.z;
        if (palm.alive && dx * dx + dz * dz < 3.3 * 3.3) {
          this.breakPalm(palm, vector(palm.x - dx * .2, 1.2, palm.z - dz * .2), vector(dx, 4, dz).setLength(26),
            palm.burning > PALM_BURN * .3);
        }
      }
    }
    for (const neighbor of this.items) {
      const other = neighbor.body;
      const delta = other.position.vsub(center), distance = delta.length();
      if (distance < 2.1 || (delta.y > 0 && Math.hypot(delta.x, delta.z) < 1.55)) other.wakeUp();
      if (!tnt || distance > 4.65) continue;
      const falloff = 1 - distance / 4.65;
      other.wakeUp();
      delta.normalize();
      delta.y = Math.max(.38, delta.y + .56);
      delta.scale(other.mass * 12 * falloff, delta);
      other.applyImpulse(delta, other.position.vadd(new CANNON.Vec3(.08, -.19, .11)));
      if (neighbor.type === 'tnt') {
        if (distance < 3.85) this.ignite(neighbor);
      } else {
        neighbor.health -= 99 * falloff;
        if (neighbor.health <= 0 && !neighbor.crack) {
          neighbor.crack = .045 + .024 * distance;
          neighbor.source = center.clone();
        }
      }
    }
  }

  resolve(dt) {
    for (const shot of this.physics.projectiles) if (!shot.spent) this.strike(shot);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i], b = item.body, p = b.position;
      const escaped = Math.abs(p.x) > 6.45 || p.z < -4.2 || p.z > 4.7 || p.y < -.3;
      const hit = item.hit;
      item.hit = null;
      if (item.type === 'tnt') {
        if (escaped || (hit && (hit.direct || hit.energy > 34))) this.ignite(item);
        if (item.fuse !== undefined && (item.fuse -= dt) <= 0) this.destroy(item, p);
        continue;
      }
      if (hit) item.health -= hit.energy;
      // Give launched chests a few physics steps before the blast splits them.
      if (item.crack && !escaped && (item.crack -= dt) > 0) continue;
      if (escaped || item.health <= 0 || (hit && hit.direct && hit.energy > 9)) {
        this.destroy(item, item.source || (hit && hit.point) || p);
      }
    }
  }

  update(dt, time, collect) {
    this.shadows.count = 1;
    for (const item of this.items) {
      if (item.fuse !== undefined) item.mesh.scale.setScalar(1.08 + .08 * Math.cos(item.fuse * 77));
      const p = item.body.position;
      if (p.y < 1.1) {
        const k = Math.min(1, (1.1 - p.y) * 2);
        this.shadows.setMatrixAt(this.shadows.count++,
          this.shadowMatrix.makeScale(2.55 * k, 1, 1.92 * k).setPosition(p.x, .012, p.z));
      }
    }
    this.shadows.instanceMatrix.needsUpdate = true;
    this.beach.update(time);
    this.glow.set(0, 0, 0);
    this.palmGlow.set(0, 0, 0);
    this.shipFlames = this.palmFlames = 0;
    this.updateShip(dt, time);
    this.updatePalms(dt, time);
    this.updateFireLight(dt, time);
    this.effects.update(dt, collect);
  }

  score(shots) {
    const base = this.treasure * 10 + this.chests * 45 + this.barrels * 125 +
      this.ship.hits * 40 + (this.shipSunk ? 1200 : 0) + this.palmsDown * 30;
    return Math.round(base * (1 + 5 / (shots + 4)));
  }

  isCleared() { return this.items.length === 0; }
}

window.Level = Level;
})();
