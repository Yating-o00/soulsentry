import React, { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { theaterLanguageMeta } from "@/lib/languageTheater";
import "./theater.css";

// 舞台与产品整体的冷调低饱和、品牌蓝 #384877 色系协调；不同场景只保留克制的冷暖环境差异。
const STAGE_BACKDROPS = {
  cafe: "linear-gradient(160deg,#303a50 0%,#5c6a83 40%,#9aa0b0 74%,#e7e4df 100%)",
  restaurant: "linear-gradient(160deg,#32364c 0%,#5b5874 42%,#9893ad 76%,#e4e1ec 100%)",
  hotel: "linear-gradient(160deg,#24334b 0%,#4a5f7e 42%,#96a4b7 76%,#e8edf3 100%)",
  airport: "linear-gradient(160deg,#20334a 0%,#476684 42%,#9fbcd0 76%,#edf4f9 100%)",
  street: "linear-gradient(160deg,#2c3747 0%,#53647a 40%,#94a1ae 74%,#e7ecf1 100%)",
  shop: "linear-gradient(160deg,#303452 0%,#555b82 42%,#9ca2bf 76%,#e9ebf4 100%)",
  office: "linear-gradient(160deg,#26364b 0%,#4b6179 44%,#98a8b8 78%,#e9eef2 100%)",
  hospital: "linear-gradient(160deg,#233b46 0%,#4a6f78 42%,#9bb6b8 76%,#edf4f4 100%)",
  station: "linear-gradient(160deg,#293647 0%,#4f5e76 42%,#929daf 76%,#e8ebf0 100%)",
  park: "linear-gradient(160deg,#29413a 0%,#4a6b5c 42%,#8ca995 76%,#e9f0e8 100%)",
  school: "linear-gradient(160deg,#2e3b36 0%,#53675c 42%,#95a59a 76%,#ebeee8 100%)",
  home: "linear-gradient(160deg,#333749 0%,#5d6076 42%,#9a9baa 76%,#ecebee 100%)",
  generic: "linear-gradient(160deg,#27324b 0%,#44557a 45%,#8695b4 78%,#e7ecf6 100%)",
};

const ENV_COLORS = {
  cafe: { floor: "#5d6677", wall: "#3f485a", accent: "#c7d5f0", wood: "#7b7776", metal: "#4d5666" },
  restaurant: { floor: "#5b6072", wall: "#3f465b", accent: "#c9d3ee", wood: "#777478", metal: "#4c5365" },
  hotel: { floor: "#5b6270", wall: "#36465e", accent: "#d3def2", wood: "#7b7d83", metal: "#b8c5da" },
  airport: { floor: "#586575", wall: "#3b5775", accent: "#c2ddf5", wood: "#7a8490", metal: "#c4d0dc" },
  street: { floor: "#5a6170", wall: "#3b4a5e", accent: "#c7d8f0", wood: "#757a84", metal: "#4a5566" },
  shop: { floor: "#5f6074", wall: "#464b66", accent: "#d2daf2", wood: "#807a86", metal: "#4f5368" },
  office: { floor: "#565f6c", wall: "#3c4f65", accent: "#c7def3", wood: "#7b7b7f", metal: "#4c5866" },
  hospital: { floor: "#5d7076", wall: "#3d616b", accent: "#c7ece9", wood: "#9aa7ab", metal: "#d5dfe2" },
  station: { floor: "#565d6b", wall: "#3b4c64", accent: "#cfdaee", wood: "#7b787d", metal: "#737f8e" },
  park: { floor: "#4f685a", wall: "#355042", accent: "#d5e4c8", wood: "#73716a", metal: "#4d5954" },
  school: { floor: "#59655e", wall: "#3a5046", accent: "#d8e1c2", wood: "#7e7a6e", metal: "#505b56" },
  home: { floor: "#64646f", wall: "#474b5e", accent: "#d5d9ec", wood: "#787576", metal: "#4d4f5c" },
  generic: { floor: "#4a5270", wall: "#343e5a", accent: "#ccd7f2", wood: "#6e7184", metal: "#7d86a3" },
};

const OUTFIT_PALETTE = ["#4f6690", "#657fa8", "#557b84", "#77749c", "#4f7a6e", "#7f7690"];
const PANTS_PALETTE = ["#2e3a50", "#343d52", "#2f4550", "#3b3f50"];
const HAIR_PALETTE = ["#2a2c3a", "#3c3341", "#232633", "#55453e", "#3a3145"];
const SKIN_PALETTE = ["#f3c9aa", "#e8b48f", "#f6d6bc", "#d7a17c", "#efc09f"];

function hashText(text) {
  let hash = 0;
  for (let index = 0; index < String(text || "").length; index += 1) {
    hash = (hash * 31 + String(text || "").charCodeAt(index)) % 9973;
  }
  return hash;
}

function createMat(THREE, color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.72,
    metalness: options.metalness ?? 0.04,
    emissive: options.emissive || "#000000",
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent === true,
    opacity: options.opacity ?? 1,
    flatShading: options.flatShading === true,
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

function sphere(THREE, parent, radius, position, material, scale = [1, 1, 1], segments = 20, shadow = true) {
  return addMesh(THREE, parent, new THREE.SphereGeometry(radius, segments, Math.max(8, Math.floor(segments * 0.75))), material, position, [0, 0, 0], scale, shadow);
}

function createAvatar(THREE, character, index, sceneSeed) {
  const seed = hashText(`${sceneSeed}-${character?.name || index}`);
  const skin = createMat(THREE, SKIN_PALETTE[seed % SKIN_PALETTE.length], { roughness: 0.62 });
  const outfitColor = OUTFIT_PALETTE[(seed + index * 2) % OUTFIT_PALETTE.length];
  const outfit = createMat(THREE, outfitColor, { roughness: 0.78 });
  const outfitDark = createMat(THREE, "#000000", { roughness: 0.8 });
  outfitDark.color.set(outfitColor).multiplyScalar(0.72);
  const pants = createMat(THREE, PANTS_PALETTE[(seed + 1) % PANTS_PALETTE.length], { roughness: 0.82 });
  const hair = createMat(THREE, HAIR_PALETTE[(seed + 2) % HAIR_PALETTE.length], { roughness: 0.55 });
  const eyeMat = createMat(THREE, "#1d1818", { roughness: 0.25 });
  const whiteMat = createMat(THREE, "#f5f6fa", { roughness: 0.4 });
  const mouthMat = createMat(THREE, "#8f3d42", { roughness: 0.5 });
  const blushMat = createMat(THREE, "#e58f88", { roughness: 0.7, transparent: true, opacity: 0.45 });
  const shoeMat = createMat(THREE, "#2a2e3b", { roughness: 0.8 });
  const metallicMat = createMat(THREE, "#b9c6dc", { roughness: 0.35, metalness: 0.5 });

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const isFemale = character?.gender === "female";
  const isNeutral = character?.gender === "neutral";
  const outfitStyle = `${character?.look || ""} ${character?.role || ""}`.toLowerCase();
  const wearsApron = /(barista|waiter|waitress|staff|clerk|reception|serveuse|camarera|店員|점원|店员|前台|服务员|咖啡师)/i.test(outfitStyle);

  // 腿与鞋
  cylinder(THREE, root, 0.1, 0.115, 0.52, [-0.15, 0.42, 0], pants, 12);
  cylinder(THREE, root, 0.1, 0.115, 0.52, [0.15, 0.42, 0], pants, 12);
  box(THREE, root, [0.22, 0.12, 0.34], [-0.15, 0.06, 0.05], shoeMat);
  box(THREE, root, [0.22, 0.12, 0.34], [0.15, 0.06, 0.05], shoeMat);

  // 身体
  const torso = sphere(THREE, body, 0.3, [0, 1.1, 0], outfit, [isFemale ? 1.05 : 1.15, 1.32, 0.78], 20);
  torso.geometry.dispose();
  torso.geometry = new THREE.CapsuleGeometry(0.27, 0.34, 6, 16);
  torso.position.set(0, 1.08, 0);
  torso.scale.set(isFemale ? 1.02 : 1.1, 1, 0.78);
  // 衣领 / 围裙
  if (wearsApron) {
    const apronMat = createMat(THREE, isFemale ? "#e6eaf2" : "#3d5668", { roughness: 0.8 });
    box(THREE, body, [0.34, 0.44, 0.05], [0, 1.03, 0.21], apronMat);
    box(THREE, body, [0.045, 0.32, 0.03], [-0.12, 1.34, 0.22], apronMat, [0, 0, Math.PI * 0.06]);
    box(THREE, body, [0.045, 0.32, 0.03], [0.12, 1.34, 0.22], apronMat, [0, 0, -Math.PI * 0.06]);
  } else {
    const collarMat = createMat(THREE, "#eef1f6", { roughness: 0.75 });
    box(THREE, body, [0.16, 0.07, 0.08], [0, 1.4, 0.18], collarMat, [0.22, 0, 0]);
  }
  // 脖子
  cylinder(THREE, body, 0.075, 0.085, 0.14, [0, 1.47, 0], skin, 12);

  // 头部
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.58, 0);
  body.add(headGroup);
  const head = sphere(THREE, headGroup, 0.25, [0, 0.15, 0], skin, [1, 1.04, 0.94], 24);
  // 耳朵
  sphere(THREE, headGroup, 0.055, [-0.245, 0.13, 0], skin, [0.7, 1, 0.8], 10);
  sphere(THREE, headGroup, 0.055, [0.245, 0.13, 0], skin, [0.7, 1, 0.8], 10);
  // 头发
  const hairCap = sphere(THREE, headGroup, 0.265, [0, 0.2, -0.035], hair, [1.02, 0.86, 1.0], 20);
  const bangs = sphere(THREE, headGroup, 0.18, [0, 0.25, 0.12], hair, [1.25, 0.5, 0.55], 16);
  if (!isFemale && !isNeutral) {
    // 短发侧鬓
    box(THREE, headGroup, [0.045, 0.16, 0.12], [-0.225, 0.14, 0.03], hair);
    box(THREE, headGroup, [0.045, 0.16, 0.12], [0.225, 0.14, 0.03], hair);
  } else if (isFemale) {
    // 长发 / 丸子头
    const longHair = sphere(THREE, headGroup, 0.22, [0, -0.04, -0.14], hair, [1.15, 1.45, 0.62], 16);
    longHair.castShadow = true;
    sphere(THREE, headGroup, 0.1, [0, 0.42, -0.08], hair, [1, 0.9, 1], 12);
  } else {
    box(THREE, headGroup, [0.04, 0.12, 0.12], [-0.225, 0.14, 0.02], hair);
    box(THREE, headGroup, [0.04, 0.12, 0.12], [0.225, 0.14, 0.02], hair);
  }
  // 眉毛
  const browLeft = box(THREE, headGroup, [0.085, 0.022, 0.025], [-0.095, 0.235, 0.228], hair, [0, 0, 0.08]);
  const browRight = box(THREE, headGroup, [0.085, 0.022, 0.025], [0.095, 0.235, 0.228], hair, [0, 0, -0.08]);
  // 眼睛
  const eyeLeft = sphere(THREE, headGroup, 0.034, [-0.095, 0.165, 0.228], eyeMat, [0.9, 1.1, 0.5], 12);
  const eyeRight = sphere(THREE, headGroup, 0.034, [0.095, 0.165, 0.228], eyeMat, [0.9, 1.1, 0.5], 12);
  sphere(THREE, headGroup, 0.012, [-0.086, 0.178, 0.245], whiteMat, [1, 1, 0.5], 8, false);
  sphere(THREE, headGroup, 0.012, [0.104, 0.178, 0.245], whiteMat, [1, 1, 0.5], 8, false);
  // 腮红
  sphere(THREE, headGroup, 0.045, [-0.16, 0.1, 0.2], blushMat, [1, 0.62, 0.3], 10, false);
  sphere(THREE, headGroup, 0.045, [0.16, 0.1, 0.2], blushMat, [1, 0.62, 0.3], 10, false);
  // 鼻子
  sphere(THREE, headGroup, 0.026, [0, 0.12, 0.255], createMat(THREE, "#d99b7a", { roughness: 0.65 }), [0.85, 1, 0.8], 8, false);
  // 嘴巴（说话时缩放）
  const mouth = addMesh(
    THREE,
    headGroup,
    new THREE.CapsuleGeometry(0.032, 0.045, 4, 8),
    mouthMat,
    [0, 0.045, 0.238],
    [0, 0, Math.PI / 2],
    [1, 0.55, 0.45],
    false
  );

  // 手臂：pivot 在肩膀
  const buildArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.36, 1.32, 0);
    body.add(shoulder);
    const upper = addMesh(THREE, shoulder, new THREE.CapsuleGeometry(0.075, 0.2, 5, 10), outfit, [0, -0.17, 0], [0, 0, 0], [1, 1, 1], true);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.33, 0);
    shoulder.add(elbow);
    const lower = addMesh(THREE, elbow, new THREE.CapsuleGeometry(0.066, 0.18, 5, 10), skin, [0, -0.13, 0], [0, 0, 0], [1, 1, 1], true);
    const hand = sphere(THREE, elbow, 0.07, [0, -0.28, 0], skin, [0.95, 1.05, 0.9], 12);
    shoulder.rotation.z = side * 0.14;
    elbow.rotation.x = -0.12;
    return { shoulder, elbow, hand, upper, lower };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 配饰：接待/manager 胸牌，barista 小围裙已由 apron 表示
  if (wearsApron && !isFemale) {
    box(THREE, body, [0.09, 0.06, 0.02], [0.14, 1.14, 0.235], metallicMat, [0, 0, 0], false);
  }
  if (character?.look === "manager" || character?.look === "receptionist") {
    box(THREE, body, [0.1, 0.07, 0.02], [0.14, 1.15, 0.225], metallicMat, [0, 0, 0], false);
  }

  // 脚下柔和接触阴影
  const shadowDisc = addMesh(
    THREE,
    root,
    new THREE.CircleGeometry(0.36, 24),
    new THREE.MeshBasicMaterial({ color: "#141824", transparent: true, opacity: 0.22, depthWrite: false }),
    [0, 0.012, 0],
    [-Math.PI / 2, 0, 0],
    [1, 1, 1],
    false
  );

  return {
    character,
    root,
    body,
    head: headGroup,
    headMesh: head,
    hairCap,
    bangs,
    torso,
    mouth,
    eyeLeft,
    eyeRight,
    browLeft,
    browRight,
    leftArm,
    rightArm,
    blushMat,
    shadowDisc,
    baseY: 0,
    phase: (seed % 100) / 20,
    talk: 0,
    moodLift: 0,
    blinkOffset: (seed % 37) / 10,
    gestureUntil: 0,
    baseRotZ: 0,
  };
}

function buildEnvironment(THREE, scene3d, envGroup, background, colors) {
  const wood = createMat(THREE, colors.wood, { roughness: 0.82 });
  const woodDark = createMat(THREE, "#000000", { roughness: 0.85 });
  woodDark.color.set(colors.wood).multiplyScalar(0.62);
  const metal = createMat(THREE, colors.metal, { roughness: 0.42, metalness: 0.4 });
  const accent = createMat(THREE, colors.accent, { roughness: 0.6, emissive: colors.accent, emissiveIntensity: 0.32 });
  const white = createMat(THREE, "#f1f3f7", { roughness: 0.68 });
  const dark = createMat(THREE, "#252a36", { roughness: 0.8 });
  const green = createMat(THREE, "#4e7466", { roughness: 0.78 });
  const greenDark = createMat(THREE, "#3a5a50", { roughness: 0.8 });
  const floorMat = createMat(THREE, colors.floor, { roughness: 0.92 });
  const wallMat = createMat(THREE, colors.wall, { roughness: 0.95 });
  const warmGlass = createMat(THREE, "#e8eef8", { roughness: 0.3, emissive: "#cbd7eb", emissiveIntensity: 0.5 });
  const blueGlass = createMat(THREE, "#c7d8ee", { roughness: 0.25, emissive: "#8eaacb", emissiveIntensity: 0.35 });
  const redMat = createMat(THREE, "#9c6b78", { roughness: 0.6 });
  const creamMat = createMat(THREE, "#e6e9f0", { roughness: 0.8 });

  // 地面与背景墙
  const floor = addMesh(THREE, envGroup, new THREE.CircleGeometry(9, 40), floorMat, [0, -0.14, -0.4], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  floor.receiveShadow = true;
  box(THREE, envGroup, [15, 6.2, 0.22], [0, 2.4, -2.85], wallMat, [0, 0, 0], false);
  // 舞台圆台
  cylinder(THREE, envGroup, 2.75, 2.9, 0.14, [0, -0.07, -0.15], createMat(THREE, colors.wood, { roughness: 0.8 }), 44, [0, 0, 0], false);
  const rug = addMesh(
    THREE,
    envGroup,
    new THREE.CircleGeometry(2.42, 44),
    new THREE.MeshStandardMaterial({ color: "#cfd6e3", roughness: 0.96, transparent: true, opacity: 0.3 }),
    [0, 0.005, -0.15],
    [-Math.PI / 2, 0, 0],
    [1, 1, 1],
    false
  );
  // 悬吊小灯球（通用氛围）
  const bulbMat = createMat(THREE, "#f1f3f8", { roughness: 0.25, emissive: "#d9e2f2", emissiveIntensity: 0.9 });
  const stringMat = createMat(THREE, "#2b3140", { roughness: 0.8 });
  const lightBulbs = [];
  for (let index = 0; index < 7; index += 1) {
    const x = -2.8 + index * 0.95;
    const y = 3.06 - Math.abs(Math.sin(index * 1.3)) * 0.24;
    box(THREE, envGroup, [1.0, 0.016, 0.016], [x + 0.45, y + 0.04, -1.2], stringMat, [0, 0, -index * 0.02], false);
    const bulb = sphere(THREE, envGroup, 0.055, [x, y, -1.2], bulbMat, [1, 1, 1], 10, false);
    bulb.userData.baseY = y;
    lightBulbs.push(bulb);
  }

  const plant = (x, z, scale = 1) => {
    cylinder(THREE, envGroup, 0.17 * scale, 0.12 * scale, 0.32 * scale, [x, 0.02 + 0.16 * scale, z], createMat(THREE, "#7f8290", { roughness: 0.85 }), 12);
    cylinder(THREE, envGroup, 0.035 * scale, 0.045 * scale, 0.38 * scale, [x, 0.42 * scale, z], woodDark, 8);
    sphere(THREE, envGroup, 0.23 * scale, [x - 0.08 * scale, 0.68 * scale, z + 0.03 * scale], green, [1, 0.85, 1], 14);
    sphere(THREE, envGroup, 0.19 * scale, [x + 0.11 * scale, 0.74 * scale, z - 0.04 * scale], greenDark, [1, 0.9, 1], 14);
    sphere(THREE, envGroup, 0.16 * scale, [x, 0.9 * scale, z], green, [1, 0.85, 1], 12);
  };

  if (background === "cafe") {
    box(THREE, envGroup, [4.6, 0.95, 0.72], [0, 0.42, -1.95], wood);
    box(THREE, envGroup, [4.8, 0.09, 0.86], [0, 0.94, -1.95], woodDark);
    // 咖啡机
    box(THREE, envGroup, [0.95, 0.55, 0.52], [-1.35, 1.27, -1.92], metal);
    box(THREE, envGroup, [0.8, 0.12, 0.44], [-1.35, 1.02, -1.72], dark);
    cylinder(THREE, envGroup, 0.05, 0.06, 0.16, [-1.65, 1.0, -1.68], metal, 10);
    cylinder(THREE, envGroup, 0.05, 0.06, 0.16, [-1.05, 1.0, -1.68], metal, 10);
    // 杯子与菜单
    for (let index = 0; index < 3; index += 1) {
      cylinder(THREE, envGroup, 0.075, 0.06, 0.14, [0.35 + index * 0.28, 1.08, -1.88], white, 12);
    }
    box(THREE, envGroup, [1.25, 1.0, 0.08], [1.45, 1.95, -2.7], dark, [0, 0, 0], false);
    for (let index = 0; index < 4; index += 1) {
      box(THREE, envGroup, [0.85 - index * 0.08, 0.045, 0.02], [1.45, 2.24 - index * 0.2, -2.64], creamMat, [0, 0, 0], false);
    }
    // 小圆桌与咖啡杯
    cylinder(THREE, envGroup, 0.42, 0.42, 0.07, [-2.1, 0.68, 0.25], wood, 20);
    cylinder(THREE, envGroup, 0.06, 0.09, 0.66, [-2.1, 0.34, 0.25], woodDark, 10);
    cylinder(THREE, envGroup, 0.09, 0.07, 0.13, [-2.18, 0.78, 0.25], white, 12);
    // 吊灯
    for (const x of [-1.55, 0, 1.55]) {
      cylinder(THREE, envGroup, 0.015, 0.015, 1.05, [x, 2.75, -0.55], dark, 6, [0, 0, 0], false);
      addMesh(THREE, envGroup, new THREE.ConeGeometry(0.26, 0.24, 16, 1, true), createMat(THREE, "#333a4a", { roughness: 0.6 }), [x, 2.2, -0.55], [0, 0, 0], [1, 1, 1], false);
      sphere(THREE, envGroup, 0.08, [x, 2.11, -0.55], warmGlass, [1, 1, 1], 12, false);
    }
    plant(2.35, -0.6, 1.05);
  } else if (background === "restaurant") {
    box(THREE, envGroup, [5.8, 0.12, 0.08], [0, 1.35, -2.72], woodDark, [0, 0, 0], false);
    for (let index = 0; index < 3; index += 1) {
      const x = -1.8 + index * 1.8;
      cylinder(THREE, envGroup, 0.015, 0.015, 1.1, [x, 2.86, -0.7], dark, 6, [0, 0, 0], false);
      addMesh(THREE, envGroup, new THREE.ConeGeometry(0.22, 0.2, 16, 1, true), createMat(THREE, "#383c4f", { roughness: 0.6 }), [x, 2.28, -0.7], [0, 0, 0], [1, 1, 1], false);
      sphere(THREE, envGroup, 0.075, [x, 2.19, -0.7], warmGlass, [1, 1, 1], 12, false);
    }
    // 中央餐桌
    cylinder(THREE, envGroup, 0.5, 0.5, 0.08, [0, 0.74, -0.05], wood, 24);
    cylinder(THREE, envGroup, 0.09, 0.13, 0.72, [0, 0.37, -0.05], woodDark, 12);
    cylinder(THREE, envGroup, 0.17, 0.14, 0.035, [-0.16, 0.8, -0.05], white, 18);
    cylinder(THREE, envGroup, 0.12, 0.1, 0.035, [0.2, 0.8, 0.03], white, 18);
    cylinder(THREE, envGroup, 0.035, 0.045, 0.2, [0.03, 0.88, -0.08], redMat, 10);
    // 两侧椅子
    for (const x of [-1.8, 1.8]) {
      box(THREE, envGroup, [0.65, 0.08, 0.62], [x, 0.46, -0.2], wood);
      box(THREE, envGroup, [0.65, 0.72, 0.08], [x, 0.82, -0.5], woodDark);
      cylinder(THREE, envGroup, 0.035, 0.04, 0.44, [x - 0.24, 0.22, -0.38], woodDark, 8);
      cylinder(THREE, envGroup, 0.035, 0.04, 0.44, [x + 0.24, 0.22, -0.38], woodDark, 8);
    }
    plant(-2.4, -0.9, 1.1);
  } else if (background === "hotel") {
    box(THREE, envGroup, [4.2, 1.05, 0.78], [0, 0.46, -1.9], createMat(THREE, "#cfd4de", { roughness: 0.72 }));
    box(THREE, envGroup, [4.4, 0.1, 0.9], [0, 1.03, -1.9], woodDark);
    // 房卡读卡器、服务铃
    box(THREE, envGroup, [0.26, 0.18, 0.16], [-1.2, 1.18, -1.86], dark);
    sphere(THREE, envGroup, 0.09, [0.35, 1.15, -1.86], createMat(THREE, "#c9d3e4", { roughness: 0.3, metalness: 0.55 }), [1, 0.65, 1], 14);
    box(THREE, envGroup, [0.025, 0.2, 0.025], [0.35, 1.32, -1.86], metal);
    // 背后钥匙格
    box(THREE, envGroup, [2.0, 1.35, 0.1], [0, 2.05, -2.72], woodDark, [0, 0, 0], false);
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        box(THREE, envGroup, [0.28, 0.28, 0.05], [-0.8 + col * 0.4, 2.46 - row * 0.4, -2.65], createMat(THREE, "#3b4052", { roughness: 0.8 }), [0, 0, 0], false);
        if ((row + col) % 3 !== 1) {
          box(THREE, envGroup, [0.07, 0.17, 0.04], [-0.8 + col * 0.4, 2.46 - row * 0.4, -2.59], createMat(THREE, "#d7dfee", { roughness: 0.5 }), [0, 0, 0.2], false);
        }
      }
    }
    // 行李推车 / 行李
    box(THREE, envGroup, [0.56, 0.72, 0.36], [2.0, 0.38, -0.7], createMat(THREE, "#6d6f80", { roughness: 0.76 }));
    box(THREE, envGroup, [0.06, 0.88, 0.06], [2.0, 0.98, -0.78], metal);
    cylinder(THREE, envGroup, 0.11, 0.11, 0.46, [2.0, 1.44, -0.78], dark, 12, [0, 0, Math.PI / 2]);
    plant(-2.35, -0.7, 1.1);
    // 沙发
    box(THREE, envGroup, [1.7, 0.45, 0.62], [-1.7, 0.25, 0.8], createMat(THREE, "#4d5e78", { roughness: 0.85 }), [0, 0.35, 0]);
    box(THREE, envGroup, [1.7, 0.56, 0.16], [-1.7, 0.62, 1.02], createMat(THREE, "#44546c", { roughness: 0.85 }), [0, 0.35, 0]);
  } else if (background === "airport") {
    // 大窗与天际线
    box(THREE, envGroup, [6.2, 2.5, 0.12], [0, 2.0, -2.72], blueGlass, [0, 0, 0], false);
    for (let index = -3; index <= 3; index += 1) {
      box(THREE, envGroup, [0.08, 2.55, 0.2], [index * 1.0, 2.0, -2.67], dark, [0, 0, 0], false);
    }
    box(THREE, envGroup, [6.2, 0.08, 0.2], [0, 1.45, -2.67], dark, [0, 0, 0], false);
    box(THREE, envGroup, [6.2, 0.08, 0.2], [0, 2.85, -2.67], dark, [0, 0, 0], false);
    // 出发信息屏
    box(THREE, envGroup, [1.9, 0.9, 0.1], [1.6, 2.35, -1.7], dark);
    for (let row = 0; row < 4; row += 1) {
      box(THREE, envGroup, [1.55 - (row % 2) * 0.2, 0.05, 0.02], [1.6, 2.64 - row * 0.2, -1.64], row === 0 ? accent : creamMat, [0, 0, 0], false);
    }
    // 座椅排
    for (let index = 0; index < 3; index += 1) {
      const x = -2.1 + index * 0.62;
      box(THREE, envGroup, [0.48, 0.1, 0.5], [x, 0.47, 0.9], createMat(THREE, "#566b82", { roughness: 0.8 }));
      box(THREE, envGroup, [0.48, 0.48, 0.1], [x, 0.75, 1.13], createMat(THREE, "#4c6076", { roughness: 0.8 }));
      box(THREE, envGroup, [0.06, 0.44, 0.06], [x, 0.25, 0.78], metal);
    }
    // 行李箱
    box(THREE, envGroup, [0.46, 0.64, 0.3], [2.0, 0.34, 0.3], createMat(THREE, "#8793a8", { roughness: 0.7 }));
    box(THREE, envGroup, [0.06, 0.7, 0.06], [2.0, 0.95, 0.22], metal);
    box(THREE, envGroup, [1.4, 0.08, 0.7], [0, 0.09, -0.15], createMat(THREE, "#637389", { roughness: 0.8 }), [0, 0, 0], false);
  } else if (background === "street") {
    // 街景建筑剪影与路灯
    for (let index = 0; index < 5; index += 1) {
      const width = 1.7 + (index % 3) * 0.25;
      const height = 2.4 + ((index * 3) % 4) * 0.42;
      const x = -4.4 + index * 2.2;
      box(THREE, envGroup, [width, height, 0.5], [x, height / 2 + 0.3, -2.62], createMat(THREE, ["#33465a", "#3a4a5f", "#2d3e50", "#40556b", "#34485c"][index], { roughness: 0.9 }), [0, 0, 0], false);
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 2; col += 1) {
          if ((row + col + index) % 3 === 1) continue;
          box(THREE, envGroup, [0.26, 0.34, 0.04], [x - 0.32 + col * 0.62, 1.3 + row * 0.68, -2.36], warmGlass, [0, 0, 0], false);
        }
      }
    }
    // 路灯
    cylinder(THREE, envGroup, 0.05, 0.07, 2.75, [-2.45, 1.36, -1.5], dark, 10);
    cylinder(THREE, envGroup, 0.04, 0.04, 0.62, [-2.2, 2.72, -1.5], dark, 8, [0, 0, Math.PI / 2]);
    sphere(THREE, envGroup, 0.15, [-1.9, 2.62, -1.5], warmGlass, [1, 1.1, 1], 16, false);
    // 路牌
    cylinder(THREE, envGroup, 0.04, 0.045, 1.9, [2.28, 0.95, -1.2], metal, 8);
    box(THREE, envGroup, [0.95, 0.32, 0.07], [2.28, 1.86, -1.2], createMat(THREE, "#3e6b93", { roughness: 0.5 }));
    box(THREE, envGroup, [0.7, 0.05, 0.02], [2.22, 1.88, -1.15], white, [0, 0, 0], false);
    // 树池 / 长凳
    box(THREE, envGroup, [1.3, 0.12, 0.46], [-1.75, 0.46, 0.35], wood, [0, -0.2, 0]);
    box(THREE, envGroup, [0.12, 0.44, 0.38], [-2.25, 0.22, 0.22], woodDark);
    box(THREE, envGroup, [0.12, 0.44, 0.38], [-1.25, 0.22, 0.46], woodDark);
    plant(2.25, -0.3, 0.95);
    // 道路标线
    for (let index = 0; index < 3; index += 1) {
      box(THREE, envGroup, [0.65, 0.012, 0.12], [-1.9 + index * 1.9, -0.12, 1.75], white, [0, 0, 0], false);
    }
  } else if (background === "shop") {
    // 货架与商品
    const shelfMat = createMat(THREE, colors.wood, { roughness: 0.84 });
    for (let level = 0; level < 3; level += 1) {
      box(THREE, envGroup, [4.6, 0.1, 0.55], [0, 0.75 + level * 0.68, -2.05], shelfMat, [0, 0, 0], false);
    }
    const productColors = ["#8fa3bf", "#a8b4cc", "#7f9aa8", "#b6bdd0", "#9b98bd", "#c9d0df", "#a98f9c"];
    let productIndex = 0;
    for (let level = 0; level < 3; level += 1) {
      for (let col = 0; col < 7; col += 1) {
        const height = 0.24 + ((productIndex + level) % 3) * 0.09;
        const color = productColors[productIndex % productColors.length];
        box(THREE, envGroup, [0.34, height, 0.34], [-2.0 + col * 0.67, 0.86 + level * 0.68 + height / 2, -2.02], createMat(THREE, color, { roughness: 0.7 }), [0, 0, 0], false);
        productIndex += 1;
      }
    }
    // 收银台
    box(THREE, envGroup, [1.5, 0.8, 0.55], [1.9, 0.38, -1.25], wood);
    box(THREE, envGroup, [1.6, 0.08, 0.65], [1.9, 0.82, -1.25], woodDark);
    box(THREE, envGroup, [0.34, 0.3, 0.26], [2.15, 1.02, -1.25], dark);
    // 购物篮 / 纸袋
    box(THREE, envGroup, [0.45, 0.46, 0.36], [-2.2, 0.22, 0.45], createMat(THREE, "#6f7d94", { roughness: 0.85 }));
    box(THREE, envGroup, [0.08, 0.24, 0.04], [-2.2, 0.56, 0.45], dark);
    plant(2.42, -0.5, 0.9);
  } else if (background === "office") {
    box(THREE, envGroup, [0.12, 2.1, 0.3], [-3.1, 1.4, -2.55], dark, [0, 0, 0], false);
    box(THREE, envGroup, [2.0, 1.45, 0.12], [2.1, 2.15, -2.7], blueGlass, [0, 0, 0], false);
    box(THREE, envGroup, [0.08, 1.5, 0.2], [2.1, 2.15, -2.63], dark, [0, 0, 0], false);
    box(THREE, envGroup, [2.0, 0.08, 0.2], [2.1, 2.15, -2.63], dark, [0, 0, 0], false);
    // 办公桌
    box(THREE, envGroup, [2.7, 0.1, 0.9], [0, 0.74, -1.15], wood);
    box(THREE, envGroup, [0.12, 0.72, 0.78], [-1.2, 0.37, -1.15], woodDark);
    box(THREE, envGroup, [0.12, 0.72, 0.78], [1.2, 0.37, -1.15], woodDark);
    box(THREE, envGroup, [0.95, 0.58, 0.07], [0, 1.12, -1.35], dark);
    box(THREE, envGroup, [0.84, 0.46, 0.02], [0, 1.12, -1.3], createMat(THREE, "#8fc4e0", { roughness: 0.4, emissive: "#4d8cb5", emissiveIntensity: 0.35 }));
    box(THREE, envGroup, [0.12, 0.08, 0.12], [0, 0.83, -1.35], metal);
    // 椅子
    box(THREE, envGroup, [0.75, 0.1, 0.7], [0, 0.5, 0.7], createMat(THREE, "#3c4654", { roughness: 0.82 }));
    box(THREE, envGroup, [0.75, 0.78, 0.1], [0, 0.88, 1.02], createMat(THREE, "#343e4b", { roughness: 0.82 }));
    cylinder(THREE, envGroup, 0.05, 0.06, 0.46, [0, 0.25, 0.7], metal, 10);
    plant(-2.4, -0.6, 1.05);
  } else if (background === "hospital") {
    // 药房 / 导诊台
    box(THREE, envGroup, [4.0, 1.0, 0.7], [0, 0.45, -1.95], white);
    box(THREE, envGroup, [4.2, 0.09, 0.82], [0, 1.0, -1.95], createMat(THREE, "#dcebe9", { roughness: 0.55 }));
    // 绿色十字
    box(THREE, envGroup, [0.38, 0.14, 0.08], [0, 2.35, -2.68], createMat(THREE, "#55a88e", { roughness: 0.5, emissive: "#3f8f77", emissiveIntensity: 0.25 }));
    box(THREE, envGroup, [0.14, 0.38, 0.08], [0, 2.35, -2.68], createMat(THREE, "#55a88e", { roughness: 0.5, emissive: "#3f8f77", emissiveIntensity: 0.25 }));
    // 药架
    box(THREE, envGroup, [1.6, 1.7, 0.35], [2.25, 1.25, -2.58], createMat(THREE, "#e7eeec", { roughness: 0.8 }), [0, 0, 0], false);
    const medColors = ["#d8dfea", "#bfd4dc", "#d9cbd4", "#c9d3e4"];
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        box(THREE, envGroup, [0.24, 0.26, 0.2], [1.68 + col * 0.38, 1.82 - row * 0.36, -2.34], createMat(THREE, medColors[(row + col) % medColors.length], { roughness: 0.65 }), [0, 0, 0], false);
      }
    }
    box(THREE, envGroup, [1.15, 0.78, 0.12], [-2.35, 2.1, -2.7], white, [0, 0, 0], false);
    box(THREE, envGroup, [0.8, 0.06, 0.02], [-2.35, 2.28, -2.62], createMat(THREE, "#b9d9d4", { roughness: 0.6 }), [0, 0, 0], false);
    box(THREE, envGroup, [0.65, 0.05, 0.02], [-2.35, 2.1, -2.62], createMat(THREE, "#c9dfdb", { roughness: 0.6 }), [0, 0, 0], false);
    plant(2.4, -0.4, 0.9);
  } else if (background === "station") {
    // 站台顶棚与指示牌
    box(THREE, envGroup, [7.5, 0.14, 3.6], [0, 3.2, -1.2], createMat(THREE, "#48515d", { roughness: 0.8 }), [0, 0, 0], false);
    for (const x of [-2.6, 0, 2.6]) {
      cylinder(THREE, envGroup, 0.07, 0.09, 3.1, [x, 1.5, -2.2], metal, 10);
      box(THREE, envGroup, [4.2, 0.05, 0.05], [x - 1.0, 2.95, -1.2], metal, [0, 0, 0], false);
    }
    box(THREE, envGroup, [2.3, 0.5, 0.08], [0, 2.55, -2.55], createMat(THREE, "#2f4c6b", { roughness: 0.5 }));
    box(THREE, envGroup, [1.4, 0.09, 0.02], [-0.2, 2.57, -2.5], white, [0, 0, 0], false);
    // 站台边缘黄色安全线
    box(THREE, envGroup, [8, 0.02, 0.32], [0, -0.11, 1.8], createMat(THREE, "#c7b884", { roughness: 0.7 }), [0, 0, 0], false);
    // 长椅
    box(THREE, envGroup, [1.6, 0.1, 0.5], [1.9, 0.48, -0.35], wood, [0, 0, 0]);
    box(THREE, envGroup, [1.6, 0.52, 0.1], [1.9, 0.78, -0.62], woodDark);
    box(THREE, envGroup, [0.1, 0.46, 0.42], [1.25, 0.24, -0.35], metal);
    box(THREE, envGroup, [0.1, 0.46, 0.42], [2.55, 0.24, -0.35], metal);
    // 时钟
    cylinder(THREE, envGroup, 0.25, 0.25, 0.07, [-2.0, 2.5, -2.55], white, 24, [Math.PI / 2, 0, 0], false);
    box(THREE, envGroup, [0.03, 0.18, 0.02], [-2.0, 2.56, -2.49], dark, [0, 0, 0], false);
    box(THREE, envGroup, [0.14, 0.03, 0.02], [-1.94, 2.5, -2.49], dark, [0, 0, 0], false);
    // 行李箱
    box(THREE, envGroup, [0.62, 0.82, 0.36], [-2.1, 0.36, -0.6], createMat(THREE, "#5d768c", { roughness: 0.72 }));
    box(THREE, envGroup, [0.06, 0.88, 0.06], [-2.1, 1.05, -0.68], metal);
    cylinder(THREE, envGroup, 0.11, 0.11, 0.44, [-2.1, 1.55, -0.68], dark, 12, [0, 0, Math.PI / 2]);
  } else if (background === "park") {
    // 树木
    for (const [x, z, scale, color] of [[-2.5, -1.5, 1.15, green], [2.4, -1.4, 1.3, greenDark], [-1.9, -2.0, 0.9, greenDark], [1.7, -2.2, 0.85, green]]) {
      cylinder(THREE, envGroup, 0.13 * scale, 0.19 * scale, 1.25 * scale, [x, 0.55 * scale, z], woodDark, 10);
      sphere(THREE, envGroup, 0.62 * scale, [x, 1.45 * scale, z], color, [1, 0.86, 1], 16);
      sphere(THREE, envGroup, 0.46 * scale, [x - 0.38 * scale, 1.24 * scale, z + 0.08], color, [1, 0.9, 1], 14);
      sphere(THREE, envGroup, 0.42 * scale, [x + 0.36 * scale, 1.28 * scale, z - 0.05], color, [1, 0.9, 1], 14);
    }
    // 长椅
    box(THREE, envGroup, [1.55, 0.12, 0.48], [-1.3, 0.48, 0.42], wood, [0, -0.18, 0]);
    box(THREE, envGroup, [1.55, 0.5, 0.1], [-1.2, 0.8, 0.15], woodDark, [0, -0.18, 0]);
    box(THREE, envGroup, [0.1, 0.44, 0.4], [-1.85, 0.24, 0.28], woodDark);
    box(THREE, envGroup, [0.1, 0.44, 0.4], [-0.78, 0.35, 0.54], woodDark);
    // 路灯
    cylinder(THREE, envGroup, 0.045, 0.07, 2.6, [2.2, 1.3, -0.7], dark, 10);
    sphere(THREE, envGroup, 0.15, [2.2, 2.68, -0.7], warmGlass, [1, 1.1, 1], 14, false);
    // 花丛
    for (let index = 0; index < 5; index += 1) {
      sphere(THREE, envGroup, 0.12, [-2.4 + index * 0.28, 0.08, 0.9], createMat(THREE, ["#d8c1cb", "#d9d5c0", "#c9c6dd"][index % 3], { roughness: 0.7 }), [1, 0.7, 1], 10);
    }
  } else if (background === "school") {
    // 黑板
    box(THREE, envGroup, [4.3, 2.05, 0.12], [0, 2.0, -2.7], createMat(THREE, "#314a49", { roughness: 0.85 }));
    box(THREE, envGroup, [4.5, 0.12, 0.22], [0, 3.08, -2.68], wood, [0, 0, 0], false);
    box(THREE, envGroup, [4.5, 0.1, 0.26], [0, 0.92, -2.68], wood, [0, 0, 0], false);
    for (let index = 0; index < 3; index += 1) {
      box(THREE, envGroup, [1.4 - index * 0.22, 0.05, 0.02], [-1.0 + index * 0.25, 2.5 - index * 0.34, -2.62], createMat(THREE, "#e4e7ee", { roughness: 0.8 }), [0, 0, 0], false);
    }
    // 讲台 & 课桌
    box(THREE, envGroup, [1.4, 0.85, 0.6], [0, 0.36, -1.3], wood);
    box(THREE, envGroup, [1.5, 0.08, 0.68], [0, 0.82, -1.3], woodDark);
    box(THREE, envGroup, [1.2, 0.08, 0.62], [1.8, 0.66, -0.15], wood);
    box(THREE, envGroup, [0.08, 0.62, 0.56], [1.35, 0.32, -0.15], woodDark);
    box(THREE, envGroup, [0.08, 0.62, 0.56], [2.25, 0.32, -0.15], woodDark);
    plant(-2.3, -0.5, 0.9);
  } else if (background === "home") {
    // 沙发
    box(THREE, envGroup, [2.7, 0.52, 0.9], [0, 0.36, -1.5], createMat(THREE, "#5b6f7b", { roughness: 0.86 }));
    box(THREE, envGroup, [2.7, 0.78, 0.24], [0, 0.84, -1.94], createMat(THREE, "#50646f", { roughness: 0.86 }));
    box(THREE, envGroup, [0.24, 0.62, 0.9], [-1.48, 0.58, -1.5], createMat(THREE, "#50646f", { roughness: 0.86 }));
    box(THREE, envGroup, [0.24, 0.62, 0.9], [1.48, 0.58, -1.5], createMat(THREE, "#50646f", { roughness: 0.86 }));
    box(THREE, envGroup, [0.65, 0.5, 0.16], [-0.75, 0.85, -1.78], createMat(THREE, "#8c9bb5", { roughness: 0.84 }));
    box(THREE, envGroup, [0.65, 0.5, 0.16], [0.12, 0.85, -1.78], createMat(THREE, "#9c8aa0", { roughness: 0.84 }));
    // 茶几
    box(THREE, envGroup, [1.5, 0.08, 0.6], [0.2, 0.45, 0.1], wood);
    box(THREE, envGroup, [0.08, 0.4, 0.5], [-0.45, 0.23, 0.1], woodDark);
    box(THREE, envGroup, [0.08, 0.4, 0.5], [0.85, 0.23, 0.1], woodDark);
    cylinder(THREE, envGroup, 0.08, 0.06, 0.12, [0.45, 0.55, 0.1], white, 12);
    // 落地灯
    cylinder(THREE, envGroup, 0.03, 0.045, 1.6, [-2.15, 0.8, -1.5], metal, 8);
    addMesh(THREE, envGroup, new THREE.ConeGeometry(0.32, 0.36, 18, 1, true), createMat(THREE, "#dfe5f0", { roughness: 0.7 }), [-2.15, 1.65, -1.5], [0, 0, 0], [1, 1, 1], false);
    sphere(THREE, envGroup, 0.1, [-2.15, 1.58, -1.5], warmGlass, [1, 1, 1], 12, false);
    // 挂画
    box(THREE, envGroup, [1.15, 0.8, 0.07], [1.65, 2.15, -2.7], wood, [0, 0, 0], false);
    box(THREE, envGroup, [0.96, 0.6, 0.03], [1.65, 2.15, -2.65], createMat(THREE, "#98a8bf", { roughness: 0.7 }), [0, 0, 0], false);
    plant(2.25, -1.1, 1.0);
  } else {
    // 通用剧场：幕布、聚光灯、星尘
    const curtainMat = createMat(THREE, "#33446e", { roughness: 0.88 });
    for (let index = 0; index < 6; index += 1) {
      box(THREE, envGroup, [0.55, 4.6, 0.22], [-3.3 + index * 1.32, 2.3, -2.5], curtainMat, [0, 0, 0], false);
    }
    box(THREE, envGroup, [8.8, 0.5, 0.4], [0, 3.65, -2.35], createMat(THREE, "#232f4b", { roughness: 0.85 }), [0, 0, 0], false);
    for (const x of [-1.6, 1.6]) {
      addMesh(THREE, envGroup, new THREE.ConeGeometry(1.15, 3.4, 20, 1, true), new THREE.MeshBasicMaterial({ color: "#dbe5fb", transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }), [x, 3.1, 0], [0, 0, 0], [1, 1, 1], false);
    }
    const stars = [];
    for (let index = 0; index < 26; index += 1) {
      const angle = index * 2.399;
      const radius = 1.5 + (index % 5) * 0.55;
      const star = sphere(THREE, envGroup, 0.035 + (index % 3) * 0.012, [Math.cos(angle) * radius, 1.4 + (index % 7) * 0.28, -1.0 - Math.sin(angle) * radius * 0.5], accent, [1, 1, 1], 8, false);
      stars.push(star);
    }
    envGroup.userData.stars = stars;
  }

  // 背景墙上的暖色光晕
  const glow = new THREE.PointLight(colors.accent, 10, 8, 2);
  glow.position.set(0, 2.7, -1.2);
  scene3d.add(glow);
  return { lightBulbs, floor };
}

function createStage(THREE, container, scene, callbacks = {}) {
  const width = Math.max(320, container.clientWidth || 640);
  const height = Math.max(200, container.clientHeight || 320);
  const background = scene?.background || "generic";
  const colors = ENV_COLORS[background] || ENV_COLORS.generic;
  const reducedMotion = typeof window !== "undefined"
    && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (error) {
    throw new Error("webgl-unavailable");
  }
  renderer.setPixelRatio(Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = width >= 520;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.setAttribute("aria-hidden", "true");
  container.appendChild(renderer.domElement);

  const stage = new THREE.Scene();
  stage.fog = new THREE.Fog(colors.wall, 8.5, 16);
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
  camera.position.set(0, 1.92, 6.25);
  camera.lookAt(0, 1.02, -0.1);

  const hemi = new THREE.HemisphereLight("#eef2fb", colors.floor, 1.35);
  stage.add(hemi);
  const keyLight = new THREE.DirectionalLight("#f4f6fb", 1.9);
  keyLight.position.set(-2.8, 5.2, 4.6);
  if (renderer.shadowMap.enabled) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -1;
    keyLight.shadow.bias = -0.0015;
  }
  stage.add(keyLight);
  const fillLight = new THREE.PointLight(colors.accent, 8, 10, 2);
  fillLight.position.set(2.6, 2.2, 2.4);
  stage.add(fillLight);
  const rimLight = new THREE.PointLight("#9bb7d4", 6, 9, 2);
  rimLight.position.set(-2.6, 2.4, -1.4);
  stage.add(rimLight);

  const envGroup = new THREE.Group();
  stage.add(envGroup);
  const env = buildEnvironment(THREE, stage, envGroup, background, colors);

  // 虚拟人
  const characters = (Array.isArray(scene?.characters) ? scene.characters : []).slice(0, 2);
  while (characters.length < 2) {
    characters.push({ id: characters.length === 0 ? "a" : "b", name: characters.length === 0 ? "Mia" : "Ben", role: "", gender: "neutral" });
  }
  const avatars = characters.map((character, index) => {
    const avatar = createAvatar(THREE, character, index, `${scene?.id || "scene"}-${background}`);
    const side = index === 0 ? -1 : 1;
    avatar.root.position.set(side * 1.15, 0, 0.12);
    avatar.root.rotation.y = side * -0.2;
    avatar.baseRotZ = avatar.root.rotation.z;
    stage.add(avatar.root);
    return avatar;
  });

  // 用户站位光环
  const userRingMat = new THREE.MeshBasicMaterial({ color: "#bfd0f2", transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const userRing = addMesh(THREE, stage, new THREE.RingGeometry(0.34, 0.41, 32), userRingMat, [0, 0.03, 1.45], [-Math.PI / 2, 0, 0], [1, 1, 1], false);
  const userDotMat = new THREE.MeshBasicMaterial({ color: "#eef3ff", transparent: true, opacity: 0.75, depthWrite: false });
  const userDot = sphere(THREE, stage, 0.055, [0, 0.2, 1.45], userDotMat, [1, 1, 1], 12, false);

  // 漂浮微尘
  const dustGeo = new THREE.BufferGeometry();
  const dustCount = 42;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let index = 0; index < dustCount; index += 1) {
    dustPositions[index * 3] = (Math.sin(index * 12.7) * 0.5) * 5.2;
    dustPositions[index * 3 + 1] = 0.4 + ((index * 0.37) % 3);
    dustPositions[index * 3 + 2] = -1.8 + ((index * 0.53) % 2.8);
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({ color: "#dfe8ff", size: 0.028, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const dust = new THREE.Points(dustGeo, dustMat);
  stage.add(dust);

  const stateRef = {
    speakingId: null,
    mood: "idle",
    tone: "neutral",
  };
  const gestureRef = { name: "", at: 0 };
  const pointer = { x: 0, y: 0 };

  const gestureFromTone = (tone) => {
    switch (String(tone || "").toLowerCase()) {
      case "happy":
      case "laugh":
        return "bounce";
      case "curious":
        return "tilt";
      case "surprised":
        return "open";
      case "apologetic":
        return "bow";
      case "playful":
      case "warm":
        return "explain";
      case "polite":
        return "open";
      case "serious":
      case "loud":
        return "point";
      default:
        return "explain";
    }
  };

  const api = {
    setState(next = {}) {
      const prevSpeaker = stateRef.speakingId;
      if (Object.prototype.hasOwnProperty.call(next, "speakingId")) stateRef.speakingId = next.speakingId || null;
      if (Object.prototype.hasOwnProperty.call(next, "mood")) stateRef.mood = next.mood || "idle";
      if (Object.prototype.hasOwnProperty.call(next, "tone")) stateRef.tone = next.tone || "neutral";
      if (stateRef.speakingId && (prevSpeaker !== stateRef.speakingId || next.resetGesture !== false)) {
        gestureRef.name = gestureFromTone(next.tone || stateRef.tone);
        gestureRef.at = performance.now() / 1000;
      }
      if (next.pointer && typeof next.pointer === "object") {
        pointer.x = Math.max(-1, Math.min(1, Number(next.pointer.x) || 0));
        pointer.y = Math.max(-1, Math.min(1, Number(next.pointer.y) || 0));
      }
    },
  };

  const clock = { last: performance.now() };
  let rafId = 0;
  const lookTmp = new THREE.Vector3();

  const animate = (now) => {
    rafId = requestAnimationFrame(animate);
    if (typeof document !== "undefined" && document.hidden) return;
    const t = now / 1000;
    const dt = Math.min(0.05, (now - clock.last) / 1000 || 0.016);
    clock.last = now;
    const mood = stateRef.mood;
    const speaker = stateRef.speakingId;
    const motion = reducedMotion ? 0.25 : 1;

    for (let index = 0; index < avatars.length; index += 1) {
      const avatar = avatars[index];
      const id = avatar.character.id || (index === 0 ? "a" : "b");
      const isSpeaking = speaker === id;
      const otherSpeaking = speaker && speaker !== "user" && speaker !== id;
      const speakTarget = isSpeaking ? 1 : 0;
      avatar.talk += (speakTarget - avatar.talk) * Math.min(1, dt * 9);

      const other = avatars[1 - index];
      const side = index === 0 ? -1 : 1;
      // 身体呼吸与情绪弹跳
      const breathe = Math.sin(t * 1.7 + avatar.phase) * 0.012 * motion;
      const happyBounce = ["correct", "complete"].includes(mood) ? Math.abs(Math.sin(t * 4.2 + avatar.phase)) * 0.035 * motion : 0;
      avatar.body.position.y = breathe + happyBounce + (avatar.root.userData.baseY || 0);
      avatar.root.scale.setScalar(1 + (mood === "correct" ? 0.012 : 0));

      // 头部：看向说话者 / 用户 / 对方
      let headY = Math.sin(t * 0.7 + avatar.phase) * 0.08 * motion;
      let headX = Math.sin(t * 1.1 + avatar.phase * 1.3) * 0.025 * motion;
      if (mood === "waiting") {
        headY = side * -0.06 + Math.sin(t * 0.8 + avatar.phase) * 0.04 * motion;
        headX = 0.02;
      } else if (isSpeaking) {
        const toUser = mood === "feedback" || stateRef.tone === "curious" || stateRef.tone === "polite";
        headY = toUser ? side * -0.05 : -side * 0.24;
        headX = stateRef.tone === "thinking" ? -0.08 : 0.03;
      } else if (otherSpeaking) {
        headY = -side * 0.34;
        headX = -0.02;
      } else if (mood === "thinking" || mood === "evaluating") {
        headY = side * 0.12;
        headX = -0.12;
      } else if (mood === "wrong") {
        headY = side * -0.12;
        headX = 0.06;
      } else if (mood === "correct" || mood === "complete") {
        headY = Math.sin(t * 3.2 + avatar.phase) * 0.08;
        headX = -0.04;
      }
      if (!reducedMotion && mood !== "waiting" && !isSpeaking && !otherSpeaking) {
        headY += pointer.x * 0.22;
        headX += pointer.y * 0.08;
      }
      avatar.head.rotation.y += (headY - avatar.head.rotation.y) * Math.min(1, dt * 6);
      avatar.head.rotation.x += (headX - avatar.head.rotation.x) * Math.min(1, dt * 6);
      avatar.head.rotation.z = Math.sin(t * 1.3 + avatar.phase * 2) * 0.02 * motion + (mood === "wrong" ? side * 0.08 : 0);

      // 眨眼
      const blinkCycle = (t + avatar.blinkOffset) % 4.6;
      const blink = blinkCycle > 4.42 ? 0.12 : 1;
      avatar.eyeLeft.scale.y = 1.1 * blink;
      avatar.eyeRight.scale.y = 1.1 * blink;

      // 眉毛情绪
      let browY = 0.235;
      let browTilt = 0;
      if (mood === "thinking" || mood === "evaluating") {
        browY = 0.252;
        browTilt = 0.16;
      } else if (mood === "correct" || mood === "complete" || stateRef.tone === "happy") {
        browY = 0.248;
      } else if (mood === "wrong") {
        browTilt = -0.22;
        browY = 0.226;
      } else if (stateRef.tone === "curious" && isSpeaking) {
        browY = 0.256;
        browTilt = 0.05;
      }
      avatar.browLeft.position.y += (browY - avatar.browLeft.position.y) * Math.min(1, dt * 8);
      avatar.browRight.position.y += (browY - avatar.browRight.position.y) * Math.min(1, dt * 8);
      avatar.browLeft.rotation.z = 0.08 + browTilt;
      avatar.browRight.rotation.z = -0.08 - browTilt;

      // 嘴巴：说话开合 / 微笑 / 思考
      if (avatar.talk > 0.04) {
        const open = 0.45 + Math.abs(Math.sin(t * 12.5 + avatar.phase * 3)) * 1.5;
        avatar.mouth.scale.x = 1 + Math.sin(t * 7 + avatar.phase) * 0.18;
        avatar.mouth.scale.y = open * avatar.talk + 0.4 * (1 - avatar.talk);
        avatar.mouth.position.y = 0.045 - (avatar.talk * 0.012);
      } else if (mood === "correct" || mood === "complete" || ["happy", "laugh", "warm", "playful"].includes(stateRef.tone)) {
        avatar.mouth.scale.x = 1.35;
        avatar.mouth.scale.y = 0.72;
        avatar.mouth.position.y = 0.056;
      } else if (mood === "wrong" && speaker === id) {
        avatar.mouth.scale.x = 0.8;
        avatar.mouth.scale.y = 1.1;
        avatar.mouth.position.y = 0.04;
      } else if (mood === "thinking" || mood === "evaluating") {
        avatar.mouth.scale.x = 0.75;
        avatar.mouth.scale.y = 0.42;
        avatar.mouth.position.y = 0.045;
      } else {
        avatar.mouth.scale.x = 1;
        avatar.mouth.scale.y = 0.58;
        avatar.mouth.position.y = 0.045;
      }

      // 手臂动作
      const armTarget = { leftZ: -0.14, rightZ: 0.14, leftX: 0, rightX: 0, foreL: -0.12, foreR: -0.12 };
      if (isSpeaking) {
        const gesture = gestureRef.name;
        const since = t - gestureRef.at;
        const sway = Math.sin(t * 4.2 + avatar.phase) * 0.08;
        if (gesture === "wave" || gesture === "open") {
          armTarget.rightZ = 0.82 + Math.sin(t * 7) * 0.12 * motion;
          armTarget.rightX = -0.45;
          armTarget.foreR = -0.75 + Math.sin(t * 7 + 1) * 0.16 * motion;
        } else if (gesture === "point") {
          armTarget.rightZ = 0.62;
          armTarget.rightX = -1.05;
          armTarget.foreR = -0.25;
        } else if (gesture === "bounce") {
          armTarget.leftZ = -0.42;
          armTarget.rightZ = 0.42;
          armTarget.foreL = -0.6 - Math.abs(Math.sin(t * 5)) * 0.2 * motion;
          armTarget.foreR = -0.6 - Math.abs(Math.sin(t * 5)) * 0.2 * motion;
        } else if (gesture === "explain") {
          armTarget.rightZ = 0.34 + sway * motion;
          armTarget.rightX = -0.36;
          armTarget.foreR = -0.55 + sway * 1.4 * motion;
          armTarget.leftZ = -0.2;
          armTarget.leftX = -0.12;
          armTarget.foreL = -0.28;
        } else if (gesture === "bow") {
          armTarget.leftZ = -0.2;
          armTarget.rightZ = 0.2;
          armTarget.foreL = -0.55;
          armTarget.foreR = -0.55;
        } else {
          armTarget.rightZ = 0.26 + sway * motion;
          armTarget.foreR = -0.42;
        }
        // 说话久了自然放下一点
        if (since > 3.4) {
          armTarget.rightZ *= 0.55;
          armTarget.foreR = -0.24;
        }
      } else if (otherSpeaking) {
        armTarget.leftZ = -0.18;
        armTarget.rightZ = 0.18;
        armTarget.foreL = -0.25;
        armTarget.foreR = -0.25;
      } else if (mood === "correct" || mood === "complete") {
        armTarget.leftZ = -0.32 + Math.sin(t * 5 + avatar.phase) * 0.05 * motion;
        armTarget.rightZ = 0.32 - Math.sin(t * 5 + avatar.phase) * 0.05 * motion;
        armTarget.foreL = -0.6;
        armTarget.foreR = -0.6;
      } else if (mood === "wrong" && speaker === id) {
        armTarget.rightZ = 0.3 + Math.sin(t * 3) * 0.04 * motion;
        armTarget.rightX = -0.5;
        armTarget.foreR = -0.9;
      } else if (mood === "thinking" || mood === "evaluating") {
        armTarget.rightZ = 0.08;
        armTarget.rightX = -0.7;
        armTarget.foreR = -1.25;
      } else if (mood === "waiting") {
        armTarget.leftZ = -0.18;
        armTarget.rightZ = 0.18;
        armTarget.foreL = -0.35;
        armTarget.foreR = -0.35;
      }
      const lerp = Math.min(1, dt * 7);
      avatar.leftArm.shoulder.rotation.z += (armTarget.leftZ - avatar.leftArm.shoulder.rotation.z) * lerp;
      avatar.rightArm.shoulder.rotation.z += (armTarget.rightZ - avatar.rightArm.shoulder.rotation.z) * lerp;
      avatar.leftArm.shoulder.rotation.x += (armTarget.leftX - avatar.leftArm.shoulder.rotation.x) * lerp;
      avatar.rightArm.shoulder.rotation.x += (armTarget.rightX - avatar.rightArm.shoulder.rotation.x) * lerp;
      avatar.leftArm.elbow.rotation.x += (armTarget.foreL - avatar.leftArm.elbow.rotation.x) * lerp;
      avatar.rightArm.elbow.rotation.x += (armTarget.foreR - avatar.rightArm.elbow.rotation.x) * lerp;
      // 倾听时轻微点头
      if (otherSpeaking) {
        avatar.body.rotation.x = Math.sin(t * 2.4 + avatar.phase) * 0.015 * motion;
      } else {
        avatar.body.rotation.x += (0 - avatar.body.rotation.x) * lerp;
      }
      avatar.root.rotation.z = avatar.baseRotZ;
    }

    // 用户光环脉冲
    const waiting = mood === "waiting" || mood === "feedback" || mood === "wrong";
    const ringScale = 1 + (waiting ? Math.sin(t * 2.6) * 0.08 * motion : 0);
    userRing.scale.setScalar(ringScale);
    userRingMat.opacity = waiting ? 0.45 + Math.sin(t * 2.6) * 0.2 : 0.25;
    userRingMat.color.set(mood === "correct" ? "#9fe0b0" : mood === "wrong" ? "#f0b3a3" : "#bfd0f2");
    userDot.position.y = 0.2 + Math.sin(t * 1.8) * 0.035 * motion;
    userDotMat.opacity = waiting ? 0.85 : 0.45;

    // 灯光微动与星尘
    fillLight.intensity = 7.5 + Math.sin(t * 1.2) * 1.1;
    if (env.lightBulbs?.length) {
      env.lightBulbs.forEach((bulb, index) => {
        bulb.position.y = (bulb.userData.baseY ?? 3.0) + Math.sin(t * 2 + index * 1.7) * 0.018 * motion;
      });
    }
    if (envGroup.userData.stars?.length) {
      envGroup.userData.stars.forEach((star, index) => {
        star.material.emissiveIntensity = 0.4 + Math.sin(t * 1.7 + index) * 0.2;
      });
    }
    dust.rotation.y = t * 0.02 * motion;
    dust.position.y = Math.sin(t * 0.6) * 0.08 * motion;

    // 相机缓慢推拉，不抢戏
    if (!reducedMotion) {
      const activeIndex = avatars.findIndex((avatar) => (avatar.character.id || "") === speaker);
      const targetX = activeIndex >= 0 && speaker !== "user" ? (activeIndex === 0 ? -0.28 : 0.28) : Math.sin(t * 0.28) * 0.16;
      camera.position.x += (targetX - camera.position.x) * Math.min(1, dt * 1.5);
      camera.position.y = 1.92 + Math.sin(t * 0.34) * 0.035;
      camera.position.z = 6.25 + Math.sin(t * 0.22) * 0.08;
      camera.lookAt(0, 1.02, -0.1);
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
    api.setState({ pointer: {
      x: ((event.clientX - rect.left) / rect.width - 0.5) * 2,
      y: ((event.clientY - rect.top) / rect.height - 0.5) * 2,
    } });
  };
  const onPointerLeave = () => api.setState({ pointer: { x: 0, y: 0 } });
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
        materials.forEach((material) => material?.dispose?.());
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

function CssStageFallback({ scene, speakingId, mood, language }) {
  const characters = useMemo(() => {
    const list = Array.isArray(scene?.characters) ? scene.characters.slice(0, 2) : [];
    while (list.length < 2) {
      list.push({ id: list.length === 0 ? "a" : "b", name: list.length === 0 ? "Mia" : "Ben", role: "" });
    }
    return list;
  }, [scene?.characters]);
  const activeCharacter = characters.find((character) => character.id === speakingId) || null;
  const moodLabel = mood === "waiting" || mood === "feedback" ? "等你开口" : mood === "evaluating" || mood === "thinking" ? "正在理解你" : mood === "wrong" ? "互动暂停" : activeCharacter ? "正在交流" : "场景就绪";
  return (
    <div className="theater-css-stage absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="theater-css-floor" />
      <div className="theater-css-curtain theater-css-curtain-left" />
      <div className="theater-css-curtain theater-css-curtain-right" />
      <div className="theater-css-spot" />
      <div className="absolute inset-x-0 bottom-0 top-0 flex items-end justify-center gap-10 pb-8 sm:gap-20">
        {characters.map((character, index) => {
          const speaking = speakingId === character.id;
          return (
            <div
              key={character.id || index}
              className={cn(
                "theater-css-avatar relative flex flex-col items-center",
                speaking && "is-speaking",
                mood === "wrong" && "is-paused"
              )}
            >
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-white/35 bg-gradient-to-br from-[#f1e0d0] to-[#cfb7a2] shadow-[0_12px_28px_rgba(0,0,0,0.32)] sm:h-24 sm:w-24">
                <div className="absolute -top-2 left-2 right-2 h-9 rounded-t-full bg-[#2f3444]" />
                <div className="mt-3 flex gap-2">
                  <span className="h-2 w-2 rounded-full bg-stone-900" />
                  <span className="h-2 w-2 rounded-full bg-stone-900" />
                </div>
                <span className={cn("absolute bottom-4 h-1.5 w-4 rounded-full bg-[#8f3d42]", speaking && "theater-css-mouth")} />
              </div>
              <div className="mt-2 rounded-xl bg-white/12 px-2.5 py-1 text-center text-[10px] font-medium text-white backdrop-blur-sm">
                {character.name}
                <span className="block text-[8px] font-normal text-white/60">{character.role}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/25 px-3 py-1 text-[9px] text-white/75 backdrop-blur">
        {theaterLanguageMeta(language).label} · 3D 舞台 · {moodLabel}
      </div>
    </div>
  );
}

export default function TheaterStage3D({
  scene,
  speakingId = null,
  mood = "idle",
  tone = "neutral",
  className = "",
}) {
  const containerRef = useRef(null);
  const apiRef = useRef(null);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  const background = scene?.background || "generic";
  const backdrop = STAGE_BACKDROPS[background] || STAGE_BACKDROPS.generic;
  const characterSignature = (Array.isArray(scene?.characters) ? scene.characters : [])
    .map((character) => `${character?.id}:${character?.name}:${character?.gender}:${character?.look || ""}`)
    .join("|");
  const stageKey = `${scene?.id || "scene"}::${background}::${characterSignature}`;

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
          cleanup = createStage(THREE, containerRef.current, sceneRef.current, {});
          apiRef.current = cleanup.api;
          apiRef.current.setState({ speakingId, mood, tone });
          setReady(true);
        } catch (error) {
          console.warn("[theater] 3D 舞台初始化失败，切换为平面舞台:", error?.message || error);
          if (!cancelled) setFailed(true);
        }
      })
      .catch((error) => {
        console.warn("[theater] Three.js 加载失败，切换为平面舞台:", error?.message || error);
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
    // stageKey 捕获场景结构变化；speakingId/mood 由下方独立 effect 更新，避免重建整个舞台。
  }, [stageKey]);

  useEffect(() => {
    apiRef.current?.setState({ speakingId, mood, tone, resetGesture: true });
  }, [speakingId, mood, tone]);

  return (
    <div
      className={cn("theater-stage relative h-full w-full overflow-hidden", className)}
      style={{ background: backdrop }}
    >
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />
      {(!ready || failed) && (
        <CssStageFallback scene={scene} speakingId={speakingId} mood={mood} language={scene?.language} />
      )}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,transparent_35%,rgba(14,10,18,0.42)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/35 to-transparent" />
    </div>
  );
}
