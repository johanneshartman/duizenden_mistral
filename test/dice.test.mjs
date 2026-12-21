import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../js/vendor/three.module.js';
import { quaternionForValue, FACE_VALUES, FACE_NORMALS } from '../js/dice3d.js';

test('tegenoverliggende zijden van een dobbelsteen tellen op tot 7', () => {
  assert.equal(FACE_VALUES.length, 6);
  assert.deepEqual([...FACE_VALUES].sort(), [1, 2, 3, 4, 5, 6]);
  assert.equal(FACE_VALUES[0] + FACE_VALUES[1], 7);
  assert.equal(FACE_VALUES[2] + FACE_VALUES[3], 7);
  assert.equal(FACE_VALUES[4] + FACE_VALUES[5], 7);
});

test('elke oogwaarde komt met de juiste oriëntatie bovenaan te liggen', () => {
  const up = new THREE.Vector3(0, 1, 0);
  for (let value = 1; value <= 6; value += 1) {
    for (const yaw of [0, 1.3, 4.2]) {
      const quaternion = quaternionForValue(value, yaw);
      const normal = FACE_NORMALS[FACE_VALUES.indexOf(value)].clone().applyQuaternion(quaternion);
      assert.ok(
        normal.distanceTo(up) < 1e-9,
        `waarde ${value} (yaw ${yaw}) ligt niet bovenaan: ${normal.toArray()}`,
      );
    }
  }
});

test('yaw roteert om de verticale as zonder de bovenkant te wijzigen', () => {
  const up = new THREE.Vector3(0, 1, 0);
  const base = quaternionForValue(4, 0);
  const rotated = quaternionForValue(4, 2.1);
  const normalBase = FACE_NORMALS[FACE_VALUES.indexOf(4)].clone().applyQuaternion(base);
  const normalRotated = FACE_NORMALS[FACE_VALUES.indexOf(4)].clone().applyQuaternion(rotated);
  assert.ok(normalBase.distanceTo(up) < 1e-9);
  assert.ok(normalRotated.distanceTo(up) < 1e-9);
  assert.ok(base.angleTo(rotated) > 0.5);
});
