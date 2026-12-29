// Offline regression check. From this folder run: node monster.test.cjs
const assert = require('node:assert/strict');
const THREE = global.THREE = require('./three.min.js');
global.window = {};
require('./monster.js');
assert.equal(THREE.REVISION,'128');
const specs=window.HIGH_RISE_MONSTERS;
assert.deepEqual(specs.map(s=>s.name),['Skybreaker','Riptide','Caldera']);
const palette=['#e02440','#1f6fe0','#ffd21f','#8e3fd1','#ff7a1a','#ffffff'];
const v=new THREE.Vector3();
for (const spec of specs) {
  const {group,setColor,update}=spec.create();
  assert(group.isGroup);
  const meshes=[];
  group.traverse(o=>{
    assert(!o.isLight&&!o.isCamera);
    if(o.isMesh)meshes.push(o);
  });
  const triangles=meshes.reduce((n,m)=>n+(m.geometry.index||m.geometry.attributes.position).count/3,0);
  assert(triangles<=20000&&meshes.length<=60);
  assert(meshes.some(m=>m.material.isMeshStandardMaterial));
  const feet=group.getObjectByName('Feet');
  assert(feet);
  const seen=new Set();
  for(const hex of palette){
    setColor(hex);
    const a=feet.geometry.attributes.color.array;
    assert(a.every(Number.isFinite));
    seen.add(a.slice(0,3).join(','));
  }
  assert.equal(seen.size,6);
  function capture(t,state,age) {
    update(t,state,age);group.updateMatrixWorld(true);
    return meshes.map(m=>[m.visible,...m.matrixWorld.elements,...m.geometry.attributes.position.array]);
  }
  for(const [mode,end] of [['arrive',1.8],['attack',3.3]]){
    const idle=capture(5, 'idle', 0);
    capture(2,mode,.8);
    assert.deepEqual(capture(5,mode,end),idle);
  }
  let maxFoot=0,height=0,min=100;
  for(const [mode,duration] of [['idle',6],['arrive',1.8],['attack',3.3]]){
    const frames=[0,.42,duration];
    for(let i=1;i<=duration*60;i++)frames.push(i/60);
    for(const age of frames){
      update(age+3.47,mode,age);group.updateMatrixWorld(true);
      let lowest=Infinity;
      for(const mesh of meshes){
        if(mesh.material.transparent)continue;
        const p=mesh.geometry.attributes.position;
        for(let i=0;i<p.count;i++){
          v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
          if(!Number.isFinite(v.x+v.y+v.z))throw Error('Invalid position');
          if(mesh===feet){
            lowest=Math.min(lowest,v.y);
            maxFoot=Math.max(maxFoot,2*Math.abs(v.x)/Math.sqrt(3),Math.abs(v.z)+Math.abs(v.x)/Math.sqrt(3));
          }
          if(mode==='idle'&&age===0)height=Math.max(height,v.y);
          min=Math.min(min,v.y);
        }
      }
      const floor=mode==='arrive'&&age<.42?3.4*(1-age*age/.1764):0;
      assert(Math.abs(lowest-floor)<.0001);
    }
  }
  assert(maxFoot<=1, spec.name+' footprint '+maxFoot);
  assert(min>-.001,spec.name+' penetrates the ground by '+(-min));
  assert(height>1.32&&height<1.48);
  console.log(spec.name,triangles,'triangles,',meshes.length,'meshes, height',height.toFixed(3),'footprint',maxFoot.toFixed(3));
}
