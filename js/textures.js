import * as THREE from './vendor/three.module.js';

const PIP_LAYOUT = {
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
  6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
};

export function createPipTextures(size = 256) {
  const textures = {};
  for (let value = 1; value <= 6; value += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f6f1e7';
    ctx.fillRect(0, 0, size, size);
    const shading = ctx.createRadialGradient(size / 2, size / 2, size * 0.15, size / 2, size / 2, size * 0.8);
    shading.addColorStop(0, 'rgba(255, 255, 255, 0)');
    shading.addColorStop(1, 'rgba(60, 45, 20, 0.14)');
    ctx.fillStyle = shading;
    ctx.fillRect(0, 0, size, size);

    const pipColor = value === 1 ? '#b03a2e' : '#20242b';
    const radius = size * 0.085;
    for (const [x, y] of PIP_LAYOUT[value]) {
      ctx.beginPath();
      ctx.arc(x * size, y * size, radius, 0, Math.PI * 2);
      ctx.fillStyle = pipColor;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x * size - radius * 0.3, y * size - radius * 0.3, radius * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    textures[value] = texture;
  }
  return textures;
}
