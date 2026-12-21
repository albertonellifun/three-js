/* Cannon.js 0.6.2 — positions and impulse application points are in world space. */
(function () {
'use strict';

const FLOOR = 1, TARGET = 2, BALL = 4, DEBRIS = 8;

class Physics {
  constructor(scene) {
    if (!window.CANNON || CANNON.version !== '0.6.2') {
      throw new Error('Cannon.js 0.6.2 is not available.');
    }
    this.scene = scene;
    const world = this.world = new CANNON.World();
    world.gravity.set(0, -9.82, 0);
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.allowSleep = true;
    world.solver.iterations = 12;
    world.solver.tolerance = .001;
    world.defaultContactMaterial.friction = .62;
    world.defaultContactMaterial.restitution = .06;
    const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    floor.collisionFilterGroup = FLOOR;
    floor.collisionFilterMask = TARGET | BALL | DEBRIS;
    world.addBody(floor);

    this.items = [];
    this.projectiles = [];
    this.fragments = [];
    this.fixed = 1 / 120;
    this.shotStep = this.fixed / 2;
    this.acc = 0;
    this.speed = 42;
    this.radius = .245;
    this.localPoint = new CANNON.Vec3();
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(this.radius, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0x26212a, metalness: .78, roughness: .28 })
    );
    this.ball.castShadow = true;
  }

  register(list, mesh, body, group, mask) {
    body.position.copy(mesh.position);
    body.quaternion.copy(mesh.quaternion);
    body.collisionFilterGroup = group;
    body.collisionFilterMask = mask;
    this.world.addBody(body);
    this.scene.add(mesh);
    const item = { mesh, body, age: 0 };
    list.push(item);
    return item;
  }

  addTarget(mesh, type) {
    const barrel = type === 'tnt';
    const body = new CANNON.Body({ mass: barrel ? 4 : 3, linearDamping: .24, angularDamping: .34 });
    if (barrel) {
      // The cylinder axis in r062 is Z, not Y.
      const upright = new CANNON.Quaternion();
      upright.setFromEuler(-Math.PI / 2, 0, 0);
      body.addShape(new CANNON.Cylinder(.61, .61, 1.24, 12), new CANNON.Vec3(), upright);
    } else {
      body.addShape(new CANNON.Box(new CANNON.Vec3(.79, .52, .56)));
    }
    const item = this.register(this.items, mesh, body, TARGET, FLOOR | TARGET | BALL);
    item.type = type;
    item.health = type === 'rare' ? 45 : 32;
    body.sleepSpeedLimit = .18;
    body.sleepTimeLimit = .55;
    body.sleep();
    body.addEventListener('collide', event => {
      const other = event.body, c = event.contact;
      const speed = Math.abs(c.getImpactVelocityAlongNormal());
      const energy = .5 * speed * speed / (body.invMass + other.invMass);
      const direct = other.collisionFilterGroup === BALL;
      if (energy < 5 && !direct) return;
      if (item.hit && (item.hit.direct || (!direct && energy <= item.hit.energy))) return;
      const offset = c.bi === body ? c.ri : c.rj;
      item.hit = { energy, direct, point: body.position.vadd(offset) };
      if (barrel && direct) {
        const shot = this.projectiles.find(p => p.body === other);
        if (shot) shot.spent = true;
      }
    });
    return item;
  }

  launchVelocity(velocity) {
    // PlayerCannon adds a fixed vertical assist to its 19-unit shot. Scale both
    // components together so the sight and the actual launch use the same arc.
    return velocity.multiplyScalar(this.speed / 19);
  }

  // Sample the ball's volume, not just its center ray, against each rotated target.
  touchesTarget(point) {
    const local = this.localPoint;
    for (const { body, type } of this.items) {
      if (body.position.distanceSquared(point) > (body.boundingRadius + this.radius) ** 2) continue;
      body.pointToLocalFrame(point, local);
      let distanceSquared;
      if (type === 'tnt') {
        distanceSquared = Math.max(0, Math.hypot(local.x, local.z) - .61) ** 2 +
          Math.max(0, Math.abs(local.y) - .62) ** 2;
      } else {
        const h = body.shapes[0].halfExtents;
        distanceSquared = Math.max(0, Math.abs(local.x) - h.x) ** 2 +
          Math.max(0, Math.abs(local.y) - h.y) ** 2 + Math.max(0, Math.abs(local.z) - h.z) ** 2;
      }
      if (distanceSquared <= this.radius ** 2) return true;
    }
    return false;
  }

  addProjectile(position, velocity) {
    const mesh = this.ball.clone();
    mesh.position.copy(position);
    const body = new CANNON.Body({ mass: 9, shape: new CANNON.Sphere(this.radius), linearDamping: 0 });
    body.velocity.copy(this.launchVelocity(velocity));
    return this.register(this.projectiles, mesh, body, BALL, FLOOR | TARGET);
  }

  addFragment(mesh, size, velocity, mass = .18, life = 2.2) {
    if (this.fragments.length >= 56) this.remove(this.fragments, this.fragments[0]);
    const body = new CANNON.Body({
      mass, shape: new CANNON.Box(new CANNON.Vec3(size.x / 2, size.y / 2, size.z / 2)),
      linearDamping: .32, angularDamping: .4
    });
    body.velocity.copy(velocity);
    body.angularVelocity.set(Math.random() * 22 - 11, Math.random() * 20, Math.random() * 25 - 12);
    this.register(this.fragments, mesh, body, DEBRIS, FLOOR).life = life;
  }

  remove(list, item) {
    this.world.removeBody(item.body);
    this.scene.remove(item.mesh);
    list.splice(list.indexOf(item), 1);
  }

  reset() {
    for (const list of [this.items, this.projectiles, this.fragments]) {
      while (list.length) this.remove(list, list[list.length - 1]);
    }
    this.acc = 0;
  }

  step(dt, level) {
    this.acc += Math.min(dt, .1);
    while (this.acc >= this.fixed) {
      // r062 sphere/convex contacts can miss a face if the center crosses it
      // in one step. Keep fast shots' travel below one radius per substep.
      const fast = this.projectiles.some(p => p.body.velocity.length() * this.fixed > this.radius);
      const step = fast ? this.shotStep : this.fixed;
      for (let i = 0; i < (fast ? 2 : 1); i++) {
        this.world.step(step);
        // Only mutate the world after the solver has finished iterating contacts.
        level.resolve(step);
        for (let j = this.projectiles.length - 1; j >= 0; j--) {
          const shot = this.projectiles[j];
          if (shot.spent) this.remove(this.projectiles, shot);
        }
      }
      this.acc -= this.fixed;
    }
    for (const list of [this.items, this.projectiles, this.fragments]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const item = list[i], { mesh, body } = item;
        mesh.position.copy(body.position);
        mesh.quaternion.copy(body.quaternion);
        if (list === this.items) continue;
        item.age += dt;
        const shard = list === this.fragments, p = body.position;
        if (shard) mesh.scale.setScalar(Math.min(1, Math.max(0, (item.life - item.age) * 3)));
        // Shots may cross the bay to reach the ship, so they get a much larger arena than debris.
        const out = shard ? p.z < -7 || Math.abs(p.x) > 12 : p.z < -60 || Math.abs(p.x) > 45;
        if (item.age > (shard ? item.life : 5) || out ||
            (!shard && body.sleepState === CANNON.Body.SLEEPING)) {
          this.remove(list, item);
        }
      }
    }
  }
}

window.Physics = Physics;
})();
