import * as THREE from './vendor/three.module.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { createPipTextures } from './textures.js';

export const FACE_VALUES = [3, 4, 1, 6, 2, 5];
export const FACE_NORMALS = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
];

const UP = new THREE.Vector3(0, 1, 0);
const DIE_SIZE = 1;
const TABLE_Y = 0.2;
const POOL_Z = 0.5;
const ASIDE_Z = -2.2;
const SLOT_SPACING = 1.3;

export function quaternionForValue(value, yaw = Math.random() * Math.PI * 2) {
  const normal = FACE_NORMALS[FACE_VALUES.indexOf(value)];
  const base = new THREE.Quaternion().setFromUnitVectors(normal, UP);
  const yawQuaternion = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
  return yawQuaternion.multiply(base);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

class Die {
  constructor(mesh, materials, index) {
    this.mesh = mesh;
    this.materials = materials;
    this.index = index;
    this.value = 1;
    this.selected = false;
    this.anim = null;
  }
}

export class DiceTable {
  constructor(container, { onDieClick } = {}) {
    this.container = container;
    this.onDieClick = onDieClick ?? (() => {});
    this.poolDice = [];
    this.asideDiceList = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d1220);
    this.scene.fog = new THREE.Fog(0x0d1220, 15, 28);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    this.camera.position.set(0, 8.4, 8.8);
    this.camera.lookAt(0, 0, -0.4);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.buildLights();
    this.buildTable();
    this.buildDice();

    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.update());

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    this.renderer.domElement.addEventListener('pointerdown', (event) => this.handlePointer(event));
  }

  buildLights() {
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.45));
    this.scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1a2030, 0.5));

    const key = new THREE.DirectionalLight(0xfff2dd, 2.2);
    key.position.set(4, 10, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    key.shadow.bias = -0.0004;
    this.scene.add(key);

    const rim = new THREE.PointLight(0x7a5cff, 30, 30);
    rim.position.set(-6, 5, -6);
    this.scene.add(rim);

    const fill = new THREE.PointLight(0x2ea8ff, 20, 30);
    fill.position.set(6, 4, -4);
    this.scene.add(fill);
  }

  buildTable() {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(5.4, 5.7, 0.5, 64),
      new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.7, metalness: 0.2 }),
    );
    base.position.y = -0.05;
    base.receiveShadow = true;
    this.scene.add(base);

    const felt = new THREE.Mesh(
      new THREE.CylinderGeometry(5.1, 5.1, 0.12, 64),
      new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.95 }),
    );
    felt.position.y = 0.14;
    felt.receiveShadow = true;
    this.scene.add(felt);
  }

  buildDice() {
    const geometry = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, 0.12);
    const textures = createPipTextures();
    this.dice = [];
    for (let index = 0; index < 6; index += 1) {
      const materials = FACE_VALUES.map((value) => new THREE.MeshStandardMaterial({
        map: textures[value],
        roughness: 0.32,
        metalness: 0.08,
        emissive: new THREE.Color(0x000000),
      }));
      const mesh = new THREE.Mesh(geometry, materials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const die = new Die(mesh, materials, index);
      die.value = 1 + (index % 6);
      mesh.quaternion.copy(quaternionForValue(die.value));
      mesh.position.set(0, -5, 0);
      mesh.visible = false;
      this.scene.add(mesh);
      this.dice.push(die);
    }
    this.poolDice = [...this.dice];
  }

  poolSlot(index, count) {
    const x = (index - (count - 1) / 2) * SLOT_SPACING;
    return new THREE.Vector3(x, TABLE_Y + DIE_SIZE / 2, POOL_Z);
  }

  asideSlot(index, count) {
    const x = (index - (count - 1) / 2) * SLOT_SPACING;
    return new THREE.Vector3(x, TABLE_Y + DIE_SIZE / 2, ASIDE_Z);
  }

  prepareTurn() {
    this.dice.forEach((die, index) => {
      die.anim = null;
      die.selected = false;
      die.mesh.visible = true;
      die.mesh.position.copy(this.poolSlot(index, 6));
      die.value = 1 + Math.floor(Math.random() * 6);
      die.mesh.quaternion.copy(quaternionForValue(die.value));
      this.setDieHighlight(die, 'none');
    });
    this.poolDice = [...this.dice];
    this.asideDiceList = [];
  }

  async rollPool(values) {
    if (values.length === 0) return;
    while (this.poolDice.length < values.length && this.asideDiceList.length > 0) {
      this.poolDice.push(this.asideDiceList.shift());
    }
    const animations = [];
    const count = Math.min(this.poolDice.length, values.length);
    for (let slot = 0; slot < count; slot += 1) {
      const die = this.poolDice[slot];
      die.selected = false;
      this.setDieHighlight(die, 'none');
      animations.push(this.animateDie(die, {
        to: this.poolSlot(slot, values.length),
        value: values[slot],
        duration: 1.15,
        delay: slot * 0.07,
        roll: true,
      }));
    }
    await Promise.all(animations);
  }

  async moveAside(indices) {
    const moving = indices.map((index) => this.poolDice[index]).filter(Boolean);
    const remaining = this.poolDice.filter((_, index) => !indices.includes(index));
    const previousAsideCount = this.asideDiceList.length;
    this.poolDice = remaining;
    this.asideDiceList.push(...moving);
    for (const die of this.dice) {
      die.selected = false;
      this.setDieHighlight(die, 'none');
    }

    const animations = [];
    moving.forEach((die, slot) => {
      animations.push(this.animateDie(die, {
        to: this.asideSlot(previousAsideCount + slot, this.asideDiceList.length),
        value: die.value,
        duration: 0.55,
        delay: slot * 0.05,
        roll: false,
      }));
    });
    this.asideDiceList.forEach((die, slot) => {
      if (slot < previousAsideCount) {
        animations.push(this.animateDie(die, {
          to: this.asideSlot(slot, this.asideDiceList.length),
          value: die.value,
          duration: 0.45,
          roll: false,
        }));
      }
    });
    remaining.forEach((die, slot) => {
      animations.push(this.animateDie(die, {
        to: this.poolSlot(slot, remaining.length),
        value: die.value,
        duration: 0.45,
        roll: false,
      }));
    });
    await Promise.all(animations);
    this.applySelectionLift();
  }

  animateDie(die, { to, value, duration = 0.6, delay = 0, roll = false }) {
    const mesh = die.mesh;
    if (roll) die.value = value;
    const endQuaternion = quaternionForValue(die.value);
    mesh.visible = true;
    return new Promise((resolve) => {
      die.anim = {
        t: -delay,
        duration,
        startPos: mesh.position.clone(),
        endPos: to.clone(),
        startQuat: mesh.quaternion.clone(),
        endQuat: endQuaternion,
        roll,
        axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        speed: 7 + Math.random() * 7,
        arc: roll ? 2.2 + Math.random() * 1.6 : 0.5,
        phase: roll ? 'flight' : 'move',
        settlePos: null,
        settleQuat: null,
        resolve,
      };
    });
  }

  update() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    for (const die of this.dice) {
      if (die.anim) this.stepDie(die, dt);
    }
    this.renderer.render(this.scene, this.camera);
  }

  stepDie(die, dt) {
    const anim = die.anim;
    anim.t += dt;
    if (anim.t < 0) return;
    const p = Math.min(anim.t / anim.duration, 1);
    const mesh = die.mesh;

    if (anim.phase === 'flight' && p < 0.68) {
      const f = p / 0.68;
      mesh.position.lerpVectors(anim.startPos, anim.endPos, f);
      mesh.position.y += Math.sin(f * Math.PI) * anim.arc;
      const tumble = new THREE.Quaternion().setFromAxisAngle(anim.axis, anim.speed * dt);
      mesh.quaternion.multiply(tumble);
      return;
    }

    if (anim.phase === 'flight') {
      anim.phase = 'settle';
      anim.settlePos = mesh.position.clone();
      anim.settleQuat = mesh.quaternion.clone();
    }

    if (anim.phase === 'move') {
      const e = easeInOut(p);
      mesh.position.lerpVectors(anim.startPos, anim.endPos, e);
      mesh.position.y += Math.sin(p * Math.PI) * anim.arc;
      mesh.quaternion.slerpQuaternions(anim.startQuat, anim.endQuat, e);
    } else {
      const f = Math.min((p - 0.68) / 0.32, 1);
      const e = easeOutCubic(f);
      mesh.position.lerpVectors(anim.settlePos, anim.endPos, e);
      mesh.position.y += Math.sin(f * Math.PI) * 0.16;
      mesh.quaternion.slerpQuaternions(anim.settleQuat, anim.endQuat, e);
    }

    if (p >= 1) {
      mesh.position.copy(anim.endPos);
      mesh.quaternion.copy(anim.endQuat);
      die.anim = null;
      anim.resolve();
    }
  }

  setHighlights(scoringIndices, selectedIndices) {
    const scoring = scoringIndices ?? new Set();
    const selected = selectedIndices ?? new Set();
    this.poolDice.forEach((die, slot) => {
      die.selected = selected.has(slot);
      const mode = selected.has(slot) ? 'selected' : scoring.has(slot) ? 'scoring' : 'none';
      this.setDieHighlight(die, mode);
    });
    this.applySelectionLift();
  }

  clearHighlights() {
    for (const die of this.dice) {
      die.selected = false;
      this.setDieHighlight(die, 'none');
    }
    this.applySelectionLift();
  }

  setDieHighlight(die, mode) {
    const color = mode === 'selected' ? 0xffb930 : mode === 'scoring' ? 0xffffff : 0x000000;
    const intensity = mode === 'selected' ? 0.55 : mode === 'scoring' ? 0.22 : 0;
    for (const material of die.materials) {
      material.emissive.setHex(color);
      material.emissiveIntensity = intensity;
    }
  }

  applySelectionLift() {
    for (const die of this.poolDice) {
      if (!die.anim) {
        die.mesh.position.y = TABLE_Y + DIE_SIZE / 2 + (die.selected ? 0.22 : 0);
      }
    }
  }

  handlePointer(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = this.poolDice.filter((die) => !die.anim).map((die) => die.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      const die = this.poolDice.find((candidate) => candidate.mesh === hits[0].object);
      if (die) this.onDieClick(this.poolDice.indexOf(die));
    }
  }

  resize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.fov = width / height < 1 ? 56 : 42;
    this.camera.updateProjectionMatrix();
  }
}
