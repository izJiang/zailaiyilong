(() => {
  'use strict';
  window.createTeaModels = T => {
    const vessel = new T.Group(), foods = [], paints = [];
    const tau = Math.PI*2, {sin,cos,pow,abs} = Math;
    const color = hex => new T.Color(hex);
    const signed = (v,p) => Math.sign(v)*pow(abs(v),p);
    function texture(draw) {
      const sheet=document.createElement('canvas');
      sheet.width=sheet.height=768;
      draw(sheet.getContext('2d'));
      const tex=new T.CanvasTexture(sheet);
      tex.colorSpace=T.SRGBColorSpace;
      return tex;
    }
    const liner=texture(c=>{
      c.fillStyle='#ac6934';c.fillRect(0,0,768,768);
      for(let i=0;i<768;i+=24){
        c.fillStyle='#cc9453';c.fillRect(i,0,21,768);
        c.fillStyle='#edb96b';c.fillRect(0,i,768,7);
      }
      c.beginPath();c.arc(384,384,371,0,tau);
      for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++){
        const x=46*i+23*(j%2),y=j*44;
        if(Math.hypot(x,y)<346){c.moveTo(389+x,384+y);c.arc(384+x,384+y,5,0,tau);}
      }
      const g=c.createRadialGradient(336,320,24,384,384,380);
      g.addColorStop(0,'#fff3d3');g.addColorStop(.78,'#f5e2bf');g.addColorStop(1,'#c69560');
      c.fillStyle=g;c.fill('evenodd');
    });
    function add(g,mat){
      const m=new T.Mesh(g,mat);m.receiveShadow=true;vessel.add(m);return m;
    }
    const floor=add(new T.CircleGeometry(1,144).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:liner,roughness:.94}));
    floor.scale.set(7.52,1,4.27);
    const grain=texture(c=>{
      c.fillStyle='#e6bc81';c.fillRect(0,0,768,768);
      for(let j=0;j<1600;j++){
        c.fillStyle=j%2?'#81431d26':'#ffe8b030';
        c.fillRect(j*43%768-100,j*113%768,90+j%230,.5+j%3);
      }
    });
    function band(profile,hex,map=null) {
      const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),160);
      g.scale(1,1,4.27/7.52);
      const mat=new T.MeshStandardMaterial({color:hex,map,roughness:.52,side:T.DoubleSide});
      return add(g,mat);
    }
    band([[7.50,-.04],[7.50,1.02],[7.57,1.09],[7.97,1.09],[8.03,1.01],[8.03,-.71],[7.90,-.79],[7.47,-.79],[7.50,-.04]],0xffffff,grain);
    for(let i=0;i<7;i++){
      const r=7.57+i*.061;
      band([[r,1.092],[r+.016,1.097],[r+.031,1.092]],i%2?0xeabe80:0xbd8048);
    }
    for(const y of [-.64,-.46,.77,.93])band([[8.025,y],[8.06,y+.037],[8.025,y+.088]],0xb8834f);
    for(let i=0;i<22;i++){
      const a=i*tau/22;
      for(const offset of [-.011,0,.011]){
        const t=a+offset;
        const tie=add(new T.CapsuleGeometry(.036,.94,4,6),new T.MeshStandardMaterial({color:0xf5c881}));
        tie.position.set(8.052*cos(t),.17,4.58*sin(t));
      }
    }

    // Each dish is a single pickable mesh. Bake local transforms and edible
    // colour gradients into indexed vertices, including all small garnishes.
    let vertices=[],normals=[],tints=[],indices=[];
    function append(g,paint,x=0,y=0,z=0,rx=0,ry=0,rz=0){
      g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz))).translate(x,y,z);
      const v=g.attributes.position,n=g.attributes.normal,start=vertices.length/3;
      for(let i=0;i<v.count;i++){
        const a=v.getX(i),b=v.getY(i),c=v.getZ(i);
        const col=typeof paint==='function'?paint(a,b,c,i):color(paint);
        vertices.push(a,b,c);normals.push(n.getX(i),n.getY(i),n.getZ(i));
        const warmth=.94+.09*Math.min(1,b+.55)+.028*sin(a*52+c*28)*sin(b*63-a*20);
        tints.push(col.r*warmth,col.g*warmth,col.b*warmth);
      }
      for(const j of g.index.array)indices.push(j+start);
      g.dispose();
    }
    const recipes=new Map();
    function finish(name,roughness=.48){
      const g=new T.BufferGeometry();
      for(const [key,values] of Object.entries({position:vertices,normal:normals,color:tints}))
        g.setAttribute(key,new T.Float32BufferAttribute(values,3));
      g.setIndex(indices);g.center();g.computeBoundingSphere();
      const mat=new T.MeshStandardMaterial({roughness,vertexColors:true,side:T.DoubleSide,envMapIntensity:.27});
      mat.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 localPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalPoint=position;');
        shader.fragmentShader='varying vec3 localPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          vec3 v=floor(localPoint*104.);
          float fleck=fract(sin(dot(v,vec3(17.13,29.71,44.32)))*3214.);
          diffuseColor.rgb*=.93+.14*fleck;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.78,.56),.055);
        `);
      };
      recipes.set(name,{g,mat});vertices=[];normals=[];tints=[];indices=[];
    }
    function oval(hex,x,y,z,w,h,d,rot=0){
      append(new T.SphereGeometry(1,w>.28?24:10,w>.28?16:7).scale(w,h,d),hex,x,y,z,0,rot);
    }
    function shape(rows,cols,sample,paint,...transform){
      const g=new T.SphereGeometry(1,cols,rows),p=g.attributes.position;
      for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++)
        p.setXYZ(i*(cols+1)+j,...sample(i*Math.PI/rows,j*tau/cols));
      g.computeVertexNormals();
      const n=g.attributes.normal;
      for(let i=0;i<=rows;i++){
        const a=i*(cols+1),b=a+cols;
        const normal=new T.Vector3().fromBufferAttribute(n,a).add(new T.Vector3().fromBufferAttribute(n,b)).normalize();
        for(const k of [a,b])n.setXYZ(k,normal.x,normal.y,normal.z);
      }
      append(g,paint,...transform);
    }
    function box(hex,x,y,z,w,h,d,angle=0,round=.23){
      shape(16,32,(t,a)=>[-w*signed(sin(t)*cos(a),round),h*signed(cos(t),round),d*signed(sin(t)*sin(a),round)],hex,x,y,z,0,angle);
    }
    function cord(hex,points,radius,steps=16){
      append(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),steps,radius,8,false),hex);
    }
    function ring(hex,x,y,z,r,thickness,tilt=0){
      append(new T.TorusGeometry(r,thickness,8,28),hex,x,y,z,Math.PI/2+tilt);
    }
    function sprinkle(y,r,count,hex){
      for(let i=0;i<count;i++){
        const a=i*2.4,d=r*Math.sqrt((i+.5)/count);
        oval(hex,d*cos(a),y-.18*d*d,d*sin(a),.042,.022,.021,a);
      }
    }
    function gradient(a,b,t){return color(a).lerp(color(b),Math.max(0,Math.min(1,t)));}
    // Crystal dumpling with curved pleats radiating from a pinched seam.
    shape(36,80,(t,a)=>{
      const x=-cos(a)*sin(t),z=sin(a)*sin(t),h=cos(t);
      const fold=pow((1+cos(30*x+4*z-2.5*h))*.5,3)*Math.max(0,h+.45);
      return [.74*x,.48*h*(h<0?.66:1)+.039*fold,.56*z*(1+.084*fold)+.14*x*x];
    },(x,y,z)=>gradient(0xf57063,0xffe4ce,.05+1.08*x*x+.32*Math.abs(z)+.36*pow(.5+.5*cos(35*x+5*z-3*y),3)),.0);
    finish('水晶虾饺',.24);
    shape(20,64,(t,a)=>{
      const h=signed(cos(t),.39),r=.53*pow(sin(t),.32)*(1+.09*cos(11*a+.5*h))*(1+.07*h);
      return [-r*cos(a),.4*h+.038*sin(7*a)*sin(t),r*sin(a)];
    },0xeea125);
    oval(0xbd7046,0,.344,0,.47,.136,.47);
    for(let i=0;i<34;i++){
      const a=i*2.4,r=.40*Math.sqrt(i/34);
      oval(i<13?0xf55513:i%5?0xe39a69:0x659432,r*cos(a),.495-.72*r*r,r*sin(a),.066,.055,.063);
    }
    finish('蟹籽烧卖',.39);
    function bun(split,base){
      shape(32,72,(t,a)=>{
        const h=cos(t),r=.636*sin(t);
        const cut=split?pow(.5+.5*cos(3*a+.34*sin(5*t)),12)*pow(Math.max(0,h),4):0;
        return [-r*cos(a),.56*h*(h<0?.72:1)-.23*cut,r*sin(a)];
      },(x,y,z)=>gradient(base,0xb84d20,split?Math.max(0,.54-y)*5*Math.max(0,1-7*(x*x+z*z)):0));
    }
    bun(true,0xffe9cd);finish('蜜汁叉烧包',.82);
    // Wrinkled braised toes with a tapered palm and sliced peppers.
    for(let j=-1;j<=1;j++){
      shape(35,16,(t,a)=>{
        const u=t/Math.PI,r=.135*pow(sin(t),.38)*(1+.084*sin(36*t)+.14*cos(5*t));
        return [j*(.12+.30*u)-r*cos(a),.08*sin(t)+r*sin(a),.22-1.02*u];
      },0xa8320c);
    }
    oval(0xb6360e,0,.02,.32,.253,.193,.58);
    cord(0xc74817,[[0,0,.18],[-.33,.02,.23],[-.44,.07,.12]],.09);
    ring(0x6ca32b,.02,.234,.19,.149,.04,.23);ring(0xed2914,-.14,.21,-.29,.11,.034,-.18);
    for(let i=0;i<4;i++)oval(0x40221b,.16*cos(i*3),.206,i*.16-.22,.055,.037,.04);
    finish('豉汁凤爪',.26);
    function tart(){
      shape(20,80,(t,a)=>{
        const h=signed(cos(t),.35),r=.59*pow(sin(t),.28)*(1+.046*cos(20*a))*(1+.11*h);
        return [-r*cos(a),.223*h,r*sin(a)];
      },(x,y)=>gradient(0xa54813,0xf9b443,y*2+.5));
      ring(0xf1ad4e,0,.219,0,.57,.065);
      oval((x,y,z)=>gradient(0xffad09,0x9e4110,Math.max(0,sin(12*x+6*z)+cos(z*15)-.94)*.85),0,.215,0,.55,.082,.55);
      finish('葡式蛋挞',.34);
    }
    tart();
    box((x,y,z)=>gradient(0x30492a,0x819137,.34+.19*sin(42*x+18*z)+.13*cos(z*28)),0,0,0,.71,.31,.5,0,.37);
    for(const s of [-1,1]){
      cord(0xe7be79,[[s*.27,-.19,-.495],[s*.27,.23,-.47],[s*.25,.321,-.23],[s*.24,.32,.28],[s*.23,.23,.48],[s*.22,-.21,.49]],.024);
      cord(0xdba85e,[[0,.338,0],[s*.16,.43,-.12],[s*.25,.37,.066],[0,.338,0],[s*.38,.33,.23],[s*.63,.26,.39]],.022);
    }
    cord(0xf1ce8c,[[-.7,0,0],[-.62,.29,0],[0,.335,0],[.62,.29,0],[.7,0,0]],.023);
    finish('荷叶糯米鸡',.51);
    for(const s of [-1,1]){
      box(0xffead5,0,0,s*.22,.79,.19,.218,.02,.56);
      oval(0xed8260,.76,.01,s*.22,.09,.13,.148);
      cord(0xb9612b,[[-.43,.18,s*.22-.14],[-.35,.198,s*.22],[-.28,.18,s*.22+.14]],.017);
    }
    sprinkle(.20,.3,7,0x598333);finish('虾仁肠粉',.31);
    box((x,y,z)=>gradient(0xcd6719,0xffce66,.6+.22*sin(x*13+z*11)),0,0,0,.88,.245,.29,0,.53);
    for(const x of [-.67,.64])cord(0xd27c25,[[x,.02,-.28],[x,.24,-.12],[x,.24,.14],[x,.02,.28]],.018);
    finish('脆皮春卷',.47);
    for(let i=0;i<3;i++)box((x,y,z)=>gradient(0x8c2111,0xf27c47,.82-2*abs(z)),(i-1)*.38,.045*i,0,.238,.17,.48,-.18,.48);
    sprinkle(.26,.27,8,0xffd692);finish('蜜汁叉烧',.25);
    bun(false,0xfff5de);oval(0xffbf2f,0,.556,0,.086,.026,.086);finish('凤凰流沙包',.85);
    box(0xc68033,0,0,0,.56,.39,.5,0,.20);
    for(let i=0;i<26;i++)oval(0x995626,.47*sin(i*3.78),.39,.41*cos(i*1.32),.024,.009,.021);
    finish('古法马拉糕',.86);
    for(let i=0;i<5;i++)box(i%2?0xfffae6:0xffae13,0,.114*i,0,.59,.059,.44,0,.16);
    finish('香芒椰汁糕',.29);
    box(0xb42226,0,0,0,.8,.29,.31,0,.68);
    for(const s of [-1,1])oval(0xfbc676,s*.794,0,0,.046,.202,.199);
    sprinkle(.283,.21,6,0xfaf0cc);finish('金沙红米肠',.44);
    box(0xa2602a,0,0,0,.68,.222,.47,0,.15);
    for(let i=0;i<13;i++)box(0xffdc9e,.52*cos(i*2.43),.218,.354*sin(i*4.38),.055,.012,.048,i);
    finish('马蹄糕',.23);
    // Procedural fallback and scale reference for additions with no legacy mesh.
    box(0xf1efe7,0,0,0,.72,.19,.41);finish('萝卜糕',.43);
    oval(0xefe2c2,0,0,0,.52,.55,.52);oval(0x8b5a2b,0,.43,0,.35,.16,.35);finish('糯米烧卖',.37);
    oval(0xe8a63a,0,0,0,.65,.42,.65);finish('菠萝包',.46);
    for(let i=0;i<6;i++)box(i%2?0xf6f4ea:0x6dbe5b,0,i*.08,0,.7,.04,.39);
    finish('斑斓椰汁糕',.2);
    oval(0xb8e4bc,0,0,0,.63,.44,.51);finish('香茜饺',.23);
    oval(0x8a5a34,0,0,0,.59,.56,.59);finish('陈皮牛肉丸',.5);
    box(0x9a3218,0,0,0,.45,.25,.58);oval(0xead9b8,0,.23,0,.18,.08,.31);finish('蒸排骨',.17);
    for(const z of [-.13,.13])oval(0xe8b04a,0,0,z,.89,.21,.16);
    finish('油条',.39);
    function unpack(text,Type){
      const raw=atob(text), bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      return new Type(bytes.buffer);
    }
    function colorDumpling(name,rgb){
      if(name!=='水晶虾饺'&&name!=='香茜饺')return rgb;
      for(let i=0;i<rgb.length;i+=3){
        const r=rgb[i],g=rgb[i+1],b=rgb[i+2];
        if(name==='水晶虾饺'){
          const filling=Math.min(1,Math.max(0,(r-g)*2.4));
          rgb[i]=Math.min(1,r+.075);
          rgb[i+1]=g*(.83-.21*filling);
          rgb[i+2]=b*(.87-.18*filling);
        }else{
          rgb[i]=r*.65;
          rgb[i+1]=Math.min(1,g*1.04+.018);
          rgb[i+2]=b*.71;
        }
      }
      return rgb;
    }
    function imported(name,asset,reference){
      const g=new T.BufferGeometry();
      for(const key of ['position','normal','color']){
        const values=unpack(asset[key],Float32Array);
        g.setAttribute(key,new T.BufferAttribute(key==='color'?colorDumpling(name,values):values,3));
      }
      g.setIndex(new T.BufferAttribute(unpack(asset.index,Uint16Array),1));
      g.computeBoundingSphere();
      const target=reference.boundingSphere, source=g.boundingSphere;
      const k=target.radius/source.radius;
      const shift=target.center.clone().addScaledVector(source.center,-k);
      g.scale(k,k,k);g.translate(shift.x,shift.y,shift.z);
      g.computeBoundingSphere();g.name=name+' · GLB';
      return g;
    }
    const menu=window.TeaKitchen.names;
    for(const name of menu){
      const {g,mat}=recipes.get(name),asset=window.TeaDishGeo?.[name];
      foods.push(asset?imported(name,asset,g):g);
      if(asset)mat.roughness=asset.roughness;
      paints.push(mat);
    }
    // Contact shading is calculated in world space, independent of the
    // individual model's local lighting and the directional cast shadow.
    const contacts=Array.from({length:90},()=>new T.Vector4(0,0,0,0));
    const occlusion={value:1};
    for(const mat of [...paints,floor.material]){
      const decorate=mat.onBeforeCompile;
      mat.customProgramCacheKey=()=>mat===floor.material?'lined-bamboo':'porcelain-food';
      mat.onBeforeCompile=shader=>{
        decorate.call(mat,shader);
        shader.uniforms.centres={value:contacts};
        shader.uniforms.aoWeight=occlusion;
        shader.vertexShader='uniform vec4 centres[90]; uniform float aoWeight; varying float contact;\n'+
          shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
            vec3 worldP=(modelMatrix*vec4(transformed,1.)).xyz;
            vec3 worldN=normalize(mat3(modelMatrix)*normal);
            float occluded=0.;
            for(int j=0;j<90;j++){
              vec4 body=centres[j];
              vec3 toCentre=body.xyz-worldP;
              float dist=max(.001,length(toCentre));
              float facing=max(0.,dot(worldN,toCentre)/dist);
              float amount=min(1.,body.w/dist);
              occluded+=amount*amount*amount*facing;
            }
            contact=exp(-.61*min(1.75,occluded)*aoWeight);`);
        shader.fragmentShader='varying float contact;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
          'outgoingLight*=vec3(contact,.96*contact+.04,.92*contact+.08);\n#include <opaque_fragment>');
      };
    }
    const shrimp=menu.indexOf('水晶虾饺'),original=recipes.get('水晶虾饺').g;
    const sculpt=foods[shrimp],gloss=paints[shrimp].roughness;
    const collision=new Float32Array([...original.attributes.position.array,...sculpt.attributes.position.array]);
    function useBlender(enabled){
      foods[shrimp]=enabled?sculpt:original;
      paints[shrimp].roughness=enabled?gloss:.24;
    }
    return {vessel,foods,paints,contacts,occlusion,collision,useBlender};
  };
})();
