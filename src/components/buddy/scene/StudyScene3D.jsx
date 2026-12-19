import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import "./studyScene.css";

// 自习小屋：搭子每天在这里学习、偶尔摸鱼，也会在用户叫住它时停下来聊天。
// 3D 场景用 Three.js 运行时按需加载；WebGL 不可用时自动降级为 CSS 小屋。

const PERIOD_BACKDROPS = {
  dawn: "linear-gradient(165deg,#d7dcec 0%,#eef0f7 48%,#f1e7dc 100%)",
  morning: "linear-gradient(165deg,#d3def3 0%,#edf1fa 48%,#e8edf6 100%)",
  noon: "linear-gradient(165deg,#cddff5 0%,#edf3fb 48%,#e6edf7 100%)",
  afternoon: "linear-gradient(165deg,#d4daf0 0%,#f1eef4 48%,#e9e6ec 100%)",
  dusk: "linear-gradient(165deg,#c3c4e3 0%,#e8d8dc 48%,#e7d8cf 100%)",
  evening: "linear-gradient(165deg,#3a4364 0%,#545c80 48%,#6d7291 100%)",
  night: "linear-gradient(165deg,#202842 0%,#343d5d 48%,#4b5475 100%)",
};

const SKY_PALETTES = {
  dawn: { top: "#c9d6f0", bottom: "#f5e4d2", celestial: "#ffe8c4", light: 1.15, ambient: 1.05, lamp: 0.45, stars: 0, clouds: 0.5, city: 0.2, skyX: 2.24, skyY: 2.32 },
  morning: { top: "#bfd6f4", bottom: "#eaf1fb", celestial: "#fff5da", light: 1.5, ambient: 1.22, lamp: 0.3, stars: 0, clouds: 0.65, city: 0.15, skyX: 2.18, skyY: 2.46 },
  noon: { top: "#b4d0f5", bottom: "#e3eefb", celestial: "#ffffff", light: 1.75, ambient: 1.32, lamp: 0.2, stars: 0, clouds: 0.75, city: 0.1, skyX: 2.2, skyY: 2.6 },
  afternoon: { top: "#c3d1f2", bottom: "#f1e8dd", celestial: "#ffe9c2", light: 1.4, ambient: 1.2, lamp: 0.35, stars: 0, clouds: 0.55, city: 0.15, skyX: 1.36, skyY: 2.4 },
  dusk: { top: "#aeb3dd", bottom: "#f1d0c5", celestial: "#ffd1ad", light: 1.05, ambient: 1.0, lamp: 0.7, stars: 0.12, clouds: 0.4, city: 0.3, skyX: 1.18, skyY: 2.02 },
  evening: { top: "#2c3557", bottom: "#5d6088", celestial: "#e4e8ff", light: 0.6, ambient: 0.68, lamp: 1.15, stars: 0.55, clouds: 0.15, city: 0.65, skyX: 2.12, skyY: 2.56 },
  night: { top: "#1b2239", bottom: "#343c5e", celestial: "#e9edff", light: 0.42, ambient: 0.55, lamp: 1.35, stars: 0.95, clouds: 0.08, city: 0.85, skyX: 2.08, skyY: 2.6 },
};

// 位置与坐姿：所有坐标都在同一舞台坐标系里，切换活动时搭子会自己走过去坐好。
const PLACES = {
  // 自习小屋
  desk: { x: -1.08, z: -1.24, ry: 0.03, y: -0.3, seated: true },
  sofa: { x: 1.56, z: 0.5, ry: -0.22, y: -0.3, seated: true },
  stretch: { x: 0.02, z: 0.26, ry: -0.05, y: 0, seated: false },
  window: { x: 1.02, z: -1.86, ry: 0.12, y: 0, seated: false },
  plant: { x: -2.08, z: 0.18, ry: -0.5, y: 0, seated: false },
  music_stand: { x: -0.1, z: 0.34, ry: -0.04, y: 0, seated: false },
  chat: { x: 0.06, z: 0.66, ry: 0, y: 0, seated: false },
  // 咖啡店
  cafe_seat: { x: -0.74, z: 0.5, ry: 0.55, y: -0.3, seated: true },
  cafe_chatspot: { x: 0.02, z: 1.24, ry: 0, y: 0, seated: false },
  // 户外（街道 / 公园 / 球场）
  outdoor_chat: { x: -0.36, z: 0.1, ry: 0.4, y: 0, seated: false },
  outdoor_shopping: { x: 0.02, z: 0.36, ry: -0.08, y: 0, seated: false },
  outdoor_sports: { x: 0.0, z: -0.12, ry: 0.02, y: 0, seated: false },
  outdoor_side: { x: 1.02, z: 0.28, ry: -0.14, y: 0, seated: false },
  outdoor_chatspot: { x: 0.05, z: 1.02, ry: 0, y: 0, seated: false },
  // 会议室
  meeting_stand: { x: -1.64, z: 0.02, ry: 0.36, y: 0, seated: false },
  meeting_chatspot: { x: 0.12, z: 1.06, ry: 0, y: 0, seated: false },
};

const ANIM_PLACES = {
  desk_write: "desk",
  desk_read: "desk",
  desk_think: "desk",
  tea: "sofa",
  music: "sofa",
  game: "sofa",
  nap: "sofa",
  stretch: "stretch",
  window: "window",
  plant: "plant",
  music_practice: "music_stand",
  social: "cafe_seat",
  chat: "outdoor_chat",
  shopping: "outdoor_shopping",
  sports: "outdoor_sports",
  meeting: "meeting_stand",
};

const CHAT_SPOTS = {
  room: "chat",
  cafe: "cafe_chatspot",
  outdoor: "outdoor_chatspot",
  meeting: "meeting_chatspot",
};

const SCENE_LIGHT = {
  room: { key: 1, hemi: 1, fill: 6 },
  cafe: { key: 0.86, hemi: 0.94, fill: 4.6 },
  meeting: { key: 1.04, hemi: 0.96, fill: 5 },
  outdoor: { key: 1.12, hemi: 1.12, fill: 3.4 },
};

function createMat(THREE, color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.74,
    metalness: options.metalness ?? 0.04,
    emissive: options.emissive || "#000000",
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent === true,
    opacity: options.opacity ?? 1,
    flatShading: options.flatShading === true,
    side: options.side ?? THREE.FrontSide,
  });
}

function addMesh(THREE, parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1], shadow = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  if (shadow) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  parent.add(mesh);
  return mesh;
}

function box(THREE, parent, size, position, material, rotation = [0, 0, 0], shadow = true) {
  return addMesh(THREE, parent, new THREE.BoxGeometry(size[0], size[1], size[2]), material, position, rotation, [1, 1, 1], shadow);
}

function cylinder(THREE, parent, radiusTop, radiusBottom, height, position, material, radial = 16, rotation = [0, 0, 0], shadow = true) {
  return addMesh(THREE, parent, new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial), material, position, rotation, [1, 1, 1], shadow);
}

function sphere(THREE, parent, radius, position, material, scale = [1, 1, 1], segments = 18, shadow = true) {
  return addMesh(THREE, parent, new THREE.SphereGeometry(radius, segments, Math.max(8, Math.floor(segments * 0.75))), material, position, [0, 0, 0], scale, shadow);
}

function capsule(THREE, parent, radius, length, position, material, rotation = [0, 0, 0], scale = [1, 1, 1], shadow = true) {
  return addMesh(THREE, parent, new THREE.CapsuleGeometry(radius, length, 5, 14), material, position, rotation, scale, shadow);
}

function hashText(text) {
  let hash = 0;
  const source = String(text || "");
  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) % 9973;
  }
  return hash;
}

/* ---------- 自习小屋场景 ---------- */
function buildRoom(THREE, stage, accentColor) {
  const refs = { bulbs: [] };
  const room = new THREE.Group();
  stage.add(room);

  const floorMat = createMat(THREE, "#757a92", { roughness: 0.94 });
  const wallMat = createMat(THREE, "#e4e8f3", { roughness: 0.96 });
  const wallSoft = createMat(THREE, "#d3d9ea", { roughness: 0.95 });
  const wood = createMat(THREE, "#c2b5b8", { roughness: 0.82 });
  const woodDark = createMat(THREE, "#9a8e96", { roughness: 0.85 });
  const woodWarm = createMat(THREE, "#cdbdaf", { roughness: 0.84 });
  const metal = createMat(THREE, "#aab6cc", { roughness: 0.42, metalness: 0.45 });
  const dark = createMat(THREE, "#2c3347", { roughness: 0.82 });
  const white = createMat(THREE, "#f2f4fa", { roughness: 0.68 });
  const cream = createMat(THREE, "#e9e4dc", { roughness: 0.82 });
  const outline = createMat(THREE, "#4f5873", { roughness: 0.7 });

  // 地板与地毯
  const floor = addMesh(THREE, room, new THREE.PlaneGeometry(12, 9), floorMat, [0, 0, 0.4], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  floor.receiveShadow = true;
  for (let index = -4; index <= 4; index += 1) {
    box(THREE, room, [12, 0.004, 0.025], [0, 0.004, index * 0.86], createMat(THREE, "#666b82", { roughness: 0.95 }), [0, 0, 0], false);
  }
  const rug = addMesh(
    THREE,
    room,
    new THREE.CircleGeometry(1, 48),
    createMat(THREE, "#d2d9eb", { roughness: 0.98, transparent: true, opacity: 0.94 }),
    [0.5, 0.012, 0.32],
    [-Math.PI / 2, 0, 0],
    [2.1, 1.32, 1],
    false
  );
  rug.receiveShadow = true;
  addMesh(
    THREE,
    room,
    new THREE.RingGeometry(0.82, 0.9, 44),
    new THREE.MeshBasicMaterial({ color: "#8f9cc2", transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
    [0.5, 0.016, 0.32],
    [-Math.PI / 2, 0, 0],
    [2.1, 1.32, 1],
    false
  );

  // 墙与踢脚线
  box(THREE, room, [8.6, 4.0, 0.22], [0, 2.0, -2.88], wallMat, [0, 0, 0], false);
  box(THREE, room, [8.6, 0.95, 0.07], [0, 0.48, -2.74], wallSoft, [0, 0, 0], false);
  box(THREE, room, [8.6, 0.09, 0.1], [0, 0.045, -2.7], white, [0, 0, 0], false);
  box(THREE, room, [0.22, 4.0, 6.4], [-4.3, 2.0, 0.2], wallMat, [0, 0, 0], false);
  box(THREE, room, [0.22, 4.0, 6.4], [4.3, 2.0, 0.2], wallMat, [0, 0, 0], false);

  // ---- 窗户（外面有天空、太阳/月亮、云、星星和远处楼房） ----
  const winX = 1.72;
  const winY = 2.02;
  const winW = 1.72;
  const winH = 1.72;
  const skyCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  let skyTexture = null;
  if (skyCanvas) {
    skyCanvas.width = 64;
    skyCanvas.height = 128;
    skyTexture = new THREE.CanvasTexture(skyCanvas);
    skyTexture.colorSpace = THREE.SRGBColorSpace;
  }
  const skyMat = skyTexture
    ? new THREE.MeshBasicMaterial({ map: skyTexture })
    : new THREE.MeshBasicMaterial({ color: "#c7d9f3" });
  refs.skyCanvas = skyCanvas;
  refs.skyTexture = skyTexture;
  refs.skyMat = skyMat;
  addMesh(THREE, room, new THREE.PlaneGeometry(winW + 0.02, winH + 0.02), skyMat, [winX, winY, -2.735], [0, 0, 0], [1, 1, 1], false);

  const sunMat = new THREE.MeshBasicMaterial({ color: "#fff3d6" });
  refs.sunMat = sunMat;
  refs.sun = addMesh(THREE, room, new THREE.SphereGeometry(0.15, 18, 14), sunMat, [2.18, 2.46, -2.62], [0, 0, 0], [1, 1, 0.35], false);

  const cl1 = sphere(THREE, room, 0.11, [1.32, 2.56, -2.64], new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.62 }), [1.8, 0.7, 0.3], 12, false);
  const cl2 = sphere(THREE, room, 0.09, [1.46, 2.59, -2.64], new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.56 }), [1.5, 0.7, 0.3], 12, false);
  const cl3 = sphere(THREE, room, 0.1, [2.1, 2.0, -2.64], new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.42 }), [2.0, 0.62, 0.28], 12, false);
  refs.clouds = [cl1, cl2, cl3];

  // 星星
  const starGeo = new THREE.BufferGeometry();
  const starCount = 26;
  const starPos = new Float32Array(starCount * 3);
  for (let index = 0; index < starCount; index += 1) {
    starPos[index * 3] = 0.95 + ((index * 0.37) % 1.5);
    starPos[index * 3 + 1] = 1.3 + ((index * 0.53) % 1.45);
    starPos[index * 3 + 2] = -2.65;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: "#f2f5ff", size: 0.045, transparent: true, opacity: 0, depthWrite: false });
  refs.starMat = starMat;
  const starField = new THREE.Points(starGeo, starMat);
  starField.frustumCulled = false;
  room.add(starField);

  // 窗外远处楼房剪影
  const cityMat = createMat(THREE, "#66718f", { roughness: 0.9 });
  const cityLightMat = new THREE.MeshBasicMaterial({ color: "#ffe8b8", transparent: true, opacity: 0.15 });
  refs.cityLightMat = cityLightMat;
  const buildings = [
    [0.22, 0.42, 1.02], [0.26, 0.62, 1.38], [0.22, 0.5, 1.71], [0.3, 0.7, 2.05], [0.24, 0.46, 2.4],
  ];
  buildings.forEach(([width, height, x]) => {
    const baseY = 1.16;
    box(THREE, room, [width, height, 0.03], [x, baseY + height / 2, -2.68], cityMat, [0, 0, 0], false);
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        if ((row + col + Math.round(x * 10)) % 3 === 0) continue;
        box(THREE, room, [0.035, 0.05, 0.012], [x - width * 0.22 + col * width * 0.44, baseY + height * 0.28 + row * height * 0.22, -2.66], cityLightMat, [0, 0, 0], false);
      }
    }
  });

  // 窗框、窗台和窗帘
  box(THREE, room, [winW + 0.2, 0.09, 0.14], [winX, winY + winH / 2 + 0.045, -2.67], white, [0, 0, 0], false);
  box(THREE, room, [winW + 0.2, 0.09, 0.14], [winX, winY - winH / 2 - 0.045, -2.67], white, [0, 0, 0], false);
  box(THREE, room, [0.09, winH, 0.14], [winX - winW / 2 - 0.045, winY, -2.67], white, [0, 0, 0], false);
  box(THREE, room, [0.09, winH, 0.14], [winX + winW / 2 + 0.045, winY, -2.67], white, [0, 0, 0], false);
  box(THREE, room, [0.045, winH, 0.1], [winX, winY, -2.67], white, [0, 0, 0], false);
  box(THREE, room, [winW, 0.045, 0.1], [winX, winY, -2.67], white, [0, 0, 0], false);
  box(THREE, room, [winW + 0.34, 0.07, 0.22], [winX, winY - winH / 2 - 0.11, -2.6], wood, [0, 0, 0], false);
  const curtainMat = createMat(THREE, "#d6dcee", { roughness: 0.92 });
  box(THREE, room, [0.2, 1.9, 0.07], [winX - winW / 2 - 0.16, winY + 0.02, -2.58], curtainMat, [0, 0, 0.04], false);
  box(THREE, room, [0.2, 1.9, 0.07], [winX + winW / 2 + 0.16, winY + 0.02, -2.58], curtainMat, [0, 0, -0.04], false);
  cylinder(THREE, room, 0.02, 0.02, winW + 0.75, [winX, winY + winH / 2 + 0.12, -2.58], metal, 8, [0, 0, Math.PI / 2], false);

  // ---- 书桌与桌面 ----
  const deskX = -1.12;
  const deskZ = -0.55;
  box(THREE, room, [2.08, 0.08, 0.8], [deskX, 0.8, deskZ], wood, [0, 0, 0], true);
  box(THREE, room, [2.12, 0.03, 0.84], [deskX, 0.755, deskZ], woodDark, [0, 0, 0], true);
  for (const x of [-2.1, -0.14]) {
    for (const z of [-0.9, -0.2]) {
      box(THREE, room, [0.075, 0.76, 0.075], [x, 0.38, z], woodDark);
    }
  }
  box(THREE, room, [0.62, 0.2, 0.68], [-0.5, 0.64, deskZ], woodWarm);
  box(THREE, room, [0.18, 0.025, 0.02], [-0.5, 0.64, deskZ + 0.35], metal);

  // 桌上的笔记本、书、笔筒、杯子
  box(THREE, room, [0.5, 0.028, 0.34], [-1.2, 0.855, -0.66], white, [0, 0.05, 0]);
  box(THREE, room, [0.5, 0.012, 0.05], [-1.2, 0.87, -0.8], createMat(THREE, accentColor, { roughness: 0.7 }), [0, 0.05, 0]);
  const bookColors = ["#5b6c9e", "#b9a48f", "#6f8a7c"];
  bookColors.forEach((color, index) => {
    box(THREE, room, [0.34 - index * 0.03, 0.045, 0.24], [-1.9, 0.87 + index * 0.046, -0.72], createMat(THREE, color, { roughness: 0.8 }), [0, index * 0.12 - 0.08, 0]);
  });
  box(THREE, room, [0.46, 0.03, 0.32], [-0.62, 0.868, -0.74], createMat(THREE, "#4c5876", { roughness: 0.6 }), [0, 0.06, 0]);
  cylinder(THREE, room, 0.07, 0.06, 0.16, [-0.26, 0.92, -0.78], createMat(THREE, "#dfe4f0", { roughness: 0.7 }), 12);
  ["#5b6c9e", "#b9a48f", "#6f8a7c"].forEach((color, index) => {
    cylinder(THREE, room, 0.012, 0.012, 0.2, [-0.29 + index * 0.03, 1.02, -0.78 + (index - 1) * 0.015], createMat(THREE, color, { roughness: 0.6 }), 6, [index * 0.1 - 0.1, 0, index * 0.14 - 0.14], false);
  });
  cylinder(THREE, room, 0.07, 0.06, 0.12, [-0.42, 0.9, -0.3], white, 14);
  addMesh(THREE, room, new THREE.TorusGeometry(0.045, 0.013, 6, 12), white, [-0.35, 0.9, -0.3], [0, 0, 0], [1, 1, 1], false);

  // 台灯
  cylinder(THREE, room, 0.12, 0.13, 0.035, [-1.98, 0.845, -0.74], outline, 18);
  cylinder(THREE, room, 0.022, 0.026, 0.54, [-1.98, 1.12, -0.74], outline, 10);
  cylinder(THREE, room, 0.018, 0.018, 0.36, [-1.82, 1.47, -0.68], outline, 8, [0.12, 0, 0.78]);
  addMesh(THREE, room, new THREE.ConeGeometry(0.2, 0.22, 18, 1, true), createMat(THREE, "#4d5672", { roughness: 0.62, side: THREE.DoubleSide }), [-1.66, 1.58, -0.62], [0.12, 0, 0.28], [1, 1, 1], false);
  const lampBulbMat = createMat(THREE, "#fff0d2", { roughness: 0.3, emissive: "#ffe0ad", emissiveIntensity: 1.4 });
  refs.lampBulbMat = lampBulbMat;
  sphere(THREE, room, 0.068, [-1.65, 1.48, -0.6], lampBulbMat, [1, 1, 1], 12, false);

  // 椅子
  box(THREE, room, [0.64, 0.09, 0.62], [-1.08, 0.48, -1.34], createMat(THREE, "#7d88ab", { roughness: 0.85 }));
  box(THREE, room, [0.64, 0.66, 0.09], [-1.08, 0.88, -1.7], createMat(THREE, "#6c779a", { roughness: 0.85 }));
  for (const x of [-1.36, -0.8]) {
    for (const z of [-1.58, -1.1]) {
      cylinder(THREE, room, 0.03, 0.036, 0.44, [x, 0.22, z], dark, 8);
    }
  }

  // ---- 书桌后的留言板（贴纸、日历和今天的待办） ----
  box(THREE, room, [1.7, 1.14, 0.07], [-1.15, 2.1, -2.72], woodWarm, [0, 0, 0], false);
  box(THREE, room, [1.56, 1.0, 0.04], [-1.15, 2.1, -2.68], createMat(THREE, "#eef1f8", { roughness: 0.86 }), [0, 0, 0], false);
  const noteColors = ["#f2d7a6", "#cbd8f0", "#cfdccc", "#eed3cf", "#dcd4ee"];
  const notes = [
    [-1.68, 2.36, -0.08, 0], [-1.36, 2.34, 0.06, 1], [-1.02, 2.38, -0.03, 2],
    [-1.62, 2.02, 0.04, 3], [-1.28, 2.04, -0.05, 4], [-0.86, 2.12, 0.03, 0],
  ];
  notes.forEach(([x, y, rot, colorIndex], index) => {
    const note = box(THREE, room, [0.24, 0.22, 0.014], [x, y, -2.64], createMat(THREE, noteColors[colorIndex % noteColors.length], { roughness: 0.9 }), [0, 0, rot], false);
    note.userData.note = true;
    box(THREE, room, [0.14, 0.012, 0.008], [x - 0.02, y + 0.04 - (index % 2) * 0.03, -2.63], createMat(THREE, "#7a84a0", { roughness: 0.8 }), [0, 0, rot], false);
    box(THREE, room, [0.1, 0.012, 0.008], [x - 0.04, y - 0.02 - (index % 2) * 0.03, -2.63], createMat(THREE, "#8b94ad", { roughness: 0.8 }), [0, 0, rot], false);
  });
  box(THREE, room, [0.34, 0.42, 0.016], [-0.52, 2.12, -2.64], white, [0, 0, 0.02], false);
  box(THREE, room, [0.26, 0.05, 0.012], [-0.52, 2.26, -2.63], createMat(THREE, accentColor, { roughness: 0.7 }), [0, 0, 0.02], false);
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      box(THREE, room, [0.04, 0.04, 0.012], [-0.62 + col * 0.068, 2.13 - row * 0.07, -2.63], createMat(THREE, (row + col) % 3 === 0 ? "#b9c6e4" : "#d9deea", { roughness: 0.8 }), [0, 0, 0.02], false);
    }
  }

  // ---- 书架 ----
  const shelfX = 0.36;
  box(THREE, room, [0.96, 2.4, 0.035], [shelfX, 1.2, -2.68], createMat(THREE, "#d5cad0", { roughness: 0.88 }), [0, 0, 0], false);
  for (const x of [shelfX - 0.48, shelfX + 0.48]) {
    box(THREE, room, [0.055, 2.4, 0.36], [x, 1.2, -2.52], woodWarm);
  }
  const shelfYs = [0.05, 0.62, 1.19, 1.76, 2.35];
  shelfYs.forEach((y) => {
    box(THREE, room, [1.02, 0.06, 0.38], [shelfX, y, -2.52], woodWarm);
  });
  const spineColors = ["#5b6c9e", "#7c8bb0", "#4f7a84", "#8a88ad", "#b9a48f", "#6f8a7c", "#a98f93", "#cbc5d2"];
  const shelfSeed = hashText("study-scene-books");
  shelfYs.slice(0, 4).forEach((baseY, row) => {
    let xCursor = shelfX - 0.42;
    let count = 0;
    const limit = 5 + ((shelfSeed + row * 7) % 4);
    while (xCursor < shelfX + 0.38 && count < limit) {
      const width = 0.055 + (((shelfSeed + row * 13 + count * 17) % 5) * 0.012);
      const height = 0.3 + (((shelfSeed + row * 11 + count * 7) % 6) * 0.024);
      const color = spineColors[(shelfSeed + row * 5 + count * 3) % spineColors.length];
      box(
        THREE,
        room,
        [width, height, 0.22],
        [xCursor + width / 2, baseY + 0.03 + height / 2, -2.52],
        createMat(THREE, color, { roughness: 0.82 }),
        [0, 0, count % 5 === 4 ? 0.06 : 0]
      );
      xCursor += width + 0.012;
      count += 1;
    }
  });
  // 书架顶上的小盆栽
  cylinder(THREE, room, 0.08, 0.065, 0.12, [shelfX + 0.28, 2.44, -2.5], cream, 12);
  sphere(THREE, room, 0.1, [shelfX + 0.28, 2.54, -2.5], createMat(THREE, "#5f826f", { roughness: 0.85 }), [1, 0.8, 1], 12);
  sphere(THREE, room, 0.075, [shelfX + 0.36, 2.58, -2.48], createMat(THREE, "#4d705f", { roughness: 0.85 }), [1, 0.8, 1], 10);

  // ---- 沙发、抱枕与小茶几 ----
  const sofaX = 1.72;
  box(THREE, room, [1.5, 0.26, 0.94], [sofaX, 0.24, 0.45], createMat(THREE, "#6b7596", { roughness: 0.88 }));
  box(THREE, room, [1.36, 0.16, 0.84], [sofaX, 0.44, 0.48], createMat(THREE, "#8a94b4", { roughness: 0.9 }));
  box(THREE, room, [1.5, 0.66, 0.26], [sofaX, 0.72, -0.02], createMat(THREE, "#7a84a7", { roughness: 0.9 }));
  box(THREE, room, [0.62, 0.42, 0.16], [sofaX - 0.32, 0.8, 0.12], createMat(THREE, "#99a3c1", { roughness: 0.9 }));
  box(THREE, room, [0.62, 0.42, 0.16], [sofaX + 0.32, 0.8, 0.12], createMat(THREE, "#8d97b7", { roughness: 0.9 }));
  box(THREE, room, [0.22, 0.54, 0.94], [sofaX - 0.76, 0.42, 0.45], createMat(THREE, "#646e8f", { roughness: 0.88 }));
  box(THREE, room, [0.22, 0.54, 0.94], [sofaX + 0.76, 0.42, 0.45], createMat(THREE, "#646e8f", { roughness: 0.88 }));
  box(THREE, room, [0.34, 0.32, 0.12], [sofaX + 0.42, 0.66, 0.22], createMat(THREE, "#d8c6ad", { roughness: 0.95 }), [0.1, -0.4, 0.16]);
  for (const x of [sofaX - 0.62, sofaX + 0.62]) {
    for (const z of [0.08, 0.84]) {
      cylinder(THREE, room, 0.035, 0.04, 0.13, [x, 0.065, z], dark, 8);
    }
  }

  // 小茶几
  box(THREE, room, [0.95, 0.06, 0.52], [0.9, 0.4, 1.34], woodWarm);
  for (const x of [0.5, 1.3]) {
    for (const z of [1.14, 1.54]) {
      box(THREE, room, [0.055, 0.38, 0.055], [x, 0.19, z], woodDark);
    }
  }
  cylinder(THREE, room, 0.055, 0.045, 0.1, [0.68, 0.48, 1.26], white, 12);
  addMesh(THREE, room, new THREE.TorusGeometry(0.1, 0.025, 8, 18), createMat(THREE, "#4f5873", { roughness: 0.6 }), [1.08, 0.52, 1.38], [Math.PI / 2, 0.2, 0], [1, 1, 1], false);
  box(THREE, room, [0.24, 0.045, 0.18], [1.22, 0.455, 1.22], createMat(THREE, "#cbd8f0", { roughness: 0.85 }), [0, -0.2, 0]);

  // ---- 左前角的绿植与浇水壶 ----
  const plantX = -2.62;
  const plantZ = -0.05;
  cylinder(THREE, room, 0.24, 0.18, 0.4, [plantX, 0.2, plantZ], createMat(THREE, "#b7b0b8", { roughness: 0.86 }), 18);
  cylinder(THREE, room, 0.2, 0.2, 0.04, [plantX, 0.4, plantZ], createMat(THREE, "#6d6470", { roughness: 0.95 }), 16);
  cylinder(THREE, room, 0.028, 0.038, 0.75, [plantX, 0.72, plantZ], createMat(THREE, "#6e7568", { roughness: 0.85 }), 8);
  const leafMat = createMat(THREE, "#5f826f", { roughness: 0.86 });
  const leafDark = createMat(THREE, "#4c705d", { roughness: 0.86 });
  [
    [-0.2, 0.96, 0.04, leafMat, -0.5], [0.2, 1.02, -0.03, leafDark, 0.55], [-0.06, 1.24, 0.05, leafMat, -0.15],
    [0.16, 1.34, -0.02, leafDark, 0.35], [-0.17, 1.42, -0.04, leafMat, -0.6], [0.02, 1.54, 0.02, leafDark, 0.1],
  ].forEach(([dx, y, dz, mat, rot], index) => {
    sphere(THREE, room, 0.16 - (index % 2) * 0.02, [plantX + dx, y, plantZ + dz], mat, [1.25, 0.42, 0.95], 12);
    sphere(THREE, room, 0.05, [plantX + dx * 0.7, y - 0.02, plantZ + dz], mat, [1, 0.7, 1], 8, false);
  });
  const canMat = createMat(THREE, "#8ea5a2", { roughness: 0.6, metalness: 0.2 });
  const canX = -2.36;
  const canZ = 0.36;
  cylinder(THREE, room, 0.1, 0.11, 0.19, [canX, 0.115, canZ], canMat, 14);
  cylinder(THREE, room, 0.025, 0.035, 0.3, [canX - 0.22, 0.19, canZ + 0.03], canMat, 8, [0, 0, 0.9]);
  addMesh(THREE, room, new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI), canMat, [canX - 0.1, 0.16, canZ], [0, 0, Math.PI / 2], [1, 1, 1], false);

  // 墙上的小挂钟（在书架上方）
  cylinder(THREE, room, 0.19, 0.19, 0.045, [0.36, 3.02, -2.7], white, 26, [Math.PI / 2, 0, 0], false);
  addMesh(THREE, room, new THREE.TorusGeometry(0.19, 0.025, 8, 24), outline, [0.36, 3.02, -2.68], [0, 0, 0], [1, 1, 1], false);
  box(THREE, room, [0.018, 0.12, 0.015], [0.36, 3.07, -2.66], dark, [0, 0, 0], false);
  box(THREE, room, [0.1, 0.018, 0.015], [0.4, 3.02, -2.66], dark, [0, 0, 0], false);

  // 墙上的小串灯
  const bulbMat = createMat(THREE, "#fff1d6", { roughness: 0.3, emissive: "#ffe3b6", emissiveIntensity: 1.1 });
  for (let index = 0; index < 9; index += 1) {
    const x = -3.1 + index * 0.78;
    const y = 3.42 - Math.abs(Math.sin(index * 1.2)) * 0.16;
    const bulb = sphere(THREE, room, 0.048, [x, y, -2.62], bulbMat, [1, 1.1, 1], 10, false);
    bulb.userData.baseY = y;
    refs.bulbs.push(bulb);
  }

  refs.group = room;
  refs.skies = [{ canvas: skyCanvas, texture: skyTexture, material: skyMat }];
  refs.sunMode = "absolute";
  refs.cityLightMats = [cityLightMat];
  return refs;
}

function buildSkyTexture(ctx, canvas, palette) {
  if (!ctx) return;
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, palette.top);
  gradient.addColorStop(1, palette.bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function createSkyPlane(THREE, parent, { width, height, position, rotation = [0, 0, 0] }) {
  const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  let texture = null;
  if (canvas) {
    canvas.width = 64;
    canvas.height = 128;
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  const material = texture
    ? new THREE.MeshBasicMaterial({ map: texture })
    : new THREE.MeshBasicMaterial({ color: "#c7d9f3" });
  addMesh(THREE, parent, new THREE.PlaneGeometry(width, height), material, position, rotation, [1, 1, 1], false);
  return { canvas, texture, material };
}

function createStarField(THREE, parent, { count = 30, x0 = -4, x1 = 4, y0 = 2, y1 = 5, z = -3.3, size = 0.05 }) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    positions[index * 3] = x0 + ((index * 0.618033) % 1) * (x1 - x0);
    positions[index * 3 + 1] = y0 + ((index * 0.381966 + 0.17) % 1) * (y1 - y0);
    positions[index * 3 + 2] = z;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color: "#f2f5ff", size, transparent: true, opacity: 0, depthWrite: false });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  parent.add(points);
  return { points, material };
}

// 场景里的朋友 / 同事：坐在旁边或站着，会有轻轻的点头和呼吸。
function createCompanion(THREE, { outfit = "#7d8fa8", hair = "#2f3346", skin = "#f0c9ad", seated = false } = {}) {
  const root = new THREE.Group();
  const outfitMat = createMat(THREE, outfit, { roughness: 0.82 });
  const pants = createMat(THREE, "#36425e", { roughness: 0.86 });
  const skinMat = createMat(THREE, skin, { roughness: 0.62 });
  const hairMat = createMat(THREE, hair, { roughness: 0.56 });
  const hairLight = createMat(THREE, "#000000", { roughness: 0.58 });
  hairLight.color.set(hair).offsetHSL(0, 0, 0.06);
  const eyeMat = createMat(THREE, "#23273b", { roughness: 0.22 });
  const whiteMat = createMat(THREE, "#f6f7fb", { roughness: 0.35 });
  const mouthMat = createMat(THREE, "#9c5459", { roughness: 0.5 });
  const blushMat = createMat(THREE, "#e59a92", { roughness: 0.7, transparent: true, opacity: 0.36 });
  const shoeMat = createMat(THREE, "#ebe6de", { roughness: 0.78 });

  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, 0.82, 0);
    hip.rotation.x = seated ? -1.36 : 0;
    root.add(hip);
    capsule(THREE, hip, 0.1, 0.16, [0, -0.17, 0], pants);
    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    knee.rotation.x = seated ? 1.28 : 0;
    hip.add(knee);
    capsule(THREE, knee, 0.088, 0.14, [0, -0.15, 0], pants);
    box(THREE, knee, [0.19, 0.09, 0.28], [0, -0.35, 0.05], shoeMat);
  }

  const upper = new THREE.Group();
  upper.position.set(0, 0.82, 0);
  root.add(upper);
  capsule(THREE, upper, 0.235, 0.23, [0, 0.25, 0], outfitMat, [0, 0, 0], [1.04, 1, 0.78]);
  cylinder(THREE, upper, 0.068, 0.075, 0.12, [0, 0.55, 0], skinMat, 12);

  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  upper.add(head);
  sphere(THREE, head, 0.225, [0, 0.07, 0], skinMat, [1, 1.04, 0.95], 22);
  sphere(THREE, head, 0.048, [-0.218, 0.05, 0], skinMat, [0.7, 1, 0.8], 10);
  sphere(THREE, head, 0.048, [0.218, 0.05, 0], skinMat, [0.7, 1, 0.8], 10);
  sphere(THREE, head, 0.242, [0, 0.13, -0.035], hairMat, [1.03, 0.9, 1.0], 20);
  sphere(THREE, head, 0.17, [-0.06, 0.22, 0.11], hairLight, [1.12, 0.55, 0.6], 14);
  sphere(THREE, head, 0.1, [-0.02, 0.35, -0.06], hairMat, [1, 0.8, 1], 10);
  box(THREE, head, [0.042, 0.15, 0.11], [-0.218, 0.08, 0.02], hairMat);
  box(THREE, head, [0.042, 0.14, 0.11], [0.218, 0.09, 0.02], hairMat);
  box(THREE, head, [0.075, 0.018, 0.02], [-0.082, 0.155, 0.206], hairMat, [0, 0, 0.08], false);
  box(THREE, head, [0.075, 0.018, 0.02], [0.082, 0.155, 0.206], hairMat, [0, 0, -0.08], false);
  sphere(THREE, head, 0.034, [-0.082, 0.085, 0.205], eyeMat, [0.85, 1.15, 0.45], 12, false);
  sphere(THREE, head, 0.034, [0.082, 0.085, 0.205], eyeMat, [0.85, 1.15, 0.45], 12, false);
  sphere(THREE, head, 0.011, [-0.072, 0.1, 0.225], whiteMat, [1, 1, 0.5], 8, false);
  sphere(THREE, head, 0.011, [0.092, 0.1, 0.225], whiteMat, [1, 1, 0.5], 8, false);
  sphere(THREE, head, 0.042, [-0.145, 0.015, 0.18], blushMat, [1, 0.62, 0.3], 10, false);
  sphere(THREE, head, 0.042, [0.145, 0.015, 0.18], blushMat, [1, 0.62, 0.3], 10, false);
  addMesh(THREE, head, new THREE.CapsuleGeometry(0.028, 0.038, 4, 8), mouthMat, [0, -0.032, 0.212], [0, 0, Math.PI / 2], [1.05, 0.58, 0.42], false);

  const arms = {};
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 0.48, 0);
    shoulder.rotation.z = side * 0.11;
    upper.add(shoulder);
    capsule(THREE, shoulder, 0.072, 0.14, [0, -0.14, 0], outfitMat);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);
    capsule(THREE, elbow, 0.06, 0.13, [0, -0.11, 0], outfitMat);
    sphere(THREE, elbow, 0.065, [0, -0.26, 0], skinMat, [0.95, 1.05, 0.9], 12);
    if (seated) {
      shoulder.rotation.x = side > 0 ? -0.35 : -0.55;
      elbow.rotation.x = -0.75;
    }
    arms[side < 0 ? "left" : "right"] = { shoulder, elbow };
  }

  addMesh(
    THREE,
    root,
    new THREE.CircleGeometry(0.34, 20),
    new THREE.MeshBasicMaterial({ color: "#151b30", transparent: true, opacity: 0.2, depthWrite: false }),
    [0, 0.014, 0.03],
    [-Math.PI / 2, 0, 0],
    [1, 1, 1],
    false
  );

  return {
    root,
    head,
    armR: arms.right.shoulder,
    armL: arms.left.shoulder,
    baseArmX: arms.right.shoulder.rotation.x,
    baseHeadX: 0,
    baseHeadY: 0,
    baseY: 0,
    phase: (hashText(`${outfit}-${hair}`) % 20) / 10,
  };
}

function placeCompanion(THREE, parent, companion, { x, z, ry = 0, seated = false, scale = 1 }) {
  companion.root.position.set(x, seated ? -0.3 : 0, z);
  companion.root.rotation.y = ry;
  companion.root.scale.setScalar(scale);
  companion.baseY = seated ? -0.3 : 0;
  parent.add(companion.root);
  return companion;
}

/* ---------- 咖啡店（朋友小聚 / 分享会） ---------- */
function buildCafe(THREE, stage, accentColor) {
  const group = new THREE.Group();
  stage.add(group);
  const refs = { group, skies: [], clouds: [], companions: [], cityLightMats: [] };

  const floorMat = createMat(THREE, "#6c687c", { roughness: 0.93 });
  const wallMat = createMat(THREE, "#e6e2ec", { roughness: 0.95 });
  const wallSoft = createMat(THREE, "#cfc8db", { roughness: 0.94 });
  const wood = createMat(THREE, "#c7b6ac", { roughness: 0.82 });
  const woodDark = createMat(THREE, "#93848e", { roughness: 0.85 });
  const metal = createMat(THREE, "#aeb9cf", { roughness: 0.42, metalness: 0.45 });
  const white = createMat(THREE, "#f3f3f8", { roughness: 0.68 });
  const dark = createMat(THREE, "#2d3348", { roughness: 0.82 });
  const green = createMat(THREE, "#5f8270", { roughness: 0.85 });
  const greenDark = createMat(THREE, "#4d705e", { roughness: 0.86 });

  const floor = addMesh(THREE, group, new THREE.PlaneGeometry(12, 9), floorMat, [0, 0, 0.4], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  floor.receiveShadow = true;
  for (let index = -4; index <= 4; index += 1) {
    box(THREE, group, [12, 0.004, 0.025], [0, 0.004, index * 0.86], createMat(THREE, "#5f5b70", { roughness: 0.95 }), [0, 0, 0], false);
  }
  box(THREE, group, [8.6, 4.0, 0.22], [0, 2.0, -2.88], wallMat, [0, 0, 0], false);
  box(THREE, group, [8.6, 0.95, 0.07], [0, 0.48, -2.74], wallSoft, [0, 0, 0], false);
  box(THREE, group, [8.6, 0.09, 0.1], [0, 0.045, -2.7], white, [0, 0, 0], false);
  box(THREE, group, [0.22, 4.0, 6.4], [-4.3, 2.0, 0.2], wallMat, [0, 0, 0], false);
  box(THREE, group, [0.22, 4.0, 6.4], [4.3, 2.0, 0.2], wallMat, [0, 0, 0], false);

  // 左边的大窗与窗外天色
  const winX = -1.55;
  const winY = 2.05;
  const winW = 1.85;
  const winH = 1.72;
  const sky = createSkyPlane(THREE, group, { width: winW + 0.02, height: winH + 0.02, position: [winX, winY, -2.735] });
  refs.skies.push(sky);
  const sunMat = new THREE.MeshBasicMaterial({ color: "#fff3d6" });
  refs.sunMat = sunMat;
  refs.sun = addMesh(THREE, group, new THREE.SphereGeometry(0.14, 16, 12), sunMat, [-1.05, 2.48, -2.62], [0, 0, 0], [1, 1, 0.35], false);
  refs.sunBase = { x: -1.05, y: 2.48, z: -2.62 };
  refs.sunDriftX = 0.65;
  refs.sunDriftY = 0.7;
  const cloudBaseMat = (opacity) => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity });
  const cloud1 = sphere(THREE, group, 0.1, [-1.88, 2.56, -2.64], cloudBaseMat(0.5), [1.8, 0.7, 0.3], 12, false);
  const cloud2 = sphere(THREE, group, 0.085, [-1.74, 2.6, -2.64], cloudBaseMat(0.45), [1.5, 0.7, 0.3], 12, false);
  refs.clouds.push(cloud1, cloud2);
  const cityMat = createMat(THREE, "#687390", { roughness: 0.9 });
  const cityLightMat = new THREE.MeshBasicMaterial({ color: "#ffe8b8", transparent: true, opacity: 0.12 });
  refs.cityLightMats.push(cityLightMat);
  [[0.24, 0.5, -2.2], [0.26, 0.68, -1.86], [0.22, 0.44, -1.5], [0.28, 0.6, -1.14], [0.22, 0.4, -0.82]].forEach(([width, height, x]) => {
    box(THREE, group, [width, height, 0.03], [x, 1.19 + height / 2, -2.68], cityMat, [0, 0, 0], false);
    box(THREE, group, [0.04, 0.05, 0.012], [x, 1.19 + height * 0.55, -2.66], cityLightMat, [0, 0, 0], false);
  });
  box(THREE, group, [winW + 0.2, 0.09, 0.14], [winX, winY + winH / 2 + 0.045, -2.67], white, [0, 0, 0], false);
  box(THREE, group, [winW + 0.2, 0.09, 0.14], [winX, winY - winH / 2 - 0.045, -2.67], white, [0, 0, 0], false);
  box(THREE, group, [0.09, winH, 0.14], [winX - winW / 2 - 0.045, winY, -2.67], white, [0, 0, 0], false);
  box(THREE, group, [0.09, winH, 0.14], [winX + winW / 2 + 0.045, winY, -2.67], white, [0, 0, 0], false);
  box(THREE, group, [0.045, winH, 0.1], [winX, winY, -2.67], white, [0, 0, 0], false);
  box(THREE, group, [winW, 0.045, 0.1], [winX, winY, -2.67], white, [0, 0, 0], false);
  box(THREE, group, [winW + 0.34, 0.07, 0.22], [winX, winY - winH / 2 - 0.11, -2.6], wood, [0, 0, 0], false);
  const curtainMat = createMat(THREE, "#d9d0e4", { roughness: 0.92 });
  box(THREE, group, [0.22, 1.98, 0.07], [winX - winW / 2 - 0.16, winY + 0.04, -2.58], curtainMat, [0, 0, 0.04], false);
  box(THREE, group, [0.22, 1.98, 0.07], [winX + winW / 2 + 0.16, winY + 0.04, -2.58], curtainMat, [0, 0, -0.04], false);

  // 右侧吧台、咖啡机和杯架
  box(THREE, group, [3.0, 1.0, 0.8], [1.35, 0.5, -2.1], createMat(THREE, "#cdbfc0", { roughness: 0.86 }));
  box(THREE, group, [3.14, 0.07, 0.9], [1.35, 1.035, -2.1], woodDark);
  for (let index = 0; index < 9; index += 1) {
    box(THREE, group, [0.07, 0.86, 0.03], [0.15 + index * 0.3, 0.48, -1.69], createMat(THREE, "#b6a9ad", { roughness: 0.85 }), [0, 0, 0], false);
  }
  box(THREE, group, [0.62, 0.46, 0.46], [0.62, 1.31, -2.16], metal);
  box(THREE, group, [0.5, 0.12, 0.38], [0.62, 1.1, -2.02], dark);
  cylinder(THREE, group, 0.045, 0.055, 0.16, [0.42, 1.1, -1.98], metal, 10);
  cylinder(THREE, group, 0.045, 0.055, 0.16, [0.82, 1.1, -1.98], metal, 10);
  for (let index = 0; index < 3; index += 1) {
    cylinder(THREE, group, 0.06, 0.05, 0.12, [1.28 + index * 0.22, 1.13, -2.12], white, 12);
  }
  box(THREE, group, [0.85, 0.6, 0.4], [2.15, 1.36, -2.2], createMat(THREE, "#d9d0d6", { roughness: 0.8 }));
  box(THREE, group, [1.5, 0.75, 0.06], [1.72, 2.72, -2.72], dark, [0, 0, 0], false);
  for (let row = 0; row < 3; row += 1) {
    box(THREE, group, [1.1 - row * 0.16, 0.04, 0.02], [1.72, 2.94 - row * 0.2, -2.66], row === 0 ? createMat(THREE, accentColor, { roughness: 0.7 }) : white, [0, 0, 0], false);
  }
  for (let index = 0; index < 5; index += 1) {
    cylinder(THREE, group, 0.055, 0.07, 0.26 + (index % 2) * 0.08, [0.3 + index * 0.24, 1.9, -2.66], createMat(THREE, ["#8ea5a2", "#b9a48f", "#8a88ad", "#c9bfc4", "#6f8a7c"][index], { roughness: 0.7 }), 10, [0, 0, 0], false);
  }
  box(THREE, group, [1.9, 0.055, 0.3], [1.2, 1.76, -2.62], wood, [0, 0, 0], false);

  // 吊灯与暖光
  const warmBulb = createMat(THREE, "#fff0d2", { roughness: 0.3, emissive: "#ffe0ad", emissiveIntensity: 1.4 });
  refs.lampBulbMat = warmBulb;
  [0.15, 1.05, 1.95].forEach((x) => {
    cylinder(THREE, group, 0.014, 0.014, 1.05, [x, 3.05, -0.55], dark, 8, [0, 0, 0], false);
    addMesh(THREE, group, new THREE.ConeGeometry(0.22, 0.2, 16, 1, true), createMat(THREE, "#3a4055", { roughness: 0.6, side: THREE.DoubleSide }), [x, 2.46, -0.55], [0, 0, 0], [1, 1, 1], false);
    sphere(THREE, group, 0.075, [x, 2.38, -0.55], warmBulb, [1, 1, 1], 12, false);
  });
  const cafeLightA = new THREE.PointLight("#ffd9a8", 7.5, 6.5, 2);
  cafeLightA.position.set(0.2, 2.3, -0.3);
  group.add(cafeLightA);
  const cafeLightB = new THREE.PointLight("#ffd9a8", 6.5, 6.5, 2);
  cafeLightB.position.set(1.5, 2.2, -1.3);
  group.add(cafeLightB);
  refs.periodLights = [
    { light: cafeLightA, day: 6, night: 9.5 },
    { light: cafeLightB, day: 5, night: 8.5 },
  ];

  // 中央圆桌和两把椅子
  cylinder(THREE, group, 0.56, 0.56, 0.07, [0.12, 0.72, 0.38], wood, 28);
  cylinder(THREE, group, 0.055, 0.075, 0.7, [0.12, 0.36, 0.38], woodDark, 10);
  cylinder(THREE, group, 0.24, 0.28, 0.045, [0.12, 0.025, 0.38], woodDark, 18);
  cylinder(THREE, group, 0.06, 0.05, 0.12, [-0.06, 0.81, 0.34], white, 14);
  addMesh(THREE, group, new THREE.TorusGeometry(0.038, 0.011, 6, 12), white, [0.0, 0.81, 0.34], [0, 0, 0], [1, 1, 1], false);
  cylinder(THREE, group, 0.06, 0.05, 0.12, [0.32, 0.81, 0.46], createMat(THREE, "#e4d7c8", { roughness: 0.7 }), 14);
  cylinder(THREE, group, 0.11, 0.1, 0.03, [0.26, 0.775, 0.22], white, 16);
  cylinder(THREE, group, 0.02, 0.025, 0.14, [0.26, 0.85, 0.22], green, 8);
  sphere(THREE, group, 0.055, [0.26, 0.93, 0.22], createMat(THREE, "#d9b98a", { roughness: 0.75 }), [1, 0.85, 1], 10);
  const chairAt = (x, z, ry, color) => {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = ry;
    box(THREE, chair, [0.54, 0.08, 0.54], [0, 0.46, 0], createMat(THREE, color, { roughness: 0.86 }));
    box(THREE, chair, [0.54, 0.46, 0.07], [0, 0.76, -0.27], createMat(THREE, color, { roughness: 0.86 }));
    for (const lx of [-0.2, 0.2]) {
      for (const lz of [-0.2, 0.2]) {
        cylinder(THREE, chair, 0.028, 0.034, 0.44, [lx, 0.22, lz], dark, 8);
      }
    }
    group.add(chair);
  };
  chairAt(-0.74, 0.5, 0.55, "#7b85a8");
  chairAt(0.95, 0.28, -0.55, "#94859e");

  // 朋友 A（坐在桌子对面）
  const friend = createCompanion(THREE, { outfit: "#a48fa2", hair: "#3b3145", skin: "#eec3a6", seated: true });
  placeCompanion(THREE, group, friend, { x: 0.95, z: 0.28, ry: -0.55, seated: true, scale: 0.98 });
  refs.companions.push(friend);
  refs.friend = friend.root;

  // 窗边绿植与地毯
  cylinder(THREE, group, 0.16, 0.12, 0.3, [-2.75, 0.15, -1.9], createMat(THREE, "#b9b0b6", { roughness: 0.85 }), 14);
  cylinder(THREE, group, 0.028, 0.034, 0.7, [-2.75, 0.62, -1.9], createMat(THREE, "#6f756a", { roughness: 0.85 }), 8);
  sphere(THREE, group, 0.19, [-2.87, 0.96, -1.86], green, [1.15, 0.5, 0.95], 12);
  sphere(THREE, group, 0.18, [-2.62, 1.1, -1.94], greenDark, [1.05, 0.5, 0.95], 12);
  sphere(THREE, group, 0.16, [-2.74, 1.28, -1.88], green, [1.1, 0.5, 0.9], 12);
  addMesh(
    THREE,
    group,
    new THREE.CircleGeometry(1, 42),
    createMat(THREE, "#cfd2e6", { roughness: 0.98, transparent: true, opacity: 0.55 }),
    [0.15, 0.012, 0.35],
    [-Math.PI / 2, 0, 0],
    [1.95, 1.35, 1],
    false
  );

  return refs;
}

/* ---------- 户外（逛街 / 朋友聚会 / 球场运动 / 社区活动） ---------- */
function buildOutdoor(THREE, stage, accentColor) {
  const group = new THREE.Group();
  stage.add(group);
  const refs = { group, skies: [], clouds: [], companions: [], cityLightMats: [] };

  // 草地与前面的广场地面
  const grass = addMesh(THREE, group, new THREE.PlaneGeometry(16, 7), createMat(THREE, "#7f9986", { roughness: 0.98 }), [0, 0.006, -1.4], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  grass.receiveShadow = true;
  const plaza = addMesh(THREE, group, new THREE.PlaneGeometry(16, 3.8), createMat(THREE, "#9b9eaf", { roughness: 0.95 }), [0, 0.012, 1.72], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  plaza.receiveShadow = true;
  for (let index = -4; index <= 4; index += 1) {
    box(THREE, group, [14, 0.004, 0.022], [0, 0.016, index * 0.5 + 0.3], createMat(THREE, "#8a8da0", { roughness: 0.96 }), [0, 0, 0], false);
  }

  // 天空、太阳/月亮、云和星星
  const sky = createSkyPlane(THREE, group, { width: 18, height: 9, position: [0, 4.4, -3.55] });
  refs.skies.push(sky);
  const sunMat = new THREE.MeshBasicMaterial({ color: "#fff3d6" });
  refs.sunMat = sunMat;
  refs.sun = addMesh(THREE, group, new THREE.SphereGeometry(0.34, 20, 16), sunMat, [2.3, 4.4, -3.35], [0, 0, 0], [1, 1, 0.5], false);
  refs.sunBase = { x: 2.3, y: 4.4, z: -3.35 };
  refs.sunDriftX = 1.1;
  refs.sunDriftY = 1.0;
  const cloudMat = () => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55 });
  const cloudSpecs = [
    [-2.6, 4.5, 1.9], [0.8, 5.0, 2.3], [2.9, 4.1, 1.5],
  ];
  cloudSpecs.forEach(([x, y, scale]) => {
    const c1 = sphere(THREE, group, 0.26 * scale, [x, y, -3.3], cloudMat(), [1.9, 0.6, 0.3], 14, false);
    const c2 = sphere(THREE, group, 0.2 * scale, [x + 0.35 * scale, y + 0.06, -3.3], cloudMat(), [1.5, 0.6, 0.3], 12, false);
    refs.clouds.push(c1, c2);
  });
  refs.cloudBaseOpacity = 0.85;
  const stars = createStarField(THREE, group, { count: 44, x0: -5, x1: 5, y0: 2.4, y1: 6.2, z: -3.4, size: 0.06 });
  refs.starMat = stars.material;
  refs.starScale = 1.1;

  // 远处楼房与左侧小店遮阳棚
  const buildingColors = ["#6f7a96", "#7c859f", "#68728e", "#76819a", "#6c7690"];
  const heights = [2.4, 3.1, 2.7, 3.4, 2.6];
  const litMat = new THREE.MeshBasicMaterial({ color: "#ffe8b8", transparent: true, opacity: 0.12 });
  refs.cityLightMats.push(litMat);
  for (let index = 0; index < 5; index += 1) {
    const x = -3.4 + index * 1.7;
    const height = heights[index];
    box(THREE, group, [1.56, height, 0.5], [x, height / 2, -3.02], createMat(THREE, buildingColors[index], { roughness: 0.92 }), [0, 0, 0], false);
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        if ((row + col + index) % 3 === 1) continue;
        box(THREE, group, [0.22, 0.3, 0.04], [x - 0.42 + col * 0.42, 1.1 + row * 0.62, -2.75], litMat, [0, 0, 0], false);
      }
    }
  }
  // 小店遮阳棚（左边）
  const awningA = createMat(THREE, "#c7b3a2", { roughness: 0.84 });
  const awningB = createMat(THREE, "#8d9ab8", { roughness: 0.84 });
  for (let index = 0; index < 4; index += 1) {
    box(THREE, group, [0.28, 0.08, 0.62], [-2.72 + index * 0.28, 2.0, -2.62], index % 2 === 0 ? awningA : awningB, [0.35, 0, 0], false);
  }
  box(THREE, group, [1.14, 0.9, 0.06], [-2.3, 1.32, -2.72], createMat(THREE, "#e9e1d8", { roughness: 0.85 }), [0, 0, 0], false);
  box(THREE, group, [0.5, 1.3, 0.06], [-2.3, 0.68, -2.7], createMat(THREE, "#7d89a4", { roughness: 0.8 }), [0, 0, 0], false);

  // 树
  const tree = (x, z, scale = 1) => {
    cylinder(THREE, group, 0.11 * scale, 0.15 * scale, 1.5 * scale, [x, 0.75 * scale, z], createMat(THREE, "#6f665f", { roughness: 0.9 }), 10);
    sphere(THREE, group, 0.52 * scale, [x - 0.16 * scale, 1.86 * scale, z], createMat(THREE, "#5d7f6c", { roughness: 0.92 }), [1.05, 0.9, 1], 14);
    sphere(THREE, group, 0.46 * scale, [x + 0.24 * scale, 2.02 * scale, z + 0.04], createMat(THREE, "#4e705e", { roughness: 0.92 }), [1.05, 0.9, 1], 14);
    sphere(THREE, group, 0.4 * scale, [x, 2.26 * scale, z - 0.04], createMat(THREE, "#648773", { roughness: 0.92 }), [1.05, 0.9, 1], 14);
  };
  tree(-2.95, -1.55, 1.02);
  tree(2.95, -1.45, 0.98);
  tree(2.2, -2.05, 0.78);

  // 长椅（左边）
  const bench = new THREE.Group();
  bench.position.set(-2.15, 0, 0.42);
  bench.rotation.y = 0.22;
  box(THREE, bench, [1.2, 0.08, 0.42], [0, 0.45, 0], createMat(THREE, "#b7aaa5", { roughness: 0.86 }));
  box(THREE, bench, [1.2, 0.42, 0.08], [0, 0.72, -0.2], createMat(THREE, "#a99d9c", { roughness: 0.86 }));
  for (const x of [-0.48, 0.48]) {
    box(THREE, bench, [0.07, 0.42, 0.36], [x, 0.22, 0], createMat(THREE, "#4b5268", { roughness: 0.7 }));
  }
  group.add(bench);

  // 球场与球网
  const courtLine = createMat(THREE, "#f0f2f8", { roughness: 0.7 });
  const courtGroup = new THREE.Group();
  box(THREE, courtGroup, [3.9, 0.012, 0.05], [0, 0.022, -1.9], courtLine, [0, 0, 0], false);
  box(THREE, courtGroup, [3.9, 0.012, 0.05], [0, 0.022, 0.35], courtLine, [0, 0, 0], false);
  box(THREE, courtGroup, [0.05, 0.012, 2.25], [-1.95, 0.022, -0.78], courtLine, [0, 0, 0], false);
  box(THREE, courtGroup, [0.05, 0.012, 2.25], [1.95, 0.022, -0.78], courtLine, [0, 0, 0], false);
  box(THREE, courtGroup, [3.9, 0.008, 0.03], [0, 0.02, -0.78], courtLine, [0, 0, 0], false);
  group.add(courtGroup);
  const sportsNet = new THREE.Group();
  const postMat = createMat(THREE, "#59617a", { roughness: 0.5 });
  cylinder(THREE, sportsNet, 0.035, 0.045, 1.35, [-1.92, 0.675, -0.8], postMat, 10);
  cylinder(THREE, sportsNet, 0.035, 0.045, 1.35, [1.92, 0.675, -0.8], postMat, 10);
  addMesh(
    THREE,
    sportsNet,
    new THREE.PlaneGeometry(3.8, 0.68),
    new THREE.MeshBasicMaterial({ color: "#eef2fb", transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
    [0, 1.0, -0.8],
    [0, 0, 0],
    [1, 1, 1],
    false
  );
  box(THREE, sportsNet, [3.8, 0.04, 0.03], [0, 1.36, -0.8], createMat(THREE, "#eef2fb", { roughness: 0.6 }), [0, 0, 0], false);
  group.add(sportsNet);
  refs.sportsNet = sportsNet;

  // 路灯
  cylinder(THREE, group, 0.04, 0.055, 3.15, [2.55, 1.575, 0.05], postMat, 10);
  cylinder(THREE, group, 0.03, 0.03, 0.55, [2.3, 3.1, 0.05], postMat, 8, [0, 0, Math.PI / 2]);
  const streetBulb = createMat(THREE, "#fff1d2", { roughness: 0.3, emissive: "#ffdfa8", emissiveIntensity: 1.1 });
  sphere(THREE, group, 0.12, [2.03, 3.02, 0.05], streetBulb, [1.2, 0.55, 1], 12, false);
  const streetLight = new THREE.PointLight("#ffd9a8", 8, 8, 2);
  streetLight.position.set(2.0, 2.85, 0.2);
  group.add(streetLight);
  refs.periodLights = [{ light: streetLight, day: 1.5, night: 12 }];

  // 朋友 A / B（站在中右侧，聊天或对练时出现）
  const friendA = createCompanion(THREE, { outfit: "#7f95a6", hair: "#3a3040", skin: "#f0c9ab", seated: false });
  placeCompanion(THREE, group, friendA, { x: 0.86, z: -0.02, ry: -0.46, seated: false, scale: 1.0 });
  friendA.baseHeadX = 0.02;
  const friendB = createCompanion(THREE, { outfit: "#8f9a86", hair: "#4a3a34", skin: "#e8bb9a", seated: false });
  placeCompanion(THREE, group, friendB, { x: 1.42, z: 0.18, ry: -0.56, seated: false, scale: 0.96 });
  friendB.baseHeadX = 0.01;
  refs.companions.push(friendA, friendB);
  refs.friendA = friendA.root;
  refs.friendB = friendB.root;

  return refs;
}

/* ---------- 会议室（开会 / 讨论） ---------- */
function buildMeeting(THREE, stage, accentColor) {
  const group = new THREE.Group();
  stage.add(group);
  const refs = { group, skies: [], companions: [], cityLightMats: [] };

  const floorMat = createMat(THREE, "#5f657c", { roughness: 0.94 });
  const wallMat = createMat(THREE, "#dfe3ee", { roughness: 0.96 });
  const wallSoft = createMat(THREE, "#c9d1e3", { roughness: 0.95 });
  const wood = createMat(THREE, "#c5babf", { roughness: 0.82 });
  const woodDark = createMat(THREE, "#9a8e96", { roughness: 0.85 });
  const metal = createMat(THREE, "#aab6cc", { roughness: 0.42, metalness: 0.45 });
  const white = createMat(THREE, "#f3f5fa", { roughness: 0.68 });
  const dark = createMat(THREE, "#2c3347", { roughness: 0.82 });
  const blueGlass = createMat(THREE, "#bcd2ec", { roughness: 0.3, emissive: "#8eaacb", emissiveIntensity: 0.25 });

  const floor = addMesh(THREE, group, new THREE.PlaneGeometry(12, 9), floorMat, [0, 0, 0.5], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  floor.receiveShadow = true;
  box(THREE, group, [8.6, 4.0, 0.22], [0, 2.0, -2.88], wallMat, [0, 0, 0], false);
  box(THREE, group, [8.6, 0.95, 0.07], [0, 0.48, -2.74], wallSoft, [0, 0, 0], false);
  box(THREE, group, [8.6, 0.09, 0.1], [0, 0.045, -2.7], white, [0, 0, 0], false);
  box(THREE, group, [0.22, 4.0, 6.4], [-4.3, 2.0, 0.3], wallMat, [0, 0, 0], false);
  box(THREE, group, [0.22, 4.0, 6.4], [4.3, 2.0, 0.3], wallMat, [0, 0, 0], false);
  // 右墙落地窗
  box(THREE, group, [0.12, 2.2, 2.6], [4.18, 2.05, -0.6], blueGlass, [0, 0, 0], false);
  for (let index = -1; index <= 1; index += 1) {
    box(THREE, group, [0.16, 2.25, 0.06], [4.12, 2.05, -0.6 + index * 0.86], dark, [0, 0, 0], false);
  }

  // 白板（左边墙上，带柱状图与便签）
  box(THREE, group, [2.35, 1.52, 0.08], [-0.78, 2.16, -2.72], createMat(THREE, "#8d95ac", { roughness: 0.75 }), [0, 0, 0], false);
  box(THREE, group, [2.2, 1.38, 0.04], [-0.78, 2.16, -2.67], white, [0, 0, 0], false);
  box(THREE, group, [1.2, 0.055, 0.02], [-1.1, 2.68, -2.64], createMat(THREE, accentColor, { roughness: 0.7 }), [0, 0, 0], false);
  const chartColors = ["#6f86b6", "#8ca3c9", "#b9a48f", "#6f8a7c", "#9a88ad"];
  [0.26, 0.44, 0.34, 0.56, 0.42].forEach((height, index) => {
    box(THREE, group, [0.17, height, 0.025], [-1.2 + index * 0.3, 1.85 + height / 2, -2.64], createMat(THREE, chartColors[index], { roughness: 0.75 }), [0, 0, 0], false);
  });
  box(THREE, group, [0.78, 0.03, 0.025], [-0.62, 1.58, -2.64], createMat(THREE, "#7a84a0", { roughness: 0.8 }), [0, 0, 0], false);
  [[-0.06, 2.36, "#f2d7a6"], [0.16, 2.34, "#cbd8f0"], [0.02, 2.08, "#cfdccc"], [0.3, 2.1, "#eed3cf"]].forEach(([dx, y, color]) => {
    box(THREE, group, [0.2, 0.19, 0.014], [dx + 0.12, y, -2.64], createMat(THREE, color, { roughness: 0.9 }), [0, 0, -0.04], false);
  });
  // 右后方小窗，能看到天色
  const winX = 2.05;
  const winY = 2.5;
  const sky = createSkyPlane(THREE, group, { width: 0.95, height: 1.1, position: [winX, winY, -2.735] });
  refs.skies.push(sky);
  box(THREE, group, [1.07, 0.07, 0.12], [winX, winY + 0.585, -2.68], white, [0, 0, 0], false);
  box(THREE, group, [1.07, 0.07, 0.12], [winX, winY - 0.585, -2.68], white, [0, 0, 0], false);
  box(THREE, group, [0.07, 1.1, 0.12], [winX - 0.51, winY, -2.68], white, [0, 0, 0], false);
  box(THREE, group, [0.07, 1.1, 0.12], [winX + 0.51, winY, -2.68], white, [0, 0, 0], false);
  box(THREE, group, [0.04, 1.1, 0.08], [winX, winY, -2.68], white, [0, 0, 0], false);
  box(THREE, group, [0.95, 0.04, 0.08], [winX, winY, -2.68], white, [0, 0, 0], false);

  // 长条会议桌
  const tableX = 0.85;
  const tableZ = -0.3;
  box(THREE, group, [3.0, 0.09, 1.15], [tableX, 0.78, tableZ], wood);
  box(THREE, group, [2.85, 0.04, 1.0], [tableX, 0.71, tableZ], woodDark, [0, 0, 0], false);
  for (const x of [-0.5, 2.2]) {
    for (const z of [-0.75, 0.15]) {
      box(THREE, group, [0.07, 0.72, 0.07], [x, 0.36, z], woodDark);
    }
  }
  // 桌面：两台笔记本电脑、纸、水杯、小盆栽
  const laptop = (x, z, ry) => {
    const laptopGroup = new THREE.Group();
    laptopGroup.position.set(x, 0.925, z);
    laptopGroup.rotation.y = ry;
    box(THREE, laptopGroup, [0.42, 0.025, 0.28], [0, 0, 0], metal, [0, 0, 0], false);
    box(THREE, laptopGroup, [0.42, 0.26, 0.02], [0, 0.13, -0.14], dark, [-0.22, 0, 0], false);
    box(THREE, laptopGroup, [0.36, 0.2, 0.008], [0, 0.13, -0.125], blueGlass, [-0.22, 0, 0], false);
    group.add(laptopGroup);
  };
  laptop(0.28, -0.35, 0.12);
  laptop(1.18, -0.38, -0.08);
  box(THREE, group, [0.26, 0.02, 0.34], [1.68, 0.835, -0.16], white, [0, 0.2, 0], false);
  box(THREE, group, [0.22, 0.02, 0.3], [0.78, 0.838, 0.02], createMat(THREE, "#eef1f8", { roughness: 0.8 }), [0, -0.12, 0], false);
  cylinder(THREE, group, 0.055, 0.047, 0.11, [1.86, 0.88, 0.12], white, 12);
  cylinder(THREE, group, 0.07, 0.06, 0.03, [-0.2, 0.84, 0.02], createMat(THREE, "#dfe4f0", { roughness: 0.6 }), 14);
  cylinder(THREE, group, 0.09, 0.075, 0.12, [-0.2, 0.91, 0.02], createMat(THREE, "#b7b0b8", { roughness: 0.85 }), 12);
  sphere(THREE, group, 0.09, [-0.2, 1.02, 0.02], createMat(THREE, "#5f8270", { roughness: 0.86 }), [1, 0.8, 1], 10);

  // 天花板灯带与冷光
  const panelMat = createMat(THREE, "#f2f5ff", { roughness: 0.3, emissive: "#e7edff", emissiveIntensity: 1.0 });
  [-0.6, 1.6].forEach((x) => {
    box(THREE, group, [1.8, 0.05, 0.5], [x, 3.62, 0.2], panelMat, [0, 0, 0], false);
  });
  const ceilingLightA = new THREE.PointLight("#e9efff", 8, 9, 2);
  ceilingLightA.position.set(-0.5, 3.2, 0.3);
  group.add(ceilingLightA);
  const ceilingLightB = new THREE.PointLight("#e9efff", 7, 9, 2);
  ceilingLightB.position.set(1.5, 3.2, -0.4);
  group.add(ceilingLightB);
  refs.periodLights = [
    { light: ceilingLightA, day: 8, night: 9.5 },
    { light: ceilingLightB, day: 7, night: 8.5 },
  ];

  // 两把椅子和两位同事
  const seatAt = (x, z, ry) => {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = ry;
    box(THREE, chair, [0.58, 0.09, 0.58], [0, 0.46, 0], createMat(THREE, "#7782a2", { roughness: 0.86 }));
    box(THREE, chair, [0.58, 0.5, 0.08], [0, 0.78, -0.3], createMat(THREE, "#6a7596", { roughness: 0.86 }));
    cylinder(THREE, chair, 0.04, 0.05, 0.42, [0, 0.21, 0], dark, 8);
    group.add(chair);
  };
  seatAt(0.46, -1.28, 0.05);
  seatAt(1.36, -1.25, -0.06);
  const colleagueA = createCompanion(THREE, { outfit: "#8b93ad", hair: "#2f3346", skin: "#f0c8a8", seated: true });
  placeCompanion(THREE, group, colleagueA, { x: 0.46, z: -1.3, ry: 0.05, seated: true, scale: 0.98 });
  const colleagueB = createCompanion(THREE, { outfit: "#9b8ba8", hair: "#4a3a3a", skin: "#e9bd9d", seated: true });
  placeCompanion(THREE, group, colleagueB, { x: 1.36, z: -1.27, ry: -0.06, seated: true, scale: 0.97 });
  refs.companions.push(colleagueA, colleagueB);

  // 角落绿植与墙钟
  cylinder(THREE, group, 0.2, 0.15, 0.34, [2.9, 0.17, -1.9], createMat(THREE, "#b7b0b8", { roughness: 0.85 }), 16);
  cylinder(THREE, group, 0.03, 0.04, 0.8, [2.9, 0.72, -1.9], createMat(THREE, "#6e7568", { roughness: 0.85 }), 8);
  [[-0.16, 1.1, "#5f826f"], [0.16, 1.24, "#4d705f"], [0, 1.44, "#5f826f"]].forEach(([dx, y, color]) => {
    sphere(THREE, group, 0.16, [2.9 + dx, y, -1.9], createMat(THREE, color, { roughness: 0.86 }), [1.2, 0.45, 0.95], 12);
  });
  cylinder(THREE, group, 0.16, 0.16, 0.04, [-3.2, 2.7, -2.69], white, 24, [Math.PI / 2, 0, 0], false);
  addMesh(THREE, group, new THREE.TorusGeometry(0.16, 0.022, 8, 22), dark, [-3.2, 2.7, -2.67], [0, 0, 0], [1, 1, 1], false);
  box(THREE, group, [0.016, 0.1, 0.012], [-3.2, 2.74, -2.65], dark, [0, 0, 0], false);
  box(THREE, group, [0.08, 0.016, 0.012], [-3.16, 2.7, -2.65], dark, [0, 0, 0], false);

  return refs;
}

/* ---------- 3D 拟人搭子 ---------- */
function createAvatar(THREE, tint, persona) {
  const accent = tint?.[2] || "#384877";
  const outfitColor = tint?.[1] || "#5b6c9e";
  const outfit = createMat(THREE, outfitColor, { roughness: 0.8 });
  const outfitDark = createMat(THREE, "#000000", { roughness: 0.84 });
  outfitDark.color.set(outfitColor).multiplyScalar(0.72);
  const pants = createMat(THREE, "#36425e", { roughness: 0.86 });
  const skin = createMat(THREE, "#f2cdb0", { roughness: 0.62 });
  const hair = createMat(THREE, "#2c3149", { roughness: 0.55 });
  const hairLight = createMat(THREE, "#3a4160", { roughness: 0.58 });
  const eyeMat = createMat(THREE, "#23273b", { roughness: 0.22 });
  const whiteMat = createMat(THREE, "#f6f7fb", { roughness: 0.35 });
  const mouthMat = createMat(THREE, "#9c5459", { roughness: 0.5 });
  const blushMat = createMat(THREE, "#e59a92", { roughness: 0.7, transparent: true, opacity: 0.4 });
  const shoeMat = createMat(THREE, "#ece7df", { roughness: 0.78 });
  const metalMat = createMat(THREE, "#aab6cc", { roughness: 0.36, metalness: 0.5 });
  const glassMat = createMat(THREE, "#3c445e", { roughness: 0.4, metalness: 0.3 });
  const white = createMat(THREE, "#f2f4fa", { roughness: 0.68 });
  const cream = createMat(THREE, "#e9e4dc", { roughness: 0.82 });
  const isStrict = persona === "strict";
  const isBuddy = persona === "buddy";

  const root = new THREE.Group();

  // 腿：髋关节 + 膝关节，可站立也可坐下
  const buildLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, 0.82, 0);
    root.add(hip);
    capsule(THREE, hip, 0.105, 0.17, [0, -0.17, 0], pants);
    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    hip.add(knee);
    capsule(THREE, knee, 0.09, 0.15, [0, -0.16, 0], pants);
    box(THREE, knee, [0.2, 0.095, 0.3], [0, -0.36, 0.06], shoeMat);
    box(THREE, knee, [0.205, 0.03, 0.31], [0, -0.405, 0.06], createMat(THREE, "#b9c3d8", { roughness: 0.7 }), [0, 0, 0], false);
    return { hip, knee };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // 上半身（呼吸、前倾、坐姿都以髋部为轴）
  const upper = new THREE.Group();
  upper.position.set(0, 0.82, 0);
  root.add(upper);

  const torso = capsule(THREE, upper, 0.25, 0.24, [0, 0.25, 0], outfit, [0, 0, 0], [1.04, 1, 0.78]);
  // 衣服细节：温柔型开衫门襟、战友型卫衣口袋、严格型衬衫领
  if (isStrict) {
    box(THREE, upper, [0.13, 0.08, 0.06], [-0.07, 0.44, 0.18], white, [0.2, 0, 0.35]);
    box(THREE, upper, [0.13, 0.08, 0.06], [0.07, 0.44, 0.18], white, [0.2, 0, -0.35]);
    box(THREE, upper, [0.035, 0.34, 0.02], [0, 0.27, 0.215], outfitDark);
  } else if (isBuddy) {
    box(THREE, upper, [0.24, 0.11, 0.03], [0, 0.12, 0.2], outfitDark, [0.08, 0, 0], false);
    capsule(THREE, upper, 0.008, 0.12, [-0.055, 0.36, 0.2], white, [0, 0, 0], [1, 1, 1], false);
    capsule(THREE, upper, 0.008, 0.12, [0.055, 0.36, 0.2], white, [0, 0, 0], [1, 1, 1], false);
  } else {
    box(THREE, upper, [0.055, 0.36, 0.025], [0, 0.25, 0.21], cream, [0.03, 0, 0], false);
    sphere(THREE, upper, 0.03, [0.02, 0.36, 0.215], cream, [1, 1, 0.5], 8, false);
    sphere(THREE, upper, 0.03, [0.02, 0.26, 0.215], cream, [1, 1, 0.5], 8, false);
  }
  // 胸口小徽章
  cylinder(THREE, upper, 0.035, 0.035, 0.014, [-0.11, 0.34, 0.205], createMat(THREE, accent, { roughness: 0.5, emissive: accent, emissiveIntensity: 0.15 }), 14, [Math.PI / 2, 0, 0], false);

  cylinder(THREE, upper, 0.072, 0.08, 0.13, [0, 0.56, 0], skin, 12);

  // 头部
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0);
  upper.add(headGroup);
  const head = sphere(THREE, headGroup, 0.235, [0, 0.07, 0], skin, [1, 1.04, 0.95], 24);
  sphere(THREE, headGroup, 0.052, [-0.228, 0.05, 0], skin, [0.7, 1, 0.8], 10);
  sphere(THREE, headGroup, 0.052, [0.228, 0.05, 0], skin, [0.7, 1, 0.8], 10);

  // 头发：蓬松短发 + 侧分刘海 + 头顶小揪
  const hairCap = sphere(THREE, headGroup, 0.252, [0, 0.13, -0.035], hair, [1.03, 0.9, 1.0], 22);
  sphere(THREE, headGroup, 0.18, [-0.07, 0.22, 0.12], hairLight, [1.15, 0.55, 0.62], 16);
  sphere(THREE, headGroup, 0.14, [0.14, 0.2, 0.12], hair, [1.0, 0.55, 0.55], 14);
  box(THREE, headGroup, [0.045, 0.16, 0.12], [-0.225, 0.08, 0.02], hair);
  box(THREE, headGroup, [0.045, 0.14, 0.12], [0.225, 0.09, 0.02], hair);
  sphere(THREE, headGroup, 0.085, [0.1, 0.36, -0.06], hair, [1, 0.9, 1], 12);
  sphere(THREE, headGroup, 0.05, [0.18, 0.33, -0.02], hairLight, [1, 0.9, 1], 10);

  // 眉毛、眼睛、腮红、鼻子、嘴巴
  const browLeft = box(THREE, headGroup, [0.08, 0.02, 0.022], [-0.085, 0.16, 0.216], hair, [0, 0, 0.08], false);
  const browRight = box(THREE, headGroup, [0.08, 0.02, 0.022], [0.085, 0.16, 0.216], hair, [0, 0, -0.08], false);
  const eyeLeft = sphere(THREE, headGroup, 0.036, [-0.085, 0.09, 0.215], eyeMat, [0.85, 1.15, 0.45], 14, false);
  const eyeRight = sphere(THREE, headGroup, 0.036, [0.085, 0.09, 0.215], eyeMat, [0.85, 1.15, 0.45], 14, false);
  sphere(THREE, headGroup, 0.012, [-0.075, 0.105, 0.236], whiteMat, [1, 1, 0.5], 8, false);
  sphere(THREE, headGroup, 0.012, [0.095, 0.105, 0.236], whiteMat, [1, 1, 0.5], 8, false);
  sphere(THREE, headGroup, 0.045, [-0.15, 0.02, 0.19], blushMat, [1, 0.62, 0.3], 10, false);
  sphere(THREE, headGroup, 0.045, [0.15, 0.02, 0.19], blushMat, [1, 0.62, 0.3], 10, false);
  sphere(THREE, headGroup, 0.024, [0, 0.05, 0.242], createMat(THREE, "#d99c7c", { roughness: 0.65 }), [0.85, 1, 0.8], 8, false);
  const mouth = addMesh(THREE, headGroup, new THREE.CapsuleGeometry(0.03, 0.042, 4, 8), mouthMat, [0, -0.035, 0.222], [0, 0, Math.PI / 2], [1, 0.55, 0.45], false);

  // 严格型：圆框眼镜
  const glasses = new THREE.Group();
  if (isStrict) {
    for (const x of [-0.085, 0.085]) {
      addMesh(THREE, glasses, new THREE.TorusGeometry(0.06, 0.011, 6, 20), glassMat, [x, 0.09, 0.238], [0, 0, 0], [1, 0.9, 1], false);
    }
    box(THREE, glasses, [0.045, 0.012, 0.012], [0, 0.095, 0.242], glassMat, [0, 0, 0], false);
    box(THREE, glasses, [0.012, 0.012, 0.15], [-0.208, 0.09, 0.17], glassMat, [0, 0, 0], false);
    box(THREE, glasses, [0.012, 0.012, 0.15], [0.208, 0.09, 0.17], glassMat, [0, 0, 0], false);
    headGroup.add(glasses);
  }

  // 音乐活动时出现的耳机
  const headphones = new THREE.Group();
  addMesh(THREE, headphones, new THREE.TorusGeometry(0.268, 0.026, 8, 24, Math.PI), createMat(THREE, "#a9b8dc", { roughness: 0.55 }), [0, 0.12, -0.01], [0, 0, 0], [1, 1, 1], false);
  for (const side of [-1, 1]) {
    cylinder(THREE, headphones, 0.07, 0.07, 0.055, [side * 0.252, 0.1, 0], createMat(THREE, "#7d8fbe", { roughness: 0.6 }), 14, [0, 0, Math.PI / 2], false);
  }
  headphones.visible = false;
  headGroup.add(headphones);

  // 手臂：肩关节 + 肘关节
  const buildArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.32, 0.48, 0);
    shoulder.rotation.z = side * 0.1;
    upper.add(shoulder);
    capsule(THREE, shoulder, 0.075, 0.15, [0, -0.14, 0], outfit);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.29, 0);
    shoulder.add(elbow);
    capsule(THREE, elbow, 0.064, 0.14, [0, -0.11, 0], outfit);
    cylinder(THREE, elbow, 0.07, 0.07, 0.04, [0, -0.21, 0], outfitDark, 12, [0, 0, 0], false);
    const hand = sphere(THREE, elbow, 0.068, [0, -0.27, 0], skin, [0.95, 1.05, 0.9], 12);
    return { shoulder, elbow, hand };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ---- 活动道具 ----
  const props = {};
  // 笔
  props.pen = new THREE.Group();
  cylinder(THREE, props.pen, 0.014, 0.017, 0.17, [0, 0, 0], createMat(THREE, accent, { roughness: 0.5 }), 8);
  cylinder(THREE, props.pen, 0.006, 0.012, 0.035, [0, 0.1, 0], createMat(THREE, "#d7dcea", { roughness: 0.4 }), 6, [0, 0, 0], false);
  props.pen.position.set(0, -0.26, 0.03);
  props.pen.rotation.set(0.9, 0, 0.3);
  props.pen.visible = false;
  rightArm.elbow.add(props.pen);

  // 打开的书（阅读时举在面前）
  props.book = new THREE.Group();
  const pageMat = createMat(THREE, "#f5f2ec", { roughness: 0.8 });
  const coverMat = createMat(THREE, accent, { roughness: 0.72 });
  box(THREE, props.book, [0.3, 0.34, 0.025], [-0.155, 0, 0], coverMat, [0, 0.22, 0], false);
  box(THREE, props.book, [0.3, 0.34, 0.025], [0.155, 0, 0], coverMat, [0, -0.22, 0], false);
  box(THREE, props.book, [0.27, 0.31, 0.02], [-0.15, 0, 0.022], pageMat, [0, 0.22, 0], false);
  box(THREE, props.book, [0.27, 0.31, 0.02], [0.15, 0, 0.022], pageMat, [0, -0.22, 0], false);
  for (let line = 0; line < 4; line += 1) {
    box(THREE, props.book, [0.16, 0.012, 0.006], [-0.145, 0.1 - line * 0.055, 0.04], createMat(THREE, "#aab3c8", { roughness: 0.8 }), [0, 0.22, 0], false);
    box(THREE, props.book, [0.16, 0.012, 0.006], [0.145, 0.1 - line * 0.055, 0.04], createMat(THREE, "#aab3c8", { roughness: 0.8 }), [0, -0.22, 0], false);
  }
  props.book.position.set(0, 0.44, 0.34);
  props.book.rotation.set(-0.5, 0, 0);
  props.book.visible = false;
  upper.add(props.book);

  // 茶杯
  props.cup = new THREE.Group();
  cylinder(THREE, props.cup, 0.05, 0.042, 0.09, [0, 0.03, 0], white, 14);
  addMesh(THREE, props.cup, new THREE.TorusGeometry(0.032, 0.011, 6, 12), white, [0.05, 0.03, 0], [0, 0, 0], [1, 1, 1], false);
  sphere(THREE, props.cup, 0.035, [0, 0.075, 0], createMat(THREE, "#b58b6d", { roughness: 0.8 }), [1, 0.35, 1], 8, false);
  props.cup.position.set(0, -0.27, 0.04);
  props.cup.visible = false;
  rightArm.elbow.add(props.cup);

  // 游戏机
  props.console = new THREE.Group();
  box(THREE, props.console, [0.26, 0.03, 0.11], [0, 0, 0], createMat(THREE, "#39415c", { roughness: 0.55 }), [0, 0, 0], false);
  box(THREE, props.console, [0.1, 0.035, 0.115], [-0.13, 0, 0], createMat(THREE, "#6d7fb1", { roughness: 0.6 }), [0, 0, 0], false);
  box(THREE, props.console, [0.1, 0.035, 0.115], [0.13, 0, 0], createMat(THREE, "#8a94b4", { roughness: 0.6 }), [0, 0, 0], false);
  sphere(THREE, props.console, 0.018, [-0.14, 0.02, 0.02], createMat(THREE, "#e7e2da", { roughness: 0.5 }), [1, 0.6, 1], 8, false);
  sphere(THREE, props.console, 0.018, [0.14, 0.02, 0.02], createMat(THREE, "#e7e2da", { roughness: 0.5 }), [1, 0.6, 1], 8, false);
  props.console.position.set(0, 0.34, 0.33);
  props.console.rotation.set(-0.55, 0, 0);
  props.console.visible = false;
  upper.add(props.console);

  // 浇水壶
  props.can = new THREE.Group();
  cylinder(THREE, props.can, 0.075, 0.085, 0.15, [0, -0.02, 0.05], createMat(THREE, "#8ea5a2", { roughness: 0.55, metalness: 0.2 }), 12);
  cylinder(THREE, props.can, 0.02, 0.028, 0.24, [0, 0.03, 0.19], createMat(THREE, "#8ea5a2", { roughness: 0.55, metalness: 0.2 }), 8, [1.15, 0, 0], false);
  props.can.position.set(0, -0.25, 0.02);
  props.can.visible = false;
  rightArm.elbow.add(props.can);

  // 音乐符号（听歌时飘起来）
  props.notes = new THREE.Group();
  const noteMat = new THREE.MeshBasicMaterial({ color: "#eef2ff", transparent: true, opacity: 0.85, depthWrite: false });
  [-0.32, -0.16, 0.28].forEach((x, index) => {
    const note = new THREE.Group();
    note.userData.mat = noteMat;
    sphere(THREE, note, 0.03, [0, 0, 0], noteMat, [1, 0.8, 0.4], 8, false);
    box(THREE, note, [0.012, 0.11, 0.012], [0.03, 0.05, 0], noteMat, [0, 0, 0], false);
    box(THREE, note, [0.05, 0.02, 0.012], [0.05, 0.1, 0], noteMat, [0, 0, 0], false);
    note.position.set(x, 0.34 + index * 0.12, 0.12 - index * 0.03);
    props.notes.add(note);
  });
  props.notes.visible = false;
  headGroup.add(props.notes);

  // 吉他（音乐学习）
  props.guitar = new THREE.Group();
  const guitarWood = createMat(THREE, "#c79d76", { roughness: 0.62 });
  const guitarDark = createMat(THREE, "#6f5645", { roughness: 0.7 });
  sphere(THREE, props.guitar, 0.19, [-0.12, -0.06, 0], guitarWood, [0.95, 1.15, 0.3], 16, false);
  sphere(THREE, props.guitar, 0.05, [-0.1, -0.04, 0.06], guitarDark, [1, 1, 0.2], 10, false);
  box(THREE, props.guitar, [0.055, 0.58, 0.045], [0.16, 0.2, 0.01], guitarDark, [0, 0, -0.95], false);
  box(THREE, props.guitar, [0.085, 0.15, 0.05], [0.44, 0.41, 0.01], guitarDark, [0, 0, -0.95], false);
  box(THREE, props.guitar, [0.02, 0.5, 0.012], [0.15, 0.2, 0.036], whiteMat, [0, 0, -0.95], false);
  props.guitar.position.set(0, 0.28, 0.36);
  props.guitar.rotation.set(-0.15, 0, 0);
  props.guitar.visible = false;
  upper.add(props.guitar);

  // 电子琴 / 键盘（钢琴与键盘类目标）
  props.keyboard = new THREE.Group();
  box(THREE, props.keyboard, [0.88, 0.06, 0.28], [0, 0.88, 0], createMat(THREE, "#f2f2f7", { roughness: 0.5 }), [0, 0, 0], false);
  box(THREE, props.keyboard, [0.9, 0.08, 0.07], [0, 0.83, -0.15], createMat(THREE, "#4b5673", { roughness: 0.7 }), [0, 0, 0], false);
  for (let index = 0; index < 7; index += 1) {
    box(THREE, props.keyboard, [0.045, 0.022, 0.15], [-0.3 + index * 0.1, 0.918, -0.03], createMat(THREE, "#2f3548", { roughness: 0.5 }), [0, 0, 0], false);
  }
  for (const x of [-0.34, 0.34]) {
    box(THREE, props.keyboard, [0.045, 0.85, 0.045], [x, 0.425, -0.02], metalMat, [0, 0, 0], false);
  }
  box(THREE, props.keyboard, [0.72, 0.04, 0.04], [0, 0.35, -0.02], metalMat, [0, 0, 0], false);
  props.keyboard.position.set(0, 0, 0.46);
  props.keyboard.visible = false;
  root.add(props.keyboard);

  // 购物袋（逛街时提在两手）
  const makeBag = (mat) => {
    const bag = new THREE.Group();
    box(THREE, bag, [0.22, 0.27, 0.13], [0, -0.17, 0], mat, [0, 0, 0], true);
    addMesh(THREE, bag, new THREE.TorusGeometry(0.07, 0.012, 6, 12, Math.PI), mat, [0, -0.03, 0], [0, 0, 0], [1, 1, 1], false);
    box(THREE, bag, [0.06, 0.02, 0.08], [0, -0.035, 0], createMat(THREE, "#7a6f66", { roughness: 0.8 }), [0, 0, 0], false);
    return bag;
  };
  props.bagL = makeBag(createMat(THREE, "#d6c3a8", { roughness: 0.84 }));
  props.bagL.position.set(-0.05, -0.31, 0.02);
  props.bagL.visible = false;
  leftArm.elbow.add(props.bagL);
  props.bagR = makeBag(createMat(THREE, "#aebcdc", { roughness: 0.84 }));
  props.bagR.position.set(0.05, -0.31, 0.02);
  props.bagR.visible = false;
  rightArm.elbow.add(props.bagR);

  // 球拍（羽毛球 / 网球 / 乒乓球）
  props.racket = new THREE.Group();
  const gripMat = createMat(THREE, "#4a5674", { roughness: 0.7 });
  const frameMat = createMat(THREE, "#dbe1f0", { roughness: 0.4, metalness: 0.2 });
  cylinder(THREE, props.racket, 0.018, 0.02, 0.22, [0, -0.06, 0], gripMat, 8, [0, 0, 0], false);
  cylinder(THREE, props.racket, 0.012, 0.012, 0.18, [0, -0.23, 0], frameMat, 6, [0, 0, 0], false);
  addMesh(THREE, props.racket, new THREE.TorusGeometry(0.145, 0.017, 8, 22), frameMat, [0, -0.45, 0], [0, 0, 0], [0.85, 1.15, 1], false);
  box(THREE, props.racket, [0.005, 0.27, 0.005], [0, -0.45, 0], whiteMat, [0, 0, 0], false);
  box(THREE, props.racket, [0.005, 0.27, 0.005], [0, -0.45, 0], whiteMat, [0, 0, Math.PI / 2], false);
  props.racket.position.set(0, -0.27, 0.06);
  props.racket.rotation.set(-0.35, 0, 0);
  props.racket.visible = false;
  rightArm.elbow.add(props.racket);

  // 羽毛球
  props.shuttle = new THREE.Group();
  sphere(THREE, props.shuttle, 0.034, [0, 0, 0], whiteMat, [1, 1, 1], 8, false);
  addMesh(
    THREE,
    props.shuttle,
    new THREE.ConeGeometry(0.05, 0.1, 10, 1, true),
    createMat(THREE, "#e6e9f5", { roughness: 0.6, side: THREE.DoubleSide }),
    [0, 0.065, 0],
    [Math.PI, 0, 0],
    [1, 1, 1],
    false
  );
  props.shuttle.visible = false;
  root.add(props.shuttle);

  // 足球 / 篮球
  props.ball = new THREE.Group();
  const ballMat = new THREE.MeshStandardMaterial({ color: "#f1f0ee", roughness: 0.72 });
  props.ballMat = ballMat;
  sphere(THREE, props.ball, 0.11, [0, 0, 0], ballMat, [1, 1, 1], 16, true);
  const patchMat = createMat(THREE, "#3b4258", { roughness: 0.7 });
  [[0, 0.103, 0], [0.08, 0.055, 0.04], [-0.075, 0.05, 0.05], [0.02, -0.03, 0.1], [-0.04, -0.06, -0.085], [0.06, -0.05, -0.078], [0, -0.1, 0.02]].forEach(([x, y, z]) => {
    sphere(THREE, props.ball, 0.026, [x, y, z], patchMat, [1, 0.55, 1], 6, false);
  });
  props.ball.visible = false;
  root.add(props.ball);

  // 会议夹板
  props.clipboard = new THREE.Group();
  box(THREE, props.clipboard, [0.24, 0.32, 0.02], [0, 0, 0], createMat(THREE, accent, { roughness: 0.7 }), [0, 0, 0], false);
  box(THREE, props.clipboard, [0.2, 0.27, 0.012], [0, -0.005, 0.015], white, [0, 0, 0], false);
  box(THREE, props.clipboard, [0.09, 0.028, 0.02], [0, 0.15, 0.018], metalMat, [0, 0, 0], false);
  box(THREE, props.clipboard, [0.13, 0.012, 0.008], [0, 0.06, 0.023], createMat(THREE, "#9aa5bd", { roughness: 0.8 }), [0, 0, 0], false);
  box(THREE, props.clipboard, [0.11, 0.012, 0.008], [0, 0.02, 0.023], createMat(THREE, "#9aa5bd", { roughness: 0.8 }), [0, 0, 0], false);
  props.clipboard.position.set(0, -0.26, 0.06);
  props.clipboard.rotation.set(-0.35, 0, 0);
  props.clipboard.visible = false;
  leftArm.elbow.add(props.clipboard);

  // 脚下接触阴影
  addMesh(
    THREE,
    root,
    new THREE.CircleGeometry(0.36, 24),
    new THREE.MeshBasicMaterial({ color: "#151b30", transparent: true, opacity: 0.24, depthWrite: false }),
    [0, 0.014, 0.04],
    [-Math.PI / 2, 0, 0],
    [1, 1, 1],
    false
  );

  return {
    root,
    upper,
    head: headGroup,
    headMesh: head,
    torso,
    mouth,
    eyeLeft,
    eyeRight,
    browLeft,
    browRight,
    hairCap,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    glasses: isStrict ? glasses : null,
    headphones,
    props,
    phase: hashText(persona) % 10,
    blinkOffset: (hashText(`${persona}-blink`) % 40) / 10,
  };
}

/* ---------- 创建整个 3D 场景 ---------- */
function createScene(THREE, container, options = {}) {
  const width = Math.max(300, container.clientWidth || 640);
  const height = Math.max(220, container.clientHeight || 360);
  const reducedMotion = typeof window !== "undefined"
    && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (_error) {
    throw new Error("webgl-unavailable");
  }
  renderer.setPixelRatio(Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = width >= 460;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.setAttribute("aria-hidden", "true");
  container.appendChild(renderer.domElement);

  const stage = new THREE.Scene();
  stage.fog = new THREE.Fog("#d9dfee", 10.5, 18);
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
  camera.position.set(0, 1.86, 6.3);
  camera.lookAt(0, 1.0, -0.4);

  const hemi = new THREE.HemisphereLight("#f1f4fc", "#6c7088", 1.25);
  stage.add(hemi);
  const keyLight = new THREE.DirectionalLight("#f5f7ff", 1.6);
  keyLight.position.set(2.8, 5.0, 4.2);
  if (renderer.shadowMap.enabled) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -1.5;
    keyLight.shadow.bias = -0.0014;
  }
  stage.add(keyLight);
  const lampLight = new THREE.PointLight("#ffd9a8", 9, 5.2, 2);
  lampLight.position.set(-1.6, 1.42, -0.42);
  stage.add(lampLight);
  const fillLight = new THREE.PointLight("#cbd8f4", 6, 12, 2);
  fillLight.position.set(-1.8, 2.7, 2.6);
  stage.add(fillLight);
  const windowLight = new THREE.PointLight("#dbe8ff", 5, 8, 2);
  windowLight.position.set(1.65, 2.25, -2.1);
  stage.add(windowLight);

  const accentColor = options.tint?.[2] || "#384877";
  const room = buildRoom(THREE, stage, accentColor);
  const cafe = buildCafe(THREE, stage, accentColor);
  const outdoor = buildOutdoor(THREE, stage, accentColor);
  const meeting = buildMeeting(THREE, stage, accentColor);
  const sceneEnvs = { room, cafe, outdoor, meeting };
  const companions = [
    ...(cafe.companions || []),
    ...(outdoor.companions || []),
    ...(meeting.companions || []),
  ];
  let fillBase = 6;
  const avatar = createAvatar(THREE, options.tint, options.persona || "gentle");
  avatar.root.position.set(PLACES.desk.x, PLACES.desk.y, PLACES.desk.z);
  avatar.root.rotation.y = PLACES.desk.ry;
  stage.add(avatar.root);

  // 聊天时脚下的柔光圆环
  const chatRingMat = new THREE.MeshBasicMaterial({ color: options.tint?.[1] || "#8ea3d0", transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const chatRing = addMesh(THREE, stage, new THREE.RingGeometry(0.42, 0.5, 36), chatRingMat, [PLACES.chat.x, 0.022, PLACES.chat.z], [-Math.PI / 2, 0, 0], [1, 1, 1], false);

  // 漂浮微尘
  const dustGeo = new THREE.BufferGeometry();
  const dustCount = 40;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let index = 0; index < dustCount; index += 1) {
    dustPositions[index * 3] = (Math.sin(index * 12.7) * 0.5) * 6.0;
    dustPositions[index * 3 + 1] = 0.5 + ((index * 0.37) % 3.1);
    dustPositions[index * 3 + 2] = -2.0 + ((index * 0.53) % 4.4);
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({ color: "#e6edff", size: 0.028, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
  const dust = new THREE.Points(dustGeo, dustMat);
  stage.add(dust);

  const stateRef = {
    anim: "desk_write",
    place: "desk",
    scene: "room",
    prop: "",
    chatting: false,
    talking: false,
    thinking: false,
    period: "morning",
  };
  const pointer = { x: 0, y: 0 };
  const chatSmooth = { value: 0 };
  const headLook = { x: 0, y: 0 };

  const applyPeriod = (period) => {
    const palette = SKY_PALETTES[period] || SKY_PALETTES.morning;
    const sceneName = sceneEnvs[stateRef.scene] ? stateRef.scene : "room";
    const isDark = period === "evening" || period === "night";

    Object.values(sceneEnvs).forEach((env) => {
      (env.skies || []).forEach((sky) => {
        if (sky.texture && sky.canvas) {
          const ctx = sky.canvas.getContext("2d");
          buildSkyTexture(ctx, sky.canvas, palette);
          sky.texture.needsUpdate = true;
        } else if (sky.material) {
          sky.material.color.set(palette.top);
        }
      });
      if (env.sun) {
        if (env.sunMode === "absolute") {
          env.sun.position.x = palette.skyX;
          env.sun.position.y = palette.skyY;
        } else if (env.sunBase) {
          env.sun.position.x = env.sunBase.x + (palette.skyX - 2.18) * (env.sunDriftX ?? 0.5);
          env.sun.position.y = env.sunBase.y + (palette.skyY - 2.46) * (env.sunDriftY ?? 0.4);
        }
        if (env.sunMat) env.sunMat.color.set(palette.celestial);
      }
      const cloudFactor = env.cloudBaseOpacity ?? 1;
      env.clouds?.forEach((cloud, index) => {
        cloud.material.opacity = palette.clouds * cloudFactor * (index === 0 ? 1 : index === 1 ? 0.86 : 0.7);
      });
      if (env.starMat) env.starMat.opacity = palette.stars * (env.starScale ?? 1);
      (env.cityLightMats || []).forEach((mat) => {
        mat.opacity = (mat.userData?.min ?? 0.1) + palette.city * (mat.userData?.scale ?? 0.85);
      });
      (env.periodLights || []).forEach(({ light, day, night }) => {
        light.intensity = isDark ? night : day;
      });
    });

    const sceneLight = SCENE_LIGHT[sceneName] || SCENE_LIGHT.room;
    keyLight.intensity = palette.light * 1.55 * sceneLight.key;
    hemi.intensity = palette.ambient * 1.18 * sceneLight.hemi;
    windowLight.intensity = palette.light * 4.4;
    windowLight.visible = sceneName === "room";
    lampLight.intensity = 3 + palette.lamp * 13;
    lampLight.visible = sceneName === "room";
    if (room.lampBulbMat) room.lampBulbMat.emissiveIntensity = 0.5 + palette.lamp * 1.6;
    fillBase = sceneLight.fill;
    fillLight.intensity = fillBase;
    if (sceneName === "outdoor") {
      stage.fog.color.set(isDark ? "#2b3452" : palette.bottom);
      stage.fog.near = 14;
      stage.fog.far = 27;
    } else {
      stage.fog.color.set(isDark ? "#4a5474" : "#d9dfee");
      stage.fog.near = isDark ? 9.5 : 10.5;
      stage.fog.far = isDark ? 17 : 18;
    }
  };

  const applySceneVisibility = (sceneName) => {
    const active = sceneEnvs[sceneName] ? sceneName : "room";
    Object.entries(sceneEnvs).forEach(([key, env]) => {
      if (env.group) env.group.visible = key === active;
    });
  };
  let snapAvatar = false;

  const api = {
    setState(next = {}) {
      if (Object.prototype.hasOwnProperty.call(next, "anim")) stateRef.anim = next.anim || "desk_write";
      if (Object.prototype.hasOwnProperty.call(next, "place")) stateRef.place = next.place || "desk";
      if (Object.prototype.hasOwnProperty.call(next, "prop")) stateRef.prop = next.prop || "";
      if (Object.prototype.hasOwnProperty.call(next, "chatting")) stateRef.chatting = next.chatting === true;
      if (Object.prototype.hasOwnProperty.call(next, "talking")) stateRef.talking = next.talking === true;
      if (Object.prototype.hasOwnProperty.call(next, "thinking")) stateRef.thinking = next.thinking === true;
      if (Object.prototype.hasOwnProperty.call(next, "period")) {
        stateRef.period = next.period || "morning";
        applyPeriod(stateRef.period);
      }
      if (Object.prototype.hasOwnProperty.call(next, "scene")) {
        const nextScene = sceneEnvs[next.scene] ? next.scene : "room";
        if (nextScene !== stateRef.scene) {
          stateRef.scene = nextScene;
          snapAvatar = true;
          applySceneVisibility(nextScene);
          applyPeriod(stateRef.period);
        }
      }
    },
  };
  applySceneVisibility(stateRef.scene);
  applyPeriod(stateRef.period);

  const clock = { last: performance.now() };
  let rafId = 0;
  const target = {
    x: PLACES.desk.x, z: PLACES.desk.z, ry: PLACES.desk.ry, y: PLACES.desk.y, seated: true,
    lean: 0, bodyZ: 0, headX: 0.28, headY: 0, headZ: 0,
    armL: { z: -0.05, x: -0.95, fore: -0.7 },
    armR: { z: 0.05, x: -0.95, fore: -0.7 },
    eyesClosed: false, eyesHalf: false,
    legMode: null,
    show: {
      pen: true, book: false, cup: false, headphones: false, console: false, can: false, notes: false,
      guitar: false, keyboard: false, bagL: false, bagR: false, racket: false, shuttle: false, ball: false, clipboard: false,
    },
  };

  const lerp = (from, to, rate) => from + (to - from) * rate;

  const computeTarget = (t) => {
    const st = stateRef;
    const blinkPause = reducedMotion ? 0.25 : 1;
    const breathe = Math.sin(t * 1.6 + avatar.phase) * 0.006 * blinkPause;

    // 默认姿势
    target.lean = 0;
    target.bodyZ = 0;
    target.eyesClosed = false;
    target.eyesHalf = false;
    target.legMode = null;
    Object.keys(target.show).forEach((key) => { target.show[key] = false; });
    target.armL = { z: -0.1, x: 0, fore: -0.12 };
    target.armR = { z: 0.1, x: 0, fore: -0.12 };
    target.headX = 0.02;
    target.headY = 0;
    target.headZ = 0;

    if (st.chatting) {
      // 用户叫住搭子：立刻停下手里的活动，走到用户面前，面对镜头交流（无论在哪个场景）。
      const chatSpot = CHAT_SPOTS[st.scene] || "chat";
      const place = PLACES[chatSpot] || PLACES.chat;
      target.x = place.x;
      target.z = place.z;
      target.ry = place.ry;
      target.y = place.y;
      target.seated = false;
      if (st.thinking) {
        target.armR = { z: -0.3, x: -0.78, fore: -1.9 };
        target.armL = { z: -0.12, x: -0.3, fore: -0.5 };
        target.headX = 0.04;
        target.headY = 0.1;
        target.headZ = 0.09 + Math.sin(t * 1.2) * 0.02;
      } else if (st.talking) {
        const wave = Math.sin(t * 5.6);
        target.armR = { z: 1.12 + wave * 0.15, x: -0.28, fore: -0.88 + Math.sin(t * 5.6 + 1) * 0.16 };
        target.armL = { z: -0.2, x: -0.16, fore: -0.58 };
        target.headX = 0.02 + Math.sin(t * 2.3) * 0.025;
        target.headY = Math.sin(t * 1.6) * 0.05;
        target.headZ = Math.sin(t * 1.9) * 0.03;
      } else {
        target.armL = { z: -0.15, x: -0.34, fore: -0.86 };
        target.armR = { z: 0.15, x: -0.34, fore: -0.86 };
        target.headX = 0.03 + Math.sin(t * 1.9) * 0.035;
        target.headY = Math.sin(t * 0.7) * 0.04;
        target.headZ = Math.sin(t * 0.95) * 0.025;
      }
      // 聊天时也轻微跟随指针，像在认真看你
      target.headY += pointer.x * 0.1;
      target.headX += pointer.y * 0.04;
      return;
    }

    const anim = stateRef.anim;
    const animPlace = ANIM_PLACES[anim] || "desk";
    const placeName = PLACES[stateRef.place] ? stateRef.place : animPlace;
    const place = PLACES[placeName] || PLACES[animPlace] || PLACES.desk;
    target.x = place.x;
    target.z = place.z;
    target.ry = place.ry;
    target.y = place.y;
    target.seated = place.seated;

    switch (anim) {
      case "desk_write":
        target.headX = 0.3 + Math.sin(t * 1.4) * 0.02;
        target.headY = Math.sin(t * 0.6) * 0.06;
        target.headZ = Math.sin(t * 0.85) * 0.02;
        target.armL = { z: -0.06, x: -0.95, fore: -0.7 };
        target.armR = { z: 0.06, x: -0.9 + Math.sin(t * 6.2) * 0.035, fore: -0.86 + Math.sin(t * 10.5) * 0.06 };
        target.show.pen = true;
        break;
      case "desk_read":
        target.headX = 0.23 + Math.sin(t * 0.8) * 0.02;
        target.headY = Math.sin(t * 0.5) * 0.055;
        target.headZ = Math.sin(t * 0.6) * 0.02;
        target.armL = { z: 0.16, x: -0.95, fore: -1.34 };
        target.armR = { z: -0.16, x: -0.95, fore: -1.34 };
        target.show.book = true;
        break;
      case "desk_think":
        target.headX = 0.07 + Math.sin(t * 0.7) * 0.045;
        target.headY = 0.1 + Math.sin(t * 0.5) * 0.05;
        target.headZ = 0.09 + Math.sin(t * 0.8) * 0.03;
        target.armR = { z: -0.3, x: -0.8, fore: -1.86 };
        target.armL = { z: -0.08, x: -0.55, fore: -0.74 };
        break;
      case "tea": {
        const sip = Math.max(0, Math.sin(t * 0.55) - 0.45) / 0.55;
        target.headX = 0.02 - sip * 0.06;
        target.headY = Math.sin(t * 0.45) * 0.07;
        target.armL = { z: -0.06, x: -0.44, fore: -0.9 };
        target.armR = { z: 0.1, x: -0.72 - sip * 0.42, fore: -1.34 - sip * 0.72 };
        target.show.cup = true;
        break;
      }
      case "music":
        target.headX = 0.02 + Math.sin(t * 5.1) * 0.055;
        target.headY = Math.sin(t * 2.55) * 0.075;
        target.headZ = Math.sin(t * 1.3) * 0.04;
        target.bodyZ = Math.sin(t * 1.3) * 0.03;
        target.eyesClosed = true;
        target.armL = { z: -0.07, x: -0.42, fore: -0.95 + Math.sin(t * 2.55) * 0.05 };
        target.armR = { z: 0.07, x: -0.42, fore: -0.95 - Math.sin(t * 2.55) * 0.05 };
        target.show.headphones = true;
        target.show.notes = true;
        break;
      case "game": {
        const bounce = Math.max(0, Math.sin(t * 2.2)) * 0.02;
        target.headX = 0.16 + bounce * 2;
        target.headY = Math.sin(t * 0.7) * 0.06;
        target.headZ = Math.sin(t * 0.9) * 0.035;
        target.armL = { z: 0.2, x: -0.86, fore: -1.24 + Math.sin(t * 9) * 0.05 };
        target.armR = { z: -0.2, x: -0.86, fore: -1.24 - Math.sin(t * 9) * 0.05 };
        target.show.console = true;
        break;
      }
      case "nap":
        target.lean = -0.42;
        target.headX = -0.16;
        target.headZ = 0.14 + Math.sin(t * 0.8) * 0.02;
        target.headY = 0.05;
        target.eyesClosed = true;
        target.armL = { z: -0.26, x: 0.15, fore: -0.5 };
        target.armR = { z: 0.26, x: 0.15, fore: -0.5 };
        break;
      case "stretch": {
        const sway = Math.sin(t * 1.35);
        target.armL = { z: -2.5 + sway * 0.12, x: 0.06, fore: -0.25 };
        target.armR = { z: 2.5 - sway * 0.12, x: 0.06, fore: -0.25 };
        target.bodyZ = sway * 0.055;
        target.headX = -0.12 + sway * 0.03;
        target.headZ = sway * 0.05;
        break;
      }
      case "plant":
        target.headX = 0.19;
        target.headY = 0.22 + Math.sin(t * 0.7) * 0.04;
        target.headZ = 0.04;
        target.armL = { z: -0.12, x: -0.12, fore: -0.22 };
        target.armR = { z: 0.1, x: -0.86 + Math.sin(t * 1.1) * 0.05, fore: -0.46 + Math.sin(t * 1.1) * 0.08 };
        target.show.can = true;
        break;
      case "window":
        target.headY = 0.52 + Math.sin(t * 0.5) * 0.05;
        target.headX = -0.05 + Math.sin(t * 0.6) * 0.02;
        target.bodyZ = Math.sin(t * 0.55) * 0.02;
        target.armL = { z: -0.28, x: 0.26, fore: -0.3 };
        target.armR = { z: 0.28, x: 0.26, fore: -0.3 };
        break;
      case "social": {
        // 咖啡店和朋友小聚：边喝边聊，偶尔端杯抿一口
        const sip = Math.max(0, Math.sin(t * 0.5) - 0.72) / 0.28;
        const talk = 0.5 + Math.sin(t * 1.6) * 0.5;
        target.headX = 0.02;
        target.headY = 0.3 + Math.sin(t * 1.1) * 0.06;
        target.headZ = Math.sin(t * 1.4) * 0.03;
        target.armL = { z: -0.08, x: -0.66, fore: -0.72 };
        target.armR = { z: 0.1 + talk * 0.1, x: -0.72 - sip * 0.36, fore: -1.05 - sip * 0.72 + Math.sin(t * 2.4) * 0.08 };
        target.show.cup = true;
        break;
      }
      case "chat": {
        // 户外和朋友聊天：面向朋友，边说边比划
        target.headX = 0.02;
        target.headY = 0.32 + Math.sin(t * 0.9) * 0.06;
        target.headZ = Math.sin(t * 1.3) * 0.03;
        target.bodyZ = Math.sin(t * 0.8) * 0.025;
        target.armL = { z: -0.16, x: -0.2, fore: -0.4 };
        target.armR = { z: 0.36 + Math.sin(t * 1.5) * 0.2, x: -0.55 + Math.sin(t * 1.2) * 0.15, fore: -0.85 + Math.sin(t * 2.0) * 0.15 };
        break;
      }
      case "shopping": {
        // 提着购物袋逛街：左右看看，偶尔抬一下手里的袋子
        const lift = Math.max(0, Math.sin(t * 0.8) - 0.7) / 0.3;
        target.headX = 0.02 + Math.sin(t * 1.1) * 0.03;
        target.headY = Math.sin(t * 0.7) * 0.28;
        target.headZ = Math.sin(t * 0.9) * 0.03;
        target.bodyZ = Math.sin(t * 1.2) * 0.04;
        target.armL = { z: -0.26, x: -0.12 + Math.sin(t * 2.1) * 0.05, fore: -0.16 };
        target.armR = { z: 0.26, x: -0.12 - Math.sin(t * 2.1) * 0.05 - lift * 0.45, fore: -0.16 - lift * 0.75 };
        target.show.bagL = true;
        target.show.bagR = true;
        break;
      }
      case "sports": {
        const prop = stateRef.prop || "training";
        target.legMode = prop === "football" ? "kick" : "sport";
        if (prop === "badminton") {
          const swing = Math.sin(t * 2.6);
          target.headX = -0.04;
          target.headY = 0.2 * swing;
          target.bodyZ = swing * 0.05;
          target.armR = { z: 1.15 + swing * 0.95, x: -0.35 + swing * 0.25, fore: -0.72 + swing * 0.35 };
          target.armL = { z: -0.55, x: -0.2, fore: -0.35 };
          target.show.racket = true;
          target.show.shuttle = true;
        } else if (prop === "basketball") {
          const dribble = Math.sin(t * 3.4);
          target.headX = 0.12;
          target.headY = Math.sin(t * 0.8) * 0.05;
          target.armR = { z: 0.2, x: -0.55 + dribble * 0.22, fore: -0.9 + Math.abs(dribble) * 0.2 };
          target.armL = { z: -0.22, x: -0.3, fore: -0.5 };
          target.show.ball = true;
        } else if (prop === "football") {
          const swing = Math.sin(t * 3);
          target.headX = 0.16;
          target.headY = Math.sin(t * 1.2) * 0.05;
          target.bodyZ = swing * 0.04;
          target.armL = { z: -0.28, x: swing * 0.35, fore: -0.3 };
          target.armR = { z: 0.28, x: -swing * 0.35, fore: -0.3 };
          target.show.ball = true;
        } else {
          const bounce = Math.sin(t * 2.1);
          target.headX = -0.03;
          target.headY = Math.sin(t * 0.9) * 0.05;
          target.armL = { z: -0.5 + bounce * 0.15, x: -0.5, fore: -0.9 };
          target.armR = { z: 0.5 - bounce * 0.15, x: -0.5, fore: -0.9 };
        }
        break;
      }
      case "meeting":
        // 会议汇报：一手拿着夹板，一手指向白板/同事，目光在两者之间切换
        target.headX = 0.02;
        target.headY = 0.12 + Math.sin(t * 1.05) * 0.16;
        target.headZ = Math.sin(t * 0.9) * 0.02;
        target.armL = { z: 0.15, x: -0.55, fore: -1.45 };
        target.armR = { z: 0.5 + Math.sin(t * 1.4) * 0.16, x: -0.92 + Math.sin(t * 1.1) * 0.18, fore: -0.35 - Math.max(0, Math.sin(t * 1.1)) * 0.25 };
        target.show.clipboard = true;
        break;
      case "music_practice": {
        // 练习乐器：吉他（默认）或键盘
        const instrument = stateRef.prop || "guitar";
        if (instrument === "keys") {
          target.headX = 0.2 + Math.sin(t * 1.4) * 0.03;
          target.headY = Math.sin(t * 0.9) * 0.1;
          target.headZ = Math.sin(t * 1.4) * 0.06;
          target.bodyZ = Math.sin(t * 1.3) * 0.025;
          target.armL = { z: 0.16, x: -0.85, fore: -0.95 + Math.sin(t * 7) * 0.06 };
          target.armR = { z: -0.16, x: -0.85, fore: -0.95 + Math.sin(t * 7 + 1.2) * 0.06 };
          target.show.keyboard = true;
        } else {
          target.headX = 0.12 + Math.sin(t * 1.6) * 0.04;
          target.headY = Math.sin(t * 0.8) * 0.08;
          target.headZ = Math.sin(t * 1.2) * 0.05;
          target.bodyZ = Math.sin(t * 1.6) * 0.025;
          target.armR = { z: -0.32, x: -0.72, fore: -1.02 };
          target.armL = { z: 0.26, x: -0.78, fore: -1.02 + Math.sin(t * 8) * 0.12 };
          target.show.guitar = true;
        }
        break;
      }
      default:
        target.armL = { z: -0.12, x: -0.1, fore: -0.2 };
        target.armR = { z: 0.12, x: -0.1, fore: -0.2 };
        break;
    }
    // 呼吸
    target.lean += breathe * 0.15;
    // 非专注活动时，脑袋会轻轻跟着鼠标/手指看一点
    if (!reducedMotion && !["nap", "window", "social", "chat", "meeting", "sports", "shopping"].includes(anim)) {
      target.headY += pointer.x * 0.18;
      target.headX += pointer.y * 0.05;
    }
  };

  const animate = (now) => {
    rafId = requestAnimationFrame(animate);
    if (typeof document !== "undefined" && document.hidden) return;
    const t = now / 1000;
    const dt = Math.min(0.05, (now - clock.last) / 1000 || 0.016);
    clock.last = now;
    const motion = reducedMotion ? 0.25 : 1;

    computeTarget(t);

    // 位移：自己走去该待的地方
    const root = avatar.root;
    if (snapAvatar) {
      root.position.set(target.x, target.y, target.z);
      root.rotation.y = target.ry;
      snapAvatar = false;
    }
    const posLerp = Math.min(1, dt * 2.8);
    root.position.x = lerp(root.position.x, target.x, posLerp);
    root.position.z = lerp(root.position.z, target.z, posLerp);
    root.position.y = lerp(root.position.y, target.y, Math.min(1, dt * 3.4));
    let ryDelta = target.ry - root.rotation.y;
    while (ryDelta > Math.PI) ryDelta -= Math.PI * 2;
    while (ryDelta < -Math.PI) ryDelta += Math.PI * 2;
    root.rotation.y += ryDelta * Math.min(1, dt * 3.6);

    const moving = Math.hypot(target.x - root.position.x, target.z - root.position.z) > 0.06;
    const walkBob = moving && !target.seated ? Math.abs(Math.sin(t * 7.5)) * 0.035 * motion : 0;
    const breatheY = Math.sin(t * 1.6 + avatar.phase) * 0.006 * motion;
    avatar.upper.position.y = 0.82 + breatheY + walkBob;
    avatar.upper.rotation.x = lerp(avatar.upper.rotation.x, target.lean, Math.min(1, dt * 4));
    avatar.upper.rotation.z = lerp(avatar.upper.rotation.z, target.bodyZ, Math.min(1, dt * 5));

    // 腿：坐下/站立/走路/踢球/运动站姿
    const legLerp = Math.min(1, dt * 7);
    let hipL;
    let hipR;
    let kneeL;
    let kneeR;
    if (target.legMode === "kick") {
      const kick = Math.sin(t * 3.2);
      const leftKick = Math.max(0, kick);
      const rightKick = Math.max(0, -kick);
      hipL = -leftKick * 0.72;
      hipR = -rightKick * 0.72;
      kneeL = leftKick * 0.55;
      kneeR = rightKick * 0.55;
    } else if (target.legMode === "sport") {
      const stance = Math.sin(t * 2.6) * 0.06 * motion;
      hipL = -0.14 + stance;
      hipR = 0.1 - stance;
      kneeL = 0.22;
      kneeR = 0.14;
    } else if (target.seated) {
      hipL = -1.32;
      hipR = -1.4;
      kneeL = 1.32;
      kneeR = 1.24;
    } else if (moving) {
      const stride = Math.sin(t * 7.5) * 0.32 * motion;
      hipL = stride;
      hipR = -stride;
      kneeL = Math.max(0, stride) * 1.1;
      kneeR = Math.max(0, -stride) * 1.1;
    } else {
      hipL = 0;
      hipR = 0;
      kneeL = 0.03;
      kneeR = 0.03;
    }
    avatar.leftLeg.hip.rotation.x = lerp(avatar.leftLeg.hip.rotation.x, hipL, legLerp);
    avatar.rightLeg.hip.rotation.x = lerp(avatar.rightLeg.hip.rotation.x, hipR, legLerp);
    avatar.leftLeg.knee.rotation.x = lerp(avatar.leftLeg.knee.rotation.x, kneeL, legLerp);
    avatar.rightLeg.knee.rotation.x = lerp(avatar.rightLeg.knee.rotation.x, kneeR, legLerp);

    // 头：转向目标 + 眨眼
    const headLerp = Math.min(1, dt * 5.5);
    headLook.x = lerp(headLook.x, target.headX, headLerp);
    headLook.y = lerp(headLook.y, target.headY, headLerp);
    avatar.head.rotation.x = headLook.x;
    avatar.head.rotation.y = headLook.y;
    avatar.head.rotation.z = lerp(avatar.head.rotation.z, target.headZ, headLerp);

    const blinkCycle = (t + avatar.blinkOffset) % 4.6;
    const blink = blinkCycle > 4.42 ? 0.12 : 1;
    if (target.eyesClosed) {
      avatar.eyeLeft.scale.y = lerp(avatar.eyeLeft.scale.y, 0.12, Math.min(1, dt * 9));
      avatar.eyeRight.scale.y = lerp(avatar.eyeRight.scale.y, 0.12, Math.min(1, dt * 9));
    } else if (target.eyesHalf) {
      avatar.eyeLeft.scale.y = lerp(avatar.eyeLeft.scale.y, 0.5, Math.min(1, dt * 8));
      avatar.eyeRight.scale.y = lerp(avatar.eyeRight.scale.y, 0.5, Math.min(1, dt * 8));
    } else {
      avatar.eyeLeft.scale.y = 1.15 * blink;
      avatar.eyeRight.scale.y = 1.15 * blink;
    }

    // 眉毛：聊天时更生动
    const chatting = stateRef.chatting;
    const browTilt = chatting && stateRef.talking ? 0.04 + Math.abs(Math.sin(t * 3.2)) * 0.06 : 0;
    avatar.browLeft.position.y = 0.16 + (chatting && stateRef.talking ? 0.012 : 0);
    avatar.browRight.position.y = avatar.browLeft.position.y;
    avatar.browLeft.rotation.z = 0.08 + browTilt;
    avatar.browRight.rotation.z = -0.08 - browTilt;

    // 嘴巴：说话开合 / 倾听微笑 / 思考抿嘴
    if (chatting && stateRef.talking) {
      const open = 0.55 + Math.abs(Math.sin(t * 11.5)) * 1.0;
      avatar.mouth.scale.x = 1 + Math.sin(t * 6.4) * 0.12;
      avatar.mouth.scale.y = open;
      avatar.mouth.position.y = -0.038;
    } else if (chatting && stateRef.thinking) {
      avatar.mouth.scale.x = lerp(avatar.mouth.scale.x, 0.8, Math.min(1, dt * 8));
      avatar.mouth.scale.y = lerp(avatar.mouth.scale.y, 0.5, Math.min(1, dt * 8));
      avatar.mouth.position.y = -0.035;
    } else if (chatting) {
      avatar.mouth.scale.x = lerp(avatar.mouth.scale.x, 1.3, Math.min(1, dt * 8));
      avatar.mouth.scale.y = lerp(avatar.mouth.scale.y, 0.66, Math.min(1, dt * 8));
      avatar.mouth.position.y = -0.03;
    } else if (target.show.cup || target.show.pen || target.show.book) {
      avatar.mouth.scale.x = lerp(avatar.mouth.scale.x, 1, Math.min(1, dt * 8));
      avatar.mouth.scale.y = lerp(avatar.mouth.scale.y, 0.55, Math.min(1, dt * 8));
      avatar.mouth.position.y = -0.035;
    } else {
      avatar.mouth.scale.x = lerp(avatar.mouth.scale.x, 1.08, Math.min(1, dt * 8));
      avatar.mouth.scale.y = lerp(avatar.mouth.scale.y, 0.62, Math.min(1, dt * 8));
      avatar.mouth.position.y = -0.033;
    }

    // 手臂
    const armLerp = Math.min(1, dt * 7.5);
    const armSwing = moving && !target.seated ? Math.sin(t * 7.5) * 0.3 * motion : 0;
    avatar.leftArm.shoulder.rotation.z = lerp(avatar.leftArm.shoulder.rotation.z, target.armL.z + armSwing * -0.3, armLerp);
    avatar.rightArm.shoulder.rotation.z = lerp(avatar.rightArm.shoulder.rotation.z, target.armR.z + armSwing * 0.3, armLerp);
    avatar.leftArm.shoulder.rotation.x = lerp(avatar.leftArm.shoulder.rotation.x, target.armL.x + armSwing, armLerp);
    avatar.rightArm.shoulder.rotation.x = lerp(avatar.rightArm.shoulder.rotation.x, target.armR.x - armSwing, armLerp);
    avatar.leftArm.elbow.rotation.x = lerp(avatar.leftArm.elbow.rotation.x, target.armL.fore, armLerp);
    avatar.rightArm.elbow.rotation.x = lerp(avatar.rightArm.elbow.rotation.x, target.armR.fore, armLerp);

    // 道具显隐与细微动效
    avatar.props.pen.visible = target.show.pen;
    avatar.props.book.visible = target.show.book;
    avatar.props.cup.visible = target.show.cup;
    avatar.props.console.visible = target.show.console;
    avatar.props.can.visible = target.show.can;
    avatar.headphones.visible = target.show.headphones;
    avatar.props.notes.visible = target.show.notes;
    avatar.props.guitar.visible = target.show.guitar;
    avatar.props.keyboard.visible = target.show.keyboard;
    avatar.props.bagL.visible = target.show.bagL;
    avatar.props.bagR.visible = target.show.bagR;
    avatar.props.racket.visible = target.show.racket;
    avatar.props.shuttle.visible = target.show.shuttle;
    avatar.props.ball.visible = target.show.ball;
    avatar.props.clipboard.visible = target.show.clipboard;
    if (target.show.book) {
      avatar.props.book.rotation.z = Math.sin(t * 0.7) * 0.025;
      avatar.props.book.position.y = 0.44 + Math.sin(t * 1.6 + avatar.phase) * 0.006;
    }
    if (target.show.notes) {
      avatar.props.notes.children.forEach((note, index) => {
        note.position.y = 0.34 + index * 0.13 + Math.sin(t * 1.8 + index * 1.4) * 0.04;
        note.position.x = [-0.32, -0.16, 0.28][index] + Math.sin(t * 1.1 + index) * 0.03;
        note.rotation.z = Math.sin(t * 1.6 + index) * 0.16;
        note.userData.mat.opacity = 0.6 + Math.sin(t * 2 + index) * 0.2;
        note.visible = true;
      });
    }
    if (target.show.bagL) avatar.props.bagL.rotation.z = Math.sin(t * 2.1) * 0.08;
    if (target.show.bagR) avatar.props.bagR.rotation.z = Math.sin(t * 2.1 + 0.6) * 0.08;
    if (target.show.shuttle) {
      avatar.props.shuttle.position.set(0.44 + Math.sin(t * 2.6) * 0.16, 1.02 + Math.abs(Math.sin(t * 2.6 + 0.6)) * 0.78, 0.4);
      avatar.props.shuttle.rotation.z = Math.sin(t * 2.6) * 0.7;
    }
    if (target.show.ball) {
      const isBasketball = stateRef.prop === "basketball";
      avatar.props.ballMat.color.set(isBasketball ? "#e29056" : "#f1f0ee");
      if (isBasketball) {
        const bounce = Math.abs(Math.sin(t * 3.4));
        avatar.props.ball.position.set(0.42, 0.15 + bounce * 0.7, 0.38);
        avatar.props.ball.scale.setScalar(1.18);
        avatar.props.ball.rotation.x = t * 1.6;
      } else {
        const roll = Math.sin(t * 1.6);
        avatar.props.ball.position.set(roll * 0.15, 0.11 + Math.abs(Math.sin(t * 3.2)) * 0.05, 0.5 + roll * 0.1);
        avatar.props.ball.scale.setScalar(1);
        avatar.props.ball.rotation.x = roll * 2.4;
      }
    }
    avatar.glasses && (avatar.glasses.visible = true);

    // 不同场景里的伙伴与球网显隐
    const activeScene = sceneEnvs[stateRef.scene] ? stateRef.scene : "room";
    const activeAnim = stateRef.anim;
    if (outdoor.sportsNet) outdoor.sportsNet.visible = activeScene === "outdoor" && activeAnim === "sports";
    if (outdoor.friendA) outdoor.friendA.visible = activeScene === "outdoor" && (activeAnim === "chat" || activeAnim === "sports");
    if (outdoor.friendB) outdoor.friendB.visible = activeScene === "outdoor" && activeAnim === "chat";
    companions.forEach((companion, index) => {
      if (!companion.root.visible) return;
      const phase = companion.phase + index * 1.7;
      if (companion.head) {
        companion.head.rotation.x = (companion.baseHeadX ?? 0) + Math.sin(t * 1.3 + phase) * 0.035 * motion;
        companion.head.rotation.y = (companion.baseHeadY ?? 0) + Math.sin(t * 0.6 + phase * 1.3) * 0.1 * motion;
      }
      if (companion.armR) {
        companion.armR.rotation.x = (companion.baseArmX ?? -0.3) + Math.sin(t * 1.05 + phase) * 0.07 * motion;
      }
      companion.root.position.y = (companion.baseY ?? 0) + Math.sin(t * 1.5 + phase) * 0.007 * motion;
    });

    // 聊天光环
    chatSmooth.value = lerp(chatSmooth.value, chatting ? 1 : 0, Math.min(1, dt * 3));
    chatRingMat.opacity = chatSmooth.value * (0.34 + Math.sin(t * 2.4) * 0.1);
    chatRing.scale.setScalar(1 + chatSmooth.value * 0.04 * Math.sin(t * 2.4));
    chatRing.visible = chatSmooth.value > 0.01;
    if (chatting) {
      chatRing.position.x = target.x;
      chatRing.position.z = target.z;
    }

    // 环境微动：串灯、微尘、窗外云
    if (room.bulbs?.length) {
      room.bulbs.forEach((bulb, index) => {
        bulb.position.y = (bulb.userData.baseY ?? 3.3) + Math.sin(t * 1.8 + index * 1.7) * 0.016 * motion;
        const flicker = 0.86 + Math.sin(t * 3.1 + index * 2.3) * 0.12;
        bulb.scale.set(1, flicker, 1);
      });
    }
    room.clouds?.forEach((cloud, index) => {
      cloud.position.x += Math.sin(t * 0.12 + index) * 0.0009 * motion;
    });
    dust.rotation.y = t * 0.015 * motion;
    dust.position.y = Math.sin(t * 0.5) * 0.06 * motion;
    fillLight.intensity = fillBase + Math.sin(t * 1.1) * 0.7 * (fillBase / 6);

    // 相机：轻微呼吸感；聊天时温柔推近；窄屏自动拉远避免裁掉房间两侧
    const focus = chatSmooth.value;
    const baseZ = 6.3 + Math.max(0, 1.38 - (camera.aspect || 1)) * 3;
    if (!reducedMotion) {
      const camX = pointer.x * 0.28 * (1 - focus);
      const camY = 1.86 - focus * 0.16 + Math.sin(t * 0.34) * 0.026 - pointer.y * 0.05;
      const camZ = baseZ - focus * 0.62;
      camera.position.x = lerp(camera.position.x, camX, Math.min(1, dt * 2));
      camera.position.y = lerp(camera.position.y, camY, Math.min(1, dt * 2));
      camera.position.z = lerp(camera.position.z, camZ, Math.min(1, dt * 2));
      camera.lookAt(0, 1.0 + focus * 0.18, -0.4 + focus * 0.18);
    } else {
      camera.position.set(0, 1.86, baseZ);
      camera.lookAt(0, 1.0, -0.4);
    }

    renderer.render(stage, camera);
  };
  rafId = requestAnimationFrame(animate);

  const handleResize = () => {
    const nextWidth = Math.max(240, container.clientWidth || width);
    const nextHeight = Math.max(180, container.clientHeight || height);
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(nextWidth, nextHeight);
  };
  let resizeObserver = null;
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
  } else if (typeof window !== "undefined") {
    window.addEventListener("resize", handleResize);
  }

  const onPointerMove = (event) => {
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointer.x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
    pointer.y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
  };
  const onPointerLeave = () => {
    pointer.x = 0;
    pointer.y = 0;
  };
  if (!reducedMotion) {
    container.addEventListener("pointermove", onPointerMove, { passive: true });
    container.addEventListener("pointerleave", onPointerLeave, { passive: true });
  }

  const dispose = () => {
    cancelAnimationFrame(rafId);
    resizeObserver?.disconnect();
    if (typeof window !== "undefined") window.removeEventListener("resize", handleResize);
    container.removeEventListener("pointermove", onPointerMove);
    container.removeEventListener("pointerleave", onPointerLeave);
    stage.traverse((object) => {
      if (object.geometry) object.geometry.dispose?.();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          material?.map?.dispose?.();
          material?.dispose?.();
        });
      }
    });
    try {
      renderer.dispose();
      renderer.domElement?.remove?.();
    } catch (_error) {
      // ignore cleanup errors
    }
  };

  return { api, dispose };
}

/* ---------- CSS 降级小屋 ---------- */
function CssSceneFallback({ block, chatting, talking, thinking, period, persona }) {
  const palette = SKY_PALETTES[period] || SKY_PALETTES.morning;
  const place = block?.place || "desk";
  const locationClass = chatting
    ? "is-center is-tall"
    : place === "desk"
      ? "is-left"
      : place === "sofa"
        ? "is-right"
        : "is-center is-tall";
  return (
    <div
      className={cn("study-scene-css", (period === "evening" || period === "night") && "is-evening", period === "night" && "is-night")}
      aria-hidden="true"
      style={{ "--sky-top": palette.top, "--sky-bottom": palette.bottom, "--sun": palette.celestial }}
    >
      <div className="study-css-wall" />
      <div className="study-css-window">
        <div className="study-css-sun" />
      </div>
      <div className="study-css-floor" />
      <div className="study-css-rug" />
      <div className="study-css-desk" />
      <div className="study-css-lamp" />
      <div className="study-css-sofa" />
      <div className="study-css-plant" />
      <div
        className={cn(
          "study-css-avatar",
          locationClass,
          talking && "is-talking",
          thinking && "is-thinking"
        )}
      >
        <div className="study-css-head">
          <div className="study-css-hair" />
          <div className="study-css-eyes"><span /><span /></div>
          <div className="study-css-mouth" />
        </div>
        <div className="study-css-body" />
        <div className="study-css-legs"><span /><span /></div>
      </div>
    </div>
  );
}

/**
 * 自习小屋 3D 舞台：
 * - block：当前活动（决定搭子去哪、做什么姿势）
 * - chatting / talking / thinking：用户叫住搭子时停下来交流的状态
 * - period：清晨…深夜，决定窗外的天色与室内光线
 */
export default function StudyScene3D({
  block = null,
  chatting = false,
  talking = false,
  thinking = false,
  tint = null,
  persona = "gentle",
  period = "morning",
  className = "",
}) {
  const containerRef = useRef(null);
  const apiRef = useRef(null);
  const propsRef = useRef({});
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  const anim = block?.anim || "desk_write";
  const place = block?.place || "desk";
  const scene = block?.scene || "room";
  const prop = block?.prop || "";
  const tintKey = Array.isArray(tint) ? tint.join("|") : "";
  propsRef.current = { anim, place, scene, prop, chatting, talking, thinking, period, tint, persona };

  useEffect(() => {
    let cancelled = false;
    let cleanup = null;
    setReady(false);
    setFailed(false);
    if (!containerRef.current) return undefined;
    import("three")
      .then((THREE) => {
        if (cancelled || !containerRef.current) return;
        try {
          cleanup = createScene(THREE, containerRef.current, {
            tint: propsRef.current.tint,
            persona: propsRef.current.persona,
          });
          apiRef.current = cleanup.api;
          const latest = propsRef.current;
          apiRef.current.setState({
            anim: latest.anim,
            place: latest.place,
            scene: latest.scene,
            prop: latest.prop,
            chatting: latest.chatting,
            talking: latest.talking,
            thinking: latest.thinking,
            period: latest.period,
          });
          setReady(true);
        } catch (error) {
          console.warn("[study-scene] 3D 小屋初始化失败，切换为平面小屋:", error?.message || error);
          if (!cancelled) setFailed(true);
        }
      })
      .catch((error) => {
        console.warn("[study-scene] Three.js 加载失败，切换为平面小屋:", error?.message || error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      apiRef.current = null;
      try {
        cleanup?.dispose?.();
      } catch (_error) {
        // ignore cleanup errors
      }
    };
  }, [tintKey, persona]);

  useEffect(() => {
    apiRef.current?.setState({ anim, place, scene, prop, chatting, talking, thinking, period });
  }, [anim, place, scene, prop, chatting, talking, thinking, period]);

  return (
    <div
      className={cn("study-scene relative h-full w-full overflow-hidden", className)}
      style={{ background: PERIOD_BACKDROPS[period] || PERIOD_BACKDROPS.morning }}
    >
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />
      {(!ready || failed) && (
        <CssSceneFallback
          block={block}
          chatting={chatting}
          talking={talking}
          thinking={thinking}
          period={period}
          persona={persona}
        />
      )}
    </div>
  );
}
