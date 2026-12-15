(() => {
  'use strict';
  const T=window.THREE, S=window.TeaSurface, K=window.TeaKitchen;
  const displayPose={rx:.37,ry:-.54,rz:0};

  window.mountSteamer=function(host,models,onVisibility,reduceMotion) {
    const scene=new T.Scene(), ids=new T.Scene(), nodes=new Map(), idPaints=new Map();
    const camera=new T.OrthographicCamera(-S.W/2,S.W/2,S.H/2,-S.H/2,.1,65);
    camera.position.set(0,S.aim+S.up*24,S.toward*24);
    camera.lookAt(0,S.aim,0); camera.updateMatrixWorld();
    scene.add(models.vessel);
    function idPaint(n) {
      if(!idPaints.has(n)) idPaints.set(n,new T.MeshBasicMaterial({color:new T.Color().setRGB(n/255,0,0),side:T.DoubleSide,toneMapped:false}));
      return idPaints.get(n);
    }
    models.vessel.children.forEach(m=>{
      if(!m.isMesh || m.userData.shadow) return;
      const obj=new T.Mesh(m.geometry,idPaint(m.geometry.type==='CircleGeometry'?0:254));
      obj.userData.owner=m.geometry.type==='CircleGeometry'?-1:253;
      obj.position.copy(m.position); obj.rotation.copy(m.rotation); obj.scale.copy(m.scale); ids.add(obj);
    });
    const sun=new T.DirectionalLight(0xfff4dd,2.37);
    sun.position.set(-9,14,5); sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-10,right:10,top:8,bottom:-8,near:.4,far:34});
    sun.shadow.mapSize.set(1024,1024); sun.shadow.bias=-.00055; sun.shadow.normalBias=.025;
    scene.add(sun,new T.HemisphereLight(0xfff7e9,0xbb9380,1.22));
    const back=new T.DirectionalLight(0xffecce,.73); back.position.set(3,5,-7); scene.add(back);
    const stage=document.createElement('canvas'); stage.setAttribute('aria-hidden','true'); host.prepend(stage);
    let gl, target, buffer, software, ctx, fallbackCanvas, frame=0, motion=null, state, mask, focus=null;
    let width=0,height=0, lost=false, keyboardFocus=false;
    const outline=document.createElement('canvas');
    outline.className='focus-outline';outline.hidden=true;outline.setAttribute('aria-hidden','true');host.append(outline);
    const outlineCtx=outline.getContext('2d');
    let marked=[];
    function drawOutline() {
      if(!mask || (!marked.length && (!keyboardFocus || focus==null))){outline.hidden=true;return;}
      if(outline.width!==mask.width || outline.height!==mask.height){outline.width=mask.width;outline.height=mask.height;}
      const ink=outlineCtx.createImageData(mask.width,mask.height), rgba=new Uint32Array(ink.data.buffer);
      const target=keyboardFocus?focus+1:-1, ids=mask.ids,w=mask.width;
      for(let k=0;k<ids.length;k++) {
        if(!ids[k] || (ids[k]!==target && !marked.includes(ids[k]-1)))continue;
        if(ids[k-3]!==ids[k] || ids[k+3]!==ids[k] || ids[k-3*w]!==ids[k] || ids[k+3*w]!==ids[k])rgba[k]=0xff97e6ff;
      }
      outlineCtx.putImageData(ink,0,0);outline.hidden=false;
    }
    function studioEnvironment(renderer) {
      const w=256,h=128,texels=new Float32Array(w*h*4);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
        const u=x/w,v=y/h;
        const softbox=(cx,cy,sw,sh)=>Math.exp(-(Math.abs((u-cx)/sw)**6+Math.abs((v-cy)/sh)**6));
        const key=softbox(.23,.73,.095,.11)*4.3, fill=softbox(.74,.64,.105,.065)*2.6;
        const ambient=.13+.25*Math.max(0,v-.4);
        const at=4*(y*w+x);
        texels.set([ambient+key+fill,ambient+key*.94+fill*.93,ambient+key*.88+fill,1],at);
      }
      const source=new T.DataTexture(texels,w,h,T.RGBAFormat,T.FloatType);
      source.mapping=T.EquirectangularReflectionMapping;source.needsUpdate=true;
      const pmrem=new T.PMREMGenerator(renderer), env=pmrem.fromEquirectangular(source);
      pmrem.dispose();source.dispose();return env.texture;
    }
    try {
      gl=new T.WebGLRenderer({canvas:stage,alpha:true,antialias:true,powerPreference:'high-performance'});
      gl.outputColorSpace=T.SRGBColorSpace; gl.toneMapping=T.ACESFilmicToneMapping; gl.toneMappingExposure=.86;
      gl.shadowMap.enabled=true; gl.shadowMap.type=T.PCFSoftShadowMap;gl.shadowMap.autoUpdate=false;
      scene.environment=studioEnvironment(gl);
      target=new T.WebGLRenderTarget(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false});
    } catch {gl=null;}
    function fallback() {
      if(!fallbackCanvas) {
        fallbackCanvas=document.createElement('canvas'); fallbackCanvas.setAttribute('aria-hidden','true');
        host.prepend(fallbackCanvas); ctx=fallbackCanvas.getContext('2d');
      }
      fallbackCanvas.hidden=false; stage.hidden=true;
      const w=Math.max(240,Math.min(1100,width));
      if(!software || fallbackCanvas.width!==w) {
        software=S.makeSurface(models,w,true);
        fallbackCanvas.width=w; fallbackCanvas.height=Math.round(w*S.H/S.W);
      }
      host.dataset.renderer='canvas3d';
    }
    function report(snapshot) {
      mask=snapshot;
      const visible=[];
      for(let i=0;i<90;i++) if(snapshot.area[i]) visible.push(i);
      onVisibility(visible);drawOutline();
    }
    function readMask() {
      gl.setRenderTarget(target); gl.setClearColor(0,0);
      gl.render(ids,camera);
      gl.readRenderTargetPixels(target,0,0,width,height,buffer);
      gl.setRenderTarget(null);
      const owners=new Uint8Array(width*height), area=new Uint32Array(90),points=[];
      for(let y=0;y<height;y++) {
        let off=(height-1-y)*width*4;
        for(let x=0;x<width;x++,off+=4) {
          const k=y*width+x,n=owners[k]=buffer[off];
          if(n<1 || n>90) continue;
          const size=++area[n-1];
          if(size===1 || (size & (size-1))===0) points[n-1]=k;
        }
      }
      report({ids:owners,area,points,width,height});
    }
    function apply(node,pose) {
      const radius=['豉汁凤爪','虾仁肠粉','脆皮春卷','金沙红米肠','油条','萝卜糕','斑斓椰汁糕'].includes(K.names[pose.dish])?.39:.53;
      models.contacts[pose.id].set(pose.x,pose.y,pose.z,radius*pose.scale);
      node.beauty.matrix.copy(S.matrixFor(pose));
      node.beauty.matrixWorldNeedsUpdate=true;
      node.id.matrix.copy(node.beauty.matrix); node.id.matrixWorldNeedsUpdate=true;
    }
    function sync() {
      if(gl)gl.shadowMap.needsUpdate=true;

      for(const contact of models.contacts)contact.w=0;
      for(const node of nodes.values()) {node.beauty.visible=false;node.id.visible=false;}
      for(const p of state.pieces) {
        if(!state.alive[p.id]) continue;
        let node=nodes.get(p.id);
        if(!node) {
          const beauty=new T.Mesh(), id=new T.Mesh();
          beauty.matrixAutoUpdate=id.matrixAutoUpdate=false; id.userData.owner=p.id;
          beauty.castShadow=beauty.receiveShadow=true; id.material=idPaint(p.id+1);
          scene.add(beauty); ids.add(id); node={beauty,id}; nodes.set(p.id,node);
        }
        node.beauty.geometry=node.id.geometry=models.foods[p.dish];
        node.beauty.material=focus===p.id?highlight[p.dish]:models.paints[p.dish];
        node.beauty.visible=node.id.visible=true;
        apply(node,K.poseFor(p,state.alive));
      }
    }
    const highlight=models.paints.map(m=>{const h=m.clone(); h.onBeforeCompile=m.onBeforeCompile; h.customProgramCacheKey=m.customProgramCacheKey; h.emissive.setHex(0xa9601f); h.emissiveIntensity=.48;return h;});
    function softwareDraw() {
      if(!state) return;
      const snap=software.draw(state.pieces,state.alive,K.poseFor,focus);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(snap.pixels.buffer),snap.width,snap.height),0,0);
      report(snap);
    }
    function draw() {
      if(!state || !width) return;
      if(gl&&!lost) {gl.render(scene,camera); readMask();}
      else softwareDraw();
    }
    function resize() {
      const rect=host.getBoundingClientRect();
      const ratio=Math.min(window.devicePixelRatio||1,1.6);
      const w=Math.max(1,Math.round(rect.width*ratio)),h=Math.max(1,Math.round(rect.height*ratio));
      if(w===width && h===height) return;
      width=w; height=h;
      if(gl&&!lost) {
        gl.setSize(w,h,false); target.setSize(w,h); buffer=new Uint8Array(w*h*4); host.dataset.renderer='webgl';
      } else fallback();
      draw();
    }
    function finishMotion() {
      cancelAnimationFrame(frame); frame=0; motion=null;

    }
    function update(next,mode) {
      const old=state;
      finishMotion(); state=next; focus=null; sync();
      if(!width) resize();
      if(gl && !lost && old && !reduceMotion() && (mode==='pick' || mode==='shake')) {
        const changes=[];
        for(const p of next.pieces) {
          if(!next.alive[p.id]) continue;
          const prev=old.pieces.find(o=>o.id===p.id);
          if(!prev) continue;
          const to=K.poseFor(p,next.alive);
          const from=prev;
          if(mode==='shake' || from.y!==to.y)
            changes.push({from,to,node:nodes.get(p.id)});
        }
        if(changes.length) {
          const began=performance.now(),duration=mode==='shake'?475:185;
          motion={mode};
          const animate=now=>{
            const t=Math.max(0,Math.min(1,(now-began)/duration));
            const fallTime=t;
            const fall=fallTime*fallTime*(2-fallTime);
            for(const {from,to,node,appearing} of changes) {
              let pose;
              if(mode==='shake'){
                const source=t<.45?from:to;
                const u=t<.45?1-t/.45:(t-.45)/.55;
                const scale=Math.max(.001,u*u*(3-2*u));
                pose={...source,scale:source.scale*scale,y:source.y+.52*(1-scale)};
              }else if(appearing){
                pose={...to,scale:to.scale*(.18+.82*fall)};
              }else{
                pose={...to,y:from.y+(to.y-from.y)*fall};
              }
              apply(node,pose);
            }
            gl.shadowMap.needsUpdate=true;gl.render(scene,camera);
            // The ID pass follows every rendered pose, including a transient
            // sliver exposed while neighbours settle after a fast second tap.
            readMask();
            if(t<1) frame=requestAnimationFrame(animate);
            else {motion=null;frame=0;}
          };
          animate(began);
          return;
        }
      }
      draw();
    }
    const pointerRay=new T.Raycaster(), pointerNDC=new T.Vector2();
    function pickAt(cx,cy) {
      if(!mask) return -1;
      const r=host.getBoundingClientRect(), x=Math.floor((cx-r.left)/r.width*mask.width), y=Math.floor((cy-r.top)/r.height*mask.height);
      if(x<0 || y<0 || x>=mask.width || y>=mask.height) return -1;
      const at=y*mask.width+x, value=mask.ids[at];
      if(gl && !lost && (!value || mask.ids[at-1]!==value || mask.ids[at+1]!==value ||
        mask.ids[at-mask.width]!==value || mask.ids[at+mask.width]!==value)) {
        pointerNDC.set((cx-r.left)/r.width*2-1,1-(cy-r.top)/r.height*2);
        pointerRay.setFromCamera(pointerNDC,camera);
        const nearest=pointerRay.intersectObjects(ids.children.filter(o=>o.visible),false)[0];
        return nearest?.object.userData.owner ?? -1;
      }
      return value-1;
    }
    function point(id) {
      const k=mask?.points[id]; if(k==null) return null;
      const r=host.getBoundingClientRect();
      return {x:r.left+(k%mask.width+.5)/mask.width*r.width,y:r.top+(Math.floor(k/mask.width)+.5)/mask.height*r.height};
    }
    function focusItem(id,key=false) {
      if(focus===id && key===keyboardFocus)return;
      keyboardFocus=key;
      const previous=focus; focus=id;drawOutline();
      if(gl&&!lost) {
        for(const i of [previous,id]) {
          const node=nodes.get(i); if(!node?.beauty.visible) continue;
          const d=state.pieces.find(p=>p.id===i).dish;
          node.beauty.material=(i===id||marked.includes(i)?highlight:models.paints)[d];
        }
        gl.render(scene,camera);
      } else softwareDraw();
    }
    const portraitScene=new T.Scene(), portraitCamera=camera.clone();
    const portraitMesh=new T.Mesh();
    portraitScene.add(portraitMesh, new T.HemisphereLight(0xfff7e9,0xbb9380,1.22));
    portraitScene.add(sun.clone(),back.clone());portraitScene.environment=scene.environment;
    const size=176;
    function dishView(dish,pose=displayPose) {
      const extent=models.foods[dish].boundingSphere.radius*1.12;
      if(!gl || lost || width<32)return S.renderPortrait(models,dish,pose,size,extent*2);
      portraitCamera.left=portraitCamera.bottom=-extent;
      portraitCamera.right=portraitCamera.top=extent;
      portraitCamera.position.set(0,S.up*12,S.toward*12);
      portraitCamera.lookAt(0,0,0); portraitCamera.updateProjectionMatrix();
      portraitMesh.geometry=models.foods[dish]; portraitMesh.material=models.paints[dish];
      portraitMesh.rotation.set(pose.rx,pose.ry,pose.rz,'YXZ');
      // Render to the screen framebuffer to use the exact same ACES and sRGB
      // transforms as the steamer. Copy and restore before the next paint.
      const side=Math.min(size,width,height);
      const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
      gl.setRenderTarget(null);gl.setViewport(0,0,side,side);gl.setScissor(0,0,side,side);gl.setScissorTest(true);
      try {
        models.occlusion.value=0;
        gl.render(portraitScene,portraitCamera);
        canvas.getContext('2d').drawImage(stage,0,height-side,side,side,0,0,size,size);
      } finally {
        models.occlusion.value=1;
        gl.setScissorTest(false);gl.setViewport(0,0,width,height);gl.render(scene,camera);
      }
      return canvas;
    }
    // A pickup turns from the exact pile orientation to its serving angle.
    // Reuse the scene, material and projection used for the order ticket.
    function turnToTray(piece,canvas,flight) {
      if(!gl || lost)return;
      const context=canvas.getContext('2d');
      let frame=0;
      function rotate() {
        if(!canvas.isConnected || lost || flight.playState==='finished')return;
        const t=flight.effect.getComputedTiming().progress || 0;
        const step=Math.min(6,Math.floor(t*7));
        if(step>frame){
          const rotation={};
          for(const axis of ['rx','ry','rz']){
            const diff=displayPose[axis]-piece[axis];
            rotation[axis]=piece[axis]+Math.atan2(Math.sin(diff),Math.cos(diff))*step/6;
          }
          rotation.rz+=.20*Math.sin(Math.PI*step/6);
          const art=dishView(piece.dish,rotation);
          context.clearRect(0,0,canvas.width,canvas.height);
          context.drawImage(art,0,0);
          frame=step;
        }
        if(step<6)requestAnimationFrame(rotate);
      }
      requestAnimationFrame(rotate);
    }
    new ResizeObserver(resize).observe(host);
    stage.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;finishMotion();fallback();draw();});
    stage.addEventListener('webglcontextrestored',()=>{lost=false;stage.hidden=false;fallbackCanvas.hidden=true;width=0;resize();});
    resize();
    function mark(ids){
      marked=ids;
      for(const [id,node] of nodes){
        if(!node.beauty.visible)continue;
        const dish=state.pieces.find(p=>p.id===id).dish;
        node.beauty.material=(ids.includes(id)||id===focus?highlight:models.paints)[dish];
      }
      if(gl&&!lost)gl.render(scene,camera);
      drawOutline();
    }
    return {resize,mark,update,dishView,turnToTray,portrait:piece=>dishView(piece.dish,K.poseFor(piece,state.alive)),hit:pickAt,point,focus:focusItem,get moving(){return !!motion;}};
  };
})();
