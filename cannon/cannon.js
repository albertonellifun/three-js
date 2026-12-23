/* Hero cannon — sculpted walnut carriage, machined brass and iron barrel */
(function(){
'use strict';
const mat=(c,r=.4,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
class PlayerCannon{
 constructor(scene){
  this.scene=scene;this.group=new THREE.Group();this.group.position.set(0,.35,5.45);scene.add(this.group);this.yaw=0;this.pitch=.12;this.recoil=0;
  const walnut=mat(0x623319,.32),warmWood=mat(0x9a572b,.3),iron=mat(0x242b33,.24,.86),brass=mat(0xd2a04b,.23,.78),gold=mat(0xf1d18c,.2,.72),rubber=mat(0x15191e,.8);
  const add=(parent,geo,ma,pos,rot)=>{const o=new THREE.Mesh(geo,ma);o.position.set(...pos);if(rot)o.rotation.set(...rot);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o};
  add(this.group,new THREE.CylinderGeometry(1.13,1.2,.18,56),iron,[0,.08,0]);
  add(this.group,new THREE.CylinderGeometry(1.04,1.04,.1,56),brass,[0,.19,0]);
  const carriage=new THREE.Group();this.group.add(carriage);this.carriage=carriage;
  add(carriage,new THREE.BoxGeometry(1.35,.32,1.82),walnut,[0,.43,.16]);
  for(const side of [-1,1]){
   const cheek=add(carriage,new THREE.BoxGeometry(.19,.47,1.72),warmWood,[side*.59,.67,.06]);cheek.rotation.x=-.13;
   for(const z of [-.57,.6])add(carriage,new THREE.CylinderGeometry(.075,.075,.05,20),brass,[side*.69,.71,z],[0,0,Math.PI/2]);
   const wheel=new THREE.Group();wheel.position.set(side*.82,.48,.58);wheel.rotation.z=Math.PI/2;carriage.add(wheel);
   add(wheel,new THREE.TorusGeometry(.45,.075,12,48),rubber,[0,0,0]);
   add(wheel,new THREE.CylinderGeometry(.39,.39,.11,48),warmWood,[0,0,0],[Math.PI/2,0,0]);
   add(wheel,new THREE.TorusGeometry(.37,.026,8,48),brass,[0,0,0]);
   for(let i=0;i<10;i++){const spoke=add(wheel,new THREE.BoxGeometry(.055,.68,.06),walnut,[0,0,0]);spoke.rotation.z=i*Math.PI/5}
   add(wheel,new THREE.CylinderGeometry(.13,.13,.18,24),brass,[0,0,0],[Math.PI/2,0,0]);add(wheel,new THREE.SphereGeometry(.07,16,12),gold,[0,0,.12]);
  }
  this.pivot=new THREE.Group();this.pivot.position.set(0,.88,-.08);carriage.add(this.pivot);
  this.barrel=new THREE.Group();this.barrel.position.set(0,.04,-.1);this.pivot.add(this.barrel);
  add(this.barrel,new THREE.CylinderGeometry(.34,.45,2.45,48,1,true),iron,[0,0,-1.23],[Math.PI/2,0,0]);
  add(this.barrel,new THREE.CylinderGeometry(.44,.45,.16,48),brass,[0,0,-.18],[Math.PI/2,0,0]);
  add(this.barrel,new THREE.CylinderGeometry(.36,.39,.13,48),gold,[0,0,-.31],[Math.PI/2,0,0]);
  add(this.barrel,new THREE.CylinderGeometry(.3,.34,.18,48),iron,[0,0,-2.43],[Math.PI/2,0,0]);
  add(this.barrel,new THREE.TorusGeometry(.35,.085,14,48),brass,[0,0,-2.53]);
  add(this.barrel,new THREE.CylinderGeometry(.255,.255,.035,48),rubber,[0,0,-2.53],[Math.PI/2,0,0]);
  for(const z of [-.72,-1.35,-1.95])add(this.barrel,new THREE.TorusGeometry(.36,.035,10,48),brass,[0,0,z]);
  for(const side of [-1,1]){add(this.barrel,new THREE.BoxGeometry(.07,.1,.4),brass,[side*.31,.02,-.35]);add(this.barrel,new THREE.SphereGeometry(.05,14,10),gold,[side*.34,.02,-.35])}
  add(this.barrel,new THREE.BoxGeometry(.075,.13,.14),brass,[0,.34,-2.12]);add(this.barrel,new THREE.SphereGeometry(.07,16,12),gold,[0,.43,-2.12]);
  add(carriage,new THREE.CylinderGeometry(.2,.2,.035,32),brass,[0,.67,.91],[Math.PI/2,0,0]);add(carriage,new THREE.TorusGeometry(.14,.016,8,32),gold,[0,.67,.935],[Math.PI/2,0,0]);
  this.muzzle=new THREE.Vector3(0,0,-2.75);
 }
 aim(dx,dy){this.yaw=THREE.MathUtils.clamp(this.yaw+dx,-1.78,1.78);this.pitch=THREE.MathUtils.clamp(this.pitch+dy,-.13,.4)}
 update(dt){this.recoil=Math.max(0,this.recoil-dt*2.6);this.carriage.rotation.y=this.yaw;this.pivot.rotation.x=this.pitch;this.barrel.position.z=-.1+this.recoil*.25}
 fire(physics){
  const origin=this.muzzle.clone();this.barrel.localToWorld(origin);const tip=this.muzzle.clone().add(new THREE.Vector3(0,0,-.25));this.barrel.localToWorld(tip);const dir=tip.sub(origin).normalize();
  const spawn=origin.clone().addScaledVector(dir,.3);const velocity=dir.multiplyScalar(19);velocity.y+=1.2;physics.addProjectile(spawn,velocity,.19);this.recoil=.34;
 }
}
window.PlayerCannon=PlayerCannon;
})();
