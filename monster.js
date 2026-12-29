// High Rise | original island creatures. Each moving part is one indexed surface batch.
// +Y is up. Coordinates in the sculpting routines are in tile radii.
(() => {
  'use strict';
  const T = THREE, V = T.Vector3, PI = Math.PI, TAU = 2*PI, sin = Math.sin, cos = Math.cos;
  const ink = '#171327', horn = '#3b263c', tooth = '#fff0ca', gold = '#ffbe24';
  const X = new V(1,0,0), Z = new V(0,0,1);
  const linear = h => new T.Color(h).convertSRGBToLinear();
  const sat = a => Math.max(0,Math.min(1,a));
  function ease(a,b,t) { const k=sat((t-a)/(b-a)); return k*k*(3-2*k); }
  const beat = (a,b,c,d,t) => ease(a,b,t)*(1-ease(c,d,t));
  const signed = (v,p) => Math.sign(v)*Math.pow(Math.abs(v),p);
  function joint(parent,x=0,y=0,z=0) {
    const b = new T.Group(); parent.add(b); b.position.set(x,y,z); return b;
  }
  // Closed loft with tapered, rounded or chiseled cross sections. A numeric paint
  // is a player-color multiplier. Fixed colors are only used for the accents.
  function sculpt() {
    const xyz=[], index=[], rgb=[], dyes=[];
    function point(v,c) {
      xyz.push(v.x,v.y,v.z);
      if(typeof c==='number'){dyes.push(c);rgb.push(c,c,c);}
      else {const k=linear(c);dyes.push(0);rgb.push(k.r,k.g,k.b);}
    }
    function tube(path,c,n=10,axis=X,power=1) {
      const start=xyz.length/3;
      let u=axis.clone();
      for(let i=0;i<path.length;i++) {
        const [x,y,z,w,d=w,tint=c]=path[i], a=path[Math.max(i-1,0)], b=path[Math.min(path.length-1,i+1)];
        const f=new V(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
        u.addScaledVector(f,-u.dot(f));
        if(u.lengthSq()<.0001)u.crossVectors(f,Math.abs(f.x)>.8?Z:X);
        u.normalize();
        const v=new V().crossVectors(f,u), base=start+i*n;
        for(let j=0;j<n;j++){
          const phi=TAU*j/n;
          point(new V(x,y,z).addScaledVector(u,w*signed(cos(phi),power)).addScaledVector(v,d*signed(sin(phi),power)),tint);
          const p=base+j,q=base+(j+1)%n;
          if(i)index.push(p-n,q-n,p,p,q-n,q);
        }
      }
      const end=start+(path.length-1)*n;
      for(let j=1;j<n-1;j++)index.push(start,start+j+1,start+j,end,end+j,end+j+1);
    }
    function oval(x,y,z,w,h,d,c,n=10,m=7,slant=0){
      const a=[];
      for(let i=0;i<=m;i++){
        const q=PI*(i/m-.5),r=Math.max(.018,cos(q));
        a.push([x+h*sin(q)*sin(slant),y+h*sin(q)*cos(slant),z,w*r,d*r]);
      }
      tube(a,c,n,X);
    }
    // Sculpt a convex armor plate from its outline and raised center ridge.
    function plate(coords,depth,c,ridge=c) {
      const start=xyz.length/3, n=coords.length, mid=new V();
      coords.forEach(p=>mid.add(new V(...p)));mid.divideScalar(n);
      for (const p of coords)point(new V(...p),c);
      point(mid.clone().add(new V(...depth)),ridge);
      point(mid.clone().sub(new V(...depth)),c);
      const normal=new V().crossVectors(new V(...coords[0]).sub(mid),new V(...coords[1]).sub(mid));
      const flip=normal.dot(new V(...depth))<0;
      for(let j=0;j<n;j++){
        const a=start+j,b=start+(j+1)%n;
        index.push(flip?b:a,flip?a:b,start+n,flip?a:b,flip?b:a,start+n+1);
      }
    }
    function spike(a,b,w,c,tip=horn,axis=X) {
      const p=new V(...a),q=new V(...b),mid=p.clone().lerp(q,.58);
      tube([[...a,w,w*.84],[...mid.toArray(),w*.67,w*.56,c],[...p.clone().lerp(q,.84).toArray(),w*.32,w*.26,tip],[...b,.002,.002,tip]],c,7,axis);
    }
    return {tube,oval,plate,spike,finish(parent,material,batches) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      g.setIndex(index);g.computeVertexNormals();
      const colors=new T.Float32BufferAttribute(rgb,3);
      g.setAttribute('color',colors);g.computeBoundingSphere();
      const mesh=new T.Mesh(g,material);
      mesh.castShadow=mesh.receiveShadow=true;
      parent.add(mesh);batches.push([colors,dyes]);return mesh;
    }};
  }

  // Paddle feet with three separately curled claws and a planted heel.
  function foot(b,s,x,w) {
    b.tube([[x,.085,-.153,.045,.04],[x,.105,-.094,w*.8,.103],[x,.115,.03,w,.114],[x,.081,.16,w*1.09,.08],[x,.065,.205,w*.83,.055]],.87,12,X,.78);
    for(let j=-1;j<=1;j++){
      const u=x+j*w*.65,d=.265-(j? .03:0);
      b.tube([[u,.078,.113,w*.36,.073],[u,.073,d-.065,w*.39,.072],[u+j*.012,.06,d,w*.32,.059,.78],[u+j*.015,.052,d+.023,w*.27,.05,horn],[u+j*.027,.013,d+.084,.005,.007,ink]],.98,9);
    }
  }
  function hand(b,s,finger) {
    b.oval(0,-.036,.02,.101,.119,.089,.9);
    for(let j=-1;j<=1;j++) {
      const x=j*.062,l=finger*(j===0?1:.85);
      b.tube([[x,-.074,.034,.041],[x*1.2,-.115,.056,.038],[x*1.32,-.13-l*.38,.07,.032,.031,.82],[x*1.33,-.14-l*.5,.066,.029,.029,horn],[x*1.25,-.135-l*.83,.035,.019,.018,ink],[x,-.12-l,-.009,.002,.002,ink]],.98,8);
    }
    b.tube([[-s*.05,-.008,.025,.05],[-s*.105,-.053,.047,.042],[-s*.135,-.094,.06,.033,.032,horn],[-s*.128,-.145,.066,.018,.02,ink],[-s*.095,-.166,.07,.002,.002,ink]],.95,8,Z);
  }
  function eye(b,s,x,y,z,w) {
    b.oval(s*x,y,z,w,.020,.018,gold,8,5,-s*.23);
    b.oval(s*x,y,z+.018,.006,.015,.003,ink,6,4);
  }
  function build(kind) {
    const group=new T.Group(),rig=joint(group),batches=[],tint=new T.Color();
    const shell=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.06,envMapIntensity:.52});
    const hard=shell.clone();hard.flatShading=true;hard.roughness=.39;
    const bright=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
    function bind(p,b,m=shell){return b.finish(p,m,batches);}
    const crab=kind===0, shark=kind===1;
    const trunk=joint(rig,0,crab?.35:.51,0);
    const head=joint(trunk,0,crab?.24:shark?.58:.49,crab?.29:shark?.17:.22);
    const jaw=joint(head,0,crab?-.028:shark?-.04:-.052,.038), eyes=joint(head,0,crab?.019:shark?.029:.043,0);
    const arms=[],body=sculpt(),mask=sculpt(),mouth=sculpt(),glint=sculpt(),feet=sculpt();
    let vent,spray,back,finWave,tailSkin;
    if(crab) {
      // Skybreaker. A skyline of five irregular, jewel-cut buttresses grows from the carapace.
      const shellTop=sculpt();
      body.tube([[0,-.18,-.03,.09,.085],[0,-.12,-.04,.32,.235],[0,.02,-.045,.47,.355],[0,.16,-.03,.51,.38],[0,.23,.005,.402,.34]],.54,14);
      shellTop.tube([[0,.08,-.085,.34,.31],[0,.2,-.052,.47,.408,.76],[0,.283,-.008,.57,.46,1.1],[0,.36,-.04,.43,.365,.87],[0,.421,-.06,.22,.26]],.94,10,X,.76);
      for(let i=-2;i<=2;i++){
        const x=i*.174,h=[.329,.486,.657][2-Math.abs(i)],r=.118-.012*Math.abs(i),z=.026-Math.abs(i)*.043;
        shellTop.tube([[x,.287,z,r*1.66,r*1.52,.6],[x,.379,z,r*1.19,r*1.28,1.1],[x,.391,z,r*1.16,r*1.27,'#ffb443'],[x,.444,z,r*1.04,r*1.055,1.2],[x,.454,z,r*1.02,r*1.038,'#ffae32'],[x,.464,z,r,r*1.033,1.3],[x,.39+h*.79,z-.028,r*.77,r*.91,.89],[x,.39+h,z-.065,.004,.004,1.35]],1,5);
      }
      for(let i=0;i<3;i++) {
        const y=.2-i*.107,w=.44-i*.067;
        shellTop.plate([[-w,y+.04,-.21],[0,y+.06,-.46],[w,y+.04,-.21],[w*.65,y-.055,-.36],[0,y-.15,-.48],[-w*.65,y-.055,-.36]],[0,0,-.087],.76,1.09);
      }
      for(const s of [-1,1]){
        shellTop.plate([[0,.334,.417],[s*.22,.441,.174],[s*.491,.287,.17],[s*.287,.251,.351],[0,.201,.466]],[0,.016,.057],.79,1.2);
      }
      bind(trunk,shellTop,hard);
      mask.oval(0,-.022,.081,.282,.121,.133,ink);
      mask.plate([[-.38,.092,.09],[0,.204,.186],[.38,.092,.09],[.255,.083,.171],[0,.014,.23],[-.255,.083,.171]],[0,.044,.077],.94,1.27);
      for(const s of [-1,1]) {
        mask.plate([[0,-.047,.213],[s*.22,.008,.157],[s*.255,-.024,.14],[s*.12,-.052,.18],[0,-.081,.224]],[0,0,.055],.64,1.05);
        eye(glint,s,.126,-.006,.216,.065);
        mouth.spike([s*.075,-.027,.143],[s*.047,-.155,.227],.046,horn,ink);
        mouth.spike([s*.154,-.012,.103],[s*.132,-.114,.204],.043,.42,ink);
        for(let i=0;i<2;i++){
          const z=i?-.368:.054,dx=i?.604:.686;
          feet.tube([[s*.244,.389,z*.56,.09],[s*.47,.45,z*.89,.117],[s*(dx-.052),.524,z,.09],[s*dx,.477,z,.075,.073,.74],[s*(dx+.054),.31,z-.018,.075,.083,1],[s*(dx+.065),.199,z-.032,.058,.059,.6],[s*(dx+.051),.144,z-.043,.051,.049,horn],[s*(dx+.009),0,z-.025,.009,.01,ink]],.95,7,Z,.72);
          feet.plate([[s*(dx-.187),.425,z],[s*(dx-.098),.58,z],[s*(dx+.007),.563,z],[s*(dx+.061),.421,z],[s*dx,.369,z]],[0,0,.115],.8,1.33);
        }
        const shoulder=joint(trunk,s*.354,s===-1?.092:.028,.125), wrist=joint(shoulder,s*.145,-.034,.294),pinch=joint(wrist,-s*.115,.056,.073);
        const arm=sculpt(),claw=sculpt(),blade=sculpt();
        arm.tube([[0,0,-.065,.082],[s*.14,.027,.06,.122],[s*.199,.018,.15,.108],[s*.16,-.012,.263,.098],[s*.145,-.034,.32,.124]],.81,9);
        claw.tube([[s*.045,0,-.108,.075,.088],[s*.036,.008,-.021,.158,.159],[0,0,.086,.195,.179],[s*.016,-.05,.17,.15,.124],[0,-.102,.222,.122,.092,.88],[-s*.07,-.129,.279,.075,.068,.54],[-s*.141,-.14,.31,.047,.04,horn],[-s*.25,-.123,.336,.002,.003,ink]],1,10);
        blade.tube([[s*.082,0,-.062,.099,.082],[0,.048,.014,.097,.107],[-s*.089,.064,.096,.083,.082],[-s*.164,.035,.157,.058,.05,.7],[-s*.19,.002,.192,.032,.028,horn],[-s*.206,-.057,.212,.002,.003,ink]],.98,9);
        for(let j=0;j<3;j++)claw.spike([-s*j*.044,-.087,.206+.035*j],[-s*(.043+j*.044),-.017-j*.017,.232+.035*j],.029,ink,ink);
        wrist.scale.setScalar(s===-1?1.28:.89);
        bind(shoulder,arm,hard);bind(wrist,claw,hard);bind(pinch,blade,hard);arms.push({s,shoulder,wrist,pinch});
      }
    } else {
      // Continuous chest and neck loft over weight-bearing thighs. Separate ventral scales.
      if(shark){
        body.tube([[0,-.15,-.03,.105,.077],[0,-.067,-.04,.193,.171],[0,.074,-.017,.164,.151],[0,.253,0,.202,.185],[0,.388,.017,.324,.219],[0,.468,.041,.304,.216],[0,.556,.109,.184,.166],[0,.611,.174,.151,.117]],1,18);
        body.tube([[0,.313,-.12,.083,.13],[0,.49,-.098,.057,.186],[0,.641,-.126,.037,.114],[0,.772,-.189,.019,.05],[0,.884,-.304,.002,.003]],.93,10);
        for(let j=0;j<2;j++)body.spike([0,.24-.18*j,-.131],[0,.336-.152*j,-.31],.058,.93,.93);
        // Hammerhead cephalofoil, sweeping brows and underslung bite.
        mask.tube([[-.5,.058,.175,.019,.04],[-.475,.055,.176,.069,.088],[-.401,.032,.166,.053,.091],[-.255,.042,.142,.062,.115],[0,.068,.121,.097,.209],[.255,.042,.142,.062,.115],[.401,.032,.166,.053,.091],[.475,.055,.176,.069,.088],[.5,.058,.175,.019,.04]],1.07,12,new V(0,1,0),.79);
        mask.tube([[0,.014,-.19,.054,.066],[0,0,-.084,.165,.14],[0,.01,.086,.209,.136],[0,.029,.209,.183,.084],[0,.031,.316,.092,.034]],.96,16);
        mask.oval(0,-.053,.187,.151,.064,.116,ink);
        mask.spike([0,.11,.109],[0,.223,.03],.042,1,1);
        mouth.tube([[0,0,-.081,.061,.047],[0,-.037,.034,.144,.058],[0,-.064,.144,.139,.043],[0,-.061,.221,.066,.025]],'#cf988d',12);
        mouth.oval(0,-.025,.14,.119,.021,.087,'#762136');
      } else {
        body.tube([[0,-.204,0,.153,.142],[0,-.107,-.01,.304,.235],[0,.067,-.027,.417,.32],[0,.239,-.047,.454,.359],[0,.397,-.063,.478,.337],[0,.485,-.08,.397,.306],[0,.524,-.092,.295,.221]],.96,20);
        // Sloping jaw, nostrils, creased brows.
        mask.tube([[0,.009,-.184,.143,.115],[0,.035,-.05,.244,.165],[0,.044,.099,.205,.148],[0,.014,.226,.167,.087],[0,-.009,.286,.106,.049]],1,16,X,.8);
        mask.oval(0,-.056,.152,.185,.058,.136,ink);
        mouth.tube([[0,-.023,-.071,.109,.075],[0,-.044,.067,.206,.089],[0,-.065,.187,.18,.075],[0,-.062,.248,.12,.055]],.83,12,X,.64);
        mouth.oval(0,-.008,.132,.156,.024,.102,'#6d1728');
        back=sculpt();
        for(let i=0;i<15;i++){
          const a=TAU*i/15, x=sin(a),z=cos(a),h=.25-.105*z+.025*sin(5*a);
          back.tube([[x*.416,.335,z*.329-.126,.113,.116,.5],[x*.404,.505,z*.36-.144,.112,.112,.96],[x*.432,.478+h,z*.377-.153,.097,.095,.64],[x*.428,.498+h,z*.375-.153,.087,.089,horn]],.83,6);
        }
        bind(trunk,back,hard);
        vent=joint(trunk,0,.647,-.15);vent.rotation.x=.26;
        const lava=sculpt();
        lava.tube([[0,-.156,0,.325,.265,'#a62b0f'],[0,-.035,0,.392,.319,'#ff6b12'],[0,-.021,0,.317,.258,'#ffa81e'],[0,-.011,0,.221,.179,'#ffcc39'],[0,0,0,.1,.08,'#fff18e']],gold,24);
        bind(vent,lava,bright);
        spray=joint(vent);const sparks=sculpt();
        for(let i=0;i<22;i++){
          const a=i*2.4,r=.1+i%5*.084,h=.38+(i*7%13)*.061;
          sparks.tube([[r*.35*sin(a),h*.3,r*.35*cos(a),.004],[r*.82*sin(a),h*.85,r*.82*cos(a),.018+i%3*.008],[r*sin(a),h,r*cos(a),.002]],i%2?'#ff7211':'#ffe66b',5);
        }
        bind(spray,sparks,bright).castShadow=false;
        for(let j=0;j<3;j++){
          const y=.386-j*.153,w=.341-j*.05;
          body.plate([[-w,y,-.263],[0,y+.035,-.451],[w,y,-.263],[w*.67,y-.104,-.363],[0,y-.211,-.487],[-w*.67,y-.104,-.363]],[0,.022,-.134],.51,.93);
        }
      }
      for(const s of [-1,1]){
        if(shark){
          mask.oval(s*.441,.029,.247,.054,.042,.022,ink,10,6,-s*.25);
          eye(glint,s,.442,.001,.261,.038);
          mask.tube([[s*.31,.053,.199,.029],[s*.435,.076,.238,.038],[s*.485,.107,.205,.009]],1,9,Z);
          for(let j=0;j<3;j++)mask.tube([[s*(.156+j*.01),.052,-.05+j*.045,.004],[s*(.178+j*.01),-.012,-.033+j*.045,.013],[s*(.149+j*.01),-.084,-.012+j*.045,.002]],.21,6,Z);
        }else{
          mask.oval(s*.115,.042,.202,.082,.039,.049,ink,10,6,-s*.26);
          eye(glint,s,.118,.002,.24,.049);
          mask.tube([[s*.006,.071,.228,.022],[s*.071,.087,.235,.053],[s*.189,.115,.158,.061],[s*.228,.159,.079,.009]],1.09,10,Z);
          mask.oval(s*.052,.007,.287,.023,.013,.012,.14,8,5,s*.45);
          mouth.spike([s*.137,-.035,.207],[s*.154,.047,.216],.032,tooth,tooth);
        }
        if(shark)for(let j=0;j<5;j++){
          const x=.016+j*.029,z=.295-x*x*3.3;
          mask.spike([s*x,-.011,z-.012],[s*x*.91,-.071-(j%2)*.01,z-.005],.015,tooth,tooth);
          mouth.spike([s*x,-.045,z-.066],[s*x,-.009,z-.063],.014,tooth,tooth);
        }
        const hip=shark?.185:.294,ank=shark?.307:.33;
        foot(feet,s,s*ank,shark?.111:.158);
        feet.tube([[s*ank,.091,.015,.079,.079],[s*ank,.18,-.013,.086,.088],[s*(ank+.018),.263,-.052,.117,.116],[s*(ank+.014),.348,.012,.101,.127],[s*ank,.399,.062,.128,.138]],.79,12);
        const thigh=sculpt(),leg=joint(rig,s*hip,.538,-.027);
        const w=shark?.15:.205;
        thigh.tube([[0,.11,0,.048,.055],[s*.034,.038,.022,w*.96,w],[s*(ank-hip)*.76,-.044,.069,w*1.06,w*1.09],[s*(ank-hip),-.134,.109,w*.9,w*.89],[s*(ank-hip),-.201,.112,w*.58,w*.61],[s*(ank-hip),-.223,.108,.025,.035]],.97,14);
        bind(leg,thigh);
        body.oval(s*(shark?.122:.185),.337,shark?.124:.195,shark?.146:.223,shark?.09:.116,shark?.082:.124,shark?1.01:1.025,16,9,s*.22);
        
        const shoulder=joint(trunk,s*(shark?.279:.412),.374,.006);
        const elbow=joint(shoulder,s*(shark?.124:.181),-.205,.021), wrist=joint(elbow,s*.065,-.206,.15);
        const arm=sculpt(),fore=sculpt(),palm=sculpt(),r=shark?.092:.144;
        arm.tube([[-s*.041,.069,-.026,r*.44],[s*.011,.009,.009,r*1.18,r*1.18],[s*.081,-.061,.03,r*1.08,r*1.14],[s*(shark?.11:.14),-.119,.025,r*.94],[elbow.position.x,-.211,.017,r*.73],[elbow.position.x,-.241,.015,r*.39]],1.04,13,Z);
        fore.tube([[0,.055,-.04,r*.55],[0,.006,0,r*.92],[s*.048,-.074,.039,r*1.14],[s*.063,-.133,.089,r*.888],[s*.066,-.205,.15,r*.685],[s*.062,-.24,.164,r*.46]],.95,12,Z);
        if(shark)fore.plate([[s*.049,-.144,.098],[s*.109,-.047,.08],[s*.19,.122,-.102],[s*.055,.046,-.078],[-s*.018,-.012,-.044]],[s*.042,0,.03],.88,1.15);
        hand(palm,s,shark?.135:.097);wrist.scale.setScalar(shark?.93:1.14);
        bind(shoulder,arm);bind(elbow,fore);bind(wrist,palm);arms.push({s,shoulder,elbow,wrist,leg});
      }
      if(shark){
        body.tube([[0,-.061,.107,.044,.022],[0,.072,.123,.095,.048],[0,.182,.133,.112,.057],[0,.268,.159,.127,.057],[0,.3,.171,.102,.06],[0,.362,.17,.047,.052],[0,.437,.167,.082,.057],[0,.491,.181,.046,.05]],'#dfbcc0',14);
        
      }else{
        for(let j=0;j<3;j++){
          const y=.267-j*.113,w=.286-j*.022,z=.319-j*.004;
          body.tube([[0,y-.142,z-.055,w*.22,.034],[0,y-.099,z-.068,w*.72,.064],[0,y-.044,z-.086,w,.094],[0,y,z-.068,w*.84,.069]],.91+j*.022,15);
        }
      }
      // One continuous tapered tail, with dorsal plates or flukes bound to it.

      const path=shark?[[0,.502,-.06,.159],[.046,.393,-.289,.126],[.197,.27,-.461,.095],[.416,.196,-.541,.077],[.602,.216,-.481,.057],[.709,.296,-.331,.041]]:[[0,.525,-.11,.227],[-.025,.358,-.322,.198],[-.184,.227,-.498,.142],[-.393,.126,-.56,.105],[-.575,.083,-.49,.073],[-.688,.093,-.298,.044],[-.678,.166,-.138,.005]];
      const skin=sculpt(), curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>new V(x,y,z)));
      const rings=[];
      for(let i=0;i<=(path.length-1)*4;i++){
        const u=i/4,j=Math.floor(u),wt=u-j;
        const p=curve.getPoint(u/(path.length-1));
        const r=path[j][3]*(1-wt)+path[Math.min(j+1,path.length-1)][3]*wt;
        rings.push([p.x,p.y,p.z,r,r]);
      }
      skin.tube(rings,.91,14);
      if(shark){
        for(const s of [-1,1])skin.tube([[.7,.279,-.367,.044,.046],[.733,.311+.067*s,-.29,.031,.079],[.748,.314+.146*s,-.222,.019,.059,.75],[.758,.312+.216*s,-.093,.003,.005,horn]],.94,9);
        finWave=joint(rig);
        const wave=sculpt();
        for(let i=0;i<3;i++){
          const route=[];
          for(let j=0;j<=15;j++){
            const a=i*TAU/3+j*.127,r=.84+j*.007;
            route.push([r*cos(a),.036+j*j*.00131,r*sin(a),.001+.029*sin(j/15*PI),.002+.116*sin(j/15*PI),j>12?'#ebffff':'#26cef0']);
          }
          wave.tube(route,'#94f7ff',7,new V(0,1,0));
        }
        const foam=bright.clone();foam.transparent=true;foam.depthWrite=false;
        bind(finWave,wave,foam).castShadow=false;
      }else{
        for(let i=3;i<rings.length-2;i+=3){
          const [x,y,z,w]=rings[i],[xx,yy,zz]=rings[i+2];
          skin.spike([x,y+w*.76,z],[xx,yy+w*1.43,zz],w*.51,.66,horn);
        }
      }
      const mesh=bind(rig,skin), pos=mesh.geometry.attributes.position, normal=mesh.geometry.attributes.normal;
      const influence=new Float32Array(pos.count);
      for(let i=0;i<pos.count;i++)influence[i]=ease(.11,.76,Math.abs(pos.getX(i))+.12*Math.abs(pos.getZ(i)));
      tailSkin={pos,normal,rest:pos.array.slice(),norm:normal.array.slice(),influence};
      mesh.frustumCulled=false;
    }
    const planted=bind(rig,feet,crab?hard:shell);planted.name='Feet';
    const soles=planted.geometry.attributes.position;
    for(let i=0;i<soles.count;i++)if(soles.getY(i)<.005)soles.setY(i,0);

    bind(trunk,body);bind(head,mask,crab?hard:shell);bind(jaw,mouth);bind(eyes,glint,bright);
    const shock=new T.Mesh(new T.RingGeometry(.76,.843,48),new T.MeshBasicMaterial({color:linear(shark?'#66edff':crab?'#ffdf99':'#ff913b'),transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
    shock.rotation.x=-PI/2;shock.position.y=.025;rig.add(shock);
    function setColor(hex){
      tint.set(hex).convertSRGBToLinear();
      for(const [attr,values] of batches){
        for(let i=0;i<values.length;i++){
          const k=values[i];if(k)attr.setXYZ(i,tint.r*k,tint.g*k,tint.b*k);
        }
        attr.needsUpdate=true;
      }
    }
    function update(time,state,age) {
      const t=time, a=state==='arrive'&&age<1.8?age:10, k=state==='attack'&&age<3.3?age:10;
      const breath=sin(t*2.23), look=sin(t*.93)*.13+sin(t*1.5)*.046;
      const hit=beat(.42,.51,.54,.815,a),roar=beat(.59,.91,1.19,1.8,a);
      const wind=beat(0,.85,1,1.36,k),slam=beat(1.03,1.38,1.54,2.39,k);
      const recover=beat(1.67,2.23,2.39,3.3,k), rage=beat(.73,1.28,1.72,2.91,k);
      const blink=beat(0,.058,.082,.176,(t+1.31)%4.87);
      const squat=hit*.175+slam*(crab?.118:.111)+wind*.045;
      rig.position.y=a<.42?3.4*(1-a*a/.1764):0;
      rig.scale.set(1+.245*squat,1-squat+.034*roar+.032*recover,1+.18*squat);
      trunk.scale.set(1+breath*.012,1+breath*.022+.023*roar,1+breath*.017);
      trunk.rotation.x=.016*breath+.115*hit-.093*roar+(shark?.077:crab?-.12:-.21)*wind+(crab?.128:shark?.149:.227)*slam-.05*recover;
      trunk.rotation.y=.036*sin(t*1.48)+(shark?1.16*wind-1.38*slam+.17*recover:crab?-.25*wind+.114*slam:0);
      head.rotation.y=look*(1-rage);head.rotation.x=.037*sin(t*1.66)-.24*roar+.06*hit-.13*rage;
      eyes.scale.y=1-.974*blink;
      jaw.rotation.x=.035+.024*breath+roar*(crab?.24:.53)+rage*(crab?.21:.42);
      for(let i=0;i<arms.length;i++){
        const b=arms[i],s=b.s;
        if(crab){
          const main=s===-1;
          b.shoulder.rotation.x=.055*sin(t*1.92+s)*(1-slam)-.14*roar-(main?1.28:.43)*wind+(main?-.009:-.27)*slam-.091*recover;
          b.shoulder.rotation.y=s*(.039*sin(t*1.13)-.221*wind+.05*slam);
          b.wrist.rotation.z=s*(.102+.055*breath+.341*wind-.08*slam);
          b.pinch.rotation.x=-.095-.078*sin(t*1.74+s)-.677*wind-.35*roar+.086*slam;
        }else{
          b.leg.rotation.x=.014*breath+.084*hit+.08*slam;
          b.shoulder.rotation.x=.052*sin(t*1.44+s)-.189*roar+(shark?s*1.11:.51)*wind+(shark?-s*1.21:.94)*slam+.14*recover;
          b.shoulder.rotation.z=s*(.032*breath+.182*roar+.088*hit+(shark?.74:.31)*wind+(shark?.49:.218)*slam);
          b.elbow.rotation.x=-.086+.046*sin(t*2+s)-.245*roar-.282*wind+.132*slam;
          b.wrist.rotation.z=s*(.067*sin(t*1.68)-.116-.208*rage);
        }
      }
      if(tailSkin){
        const skin=tailSkin;
        const sway=sin(t*1.69)*.118+(shark?-.437*wind+.328*slam:.042*roar);
        for(let i=0;i<skin.pos.count;i++){
          const j=i*3,a=skin.influence[i]*sway,c=cos(a),s=sin(a),r=skin.rest,n=skin.norm;
          skin.pos.setXYZ(i,c*r[j]+s*r[j+2],r[j+1],c*r[j+2]-s*r[j]);
          skin.normal.setXYZ(i,c*n[j]+s*n[j+2],n[j+1],c*n[j+2]-s*n[j]);
        }
        skin.pos.needsUpdate=skin.normal.needsUpdate=true;
      }
      if(finWave){
        const e=beat(.91,1.19,1.59,2.21,k);
        finWave.visible=e>0;
        finWave.rotation.y=k*5.57;
        finWave.scale.set(.49+.76*slam,.002+e,.49+.76*slam);
        finWave.children[0].material.opacity=.82*e;
      }
      if(vent){
        vent.scale.y=.88+.116*breath+.54*wind;
        const e=beat(1,1.36,1.81,2.69,k);
        spray.visible=e>0;spray.scale.set(.51+.56*e,.001+e*(.91+.11*sin(t*14)),.51+.56*e);
        spray.rotation.y=2*k;
      }
      const phase=a<1.8?(a-.42)/.5:(k-1.345)/.89;
      shock.visible=phase>=0&&phase<1;
      shock.scale.setScalar(.25+sat(phase)*(a<1.8?.88:1.31));
      shock.material.opacity=.93*(1-sat(phase));
      if(shark)shock.rotation.z=sin(t)*.3;
    }
    setColor('#e02440');update(0,'idle',0);
    return {group,setColor,update};
  }
  window.HIGH_RISE_MONSTERS=['Skybreaker','Riptide','Caldera'].map((name,i)=>({name,create(){return build(i);}}));
})();
