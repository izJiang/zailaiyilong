(() => {
  'use strict';

  const T = window.THREE;
  const W = 16.65, H = 10, tilt = 1.30;
  const up = Math.sin(tilt), toward = Math.cos(tilt);
  const aim = 1.76;
  const light = new T.Vector3(-.48,.82,.28).normalize();
  const half = light.clone().add(new T.Vector3(0,up,toward)).normalize();
  const scaleColor = x => Math.max(0, Math.min(255, Math.round(255 * (x <= .00313 ? x*12.92 : 1.055*Math.pow(x,1/2.4)-.055))));
  const rotation = new T.Euler(0,0,0,'YXZ');
  const q = new T.Quaternion(), xyz = new T.Vector3(), sc = new T.Vector3();

  function matrixFor(pose) {
    rotation.set(pose.rx,pose.ry,pose.rz,'YXZ');
    return new T.Matrix4().compose(xyz.set(pose.x,pose.y,pose.z), q.setFromEuler(rotation), sc.setScalar(pose.scale));
  }

  function project(x,y,z) { return [(x+W/2)/W, .5+(z*up-(y-aim)*toward)/H]; }

  // Orthographic triangle depth stamps. The solver samples physical surfaces
  // and the canvas renderer uses the same triangles at display resolution.
  function stamp(geometry, matrix, width, height, paint, shaded) {
    const pos = geometry.attributes.position, norm = geometry.attributes.normal, tint = geometry.attributes.color;
    const xs = new Float32Array(pos.count), ys = new Float32Array(pos.count), ds = new Float32Array(pos.count);
    const rgb = shaded ? new Uint8Array(pos.count*3) : null;
    const vec = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3().getNormalMatrix(matrix);
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    for (let i=0; i<pos.count; i++) {
      vec.fromBufferAttribute(pos,i).applyMatrix4(matrix);
      const x=(.5+vec.x/W)*width, y=(.5+(vec.z*up-(vec.y-aim)*toward)/H)*height;
      xs[i]=x; ys[i]=y; ds[i]=vec.z*toward+vec.y*up;
      x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y);
      if (rgb) {
        n.fromBufferAttribute(norm,i).applyMatrix3(nm).normalize();
        const lit=.58+.68*Math.max(0,n.dot(light))+.10*n.y;
        const shine=Math.pow(Math.max(0,n.dot(half)), 32)*.13;
        for (let j=0;j<3;j++) {
          const base=(tint ? tint.array[i*3+j] : 1)*[paint.r,paint.g,paint.b][j];
          rgb[i*3+j]=scaleColor(base*lit+shine);
        }
      }
    }
    x0=Math.max(0,Math.floor(x0)); y0=Math.max(0,Math.floor(y0));
    x1=Math.min(width-1,Math.ceil(x1)); y1=Math.min(height-1,Math.ceil(y1));
    const w=Math.max(0,x1-x0+1), h=Math.max(0,y1-y0+1);
    const depth=new Float32Array(w*h).fill(-Infinity), rgba=shaded ? new Uint32Array(w*h) : null;
    const indices=geometry.index?.array, len=indices?.length ?? pos.count;
    for (let i=0;i<len;i+=3) {
      const a=indices ? indices[i] : i,b=indices ? indices[i+1] : i+1,c=indices ? indices[i+2] : i+2;
      const ax=xs[a],ay=ys[a], bx=xs[b]-ax,by=ys[b]-ay, cx=xs[c]-ax,cy=ys[c]-ay;
      const det=bx*cy-by*cx;
      if (Math.abs(det)<1e-7) continue;
      const lx=Math.max(x0,Math.ceil(Math.min(ax,xs[b],xs[c])-.5)), hx=Math.min(x1,Math.floor(Math.max(ax,xs[b],xs[c])-.5));
      const ly=Math.max(y0,Math.ceil(Math.min(ay,ys[b],ys[c])-.5)), hy=Math.min(y1,Math.floor(Math.max(ay,ys[b],ys[c])-.5));
      for (let y=ly;y<=hy;y++) for (let x=lx;x<=hx;x++) {
        const dx=x+.5-ax,dy=y+.5-ay, u=(dx*cy-dy*cx)/det,v=(dy*bx-dx*by)/det;
        if (u<0 || v<0 || u+v>1) continue;
        const at=(y-y0)*w+x-x0, z=ds[a]+u*(ds[b]-ds[a])+v*(ds[c]-ds[a]);
        if (depth[at]>=z) continue;
        depth[at]=z;
        if (rgba) {
          let value=0xff000000;
          for (let j=0;j<3;j++) {
            const k=rgb[a*3+j];
            value|=(Math.round(k+u*(rgb[b*3+j]-k)+v*(rgb[c*3+j]-k)) << (8*j));
          }
          rgba[at]=value;
        }
      }
    }
    return {x:x0,y:y0,w,h,depth,rgba};
  }

  function blend(s, width, depth, owners, id, colors) {
    let k=0;
    for (let y=0;y<s.h;y++) {
      let o=(y+s.y)*width+s.x;
      for (let x=0;x<s.w;x++,k++,o++) {
        if (s.depth[k]<=depth[o]) continue;
        depth[o]=s.depth[k]; owners[o]=id;
        if (colors) colors[o]=s.rgba[k];
      }
    }
  }

  function makeSurface(models,width,shaded=false) {
    const height=Math.round(width*H/W), size=width*height;
    const base=new Float32Array(size).fill(-Infinity), rim=new Uint8Array(size);
    const wood=shaded ? new Uint32Array(size) : null;
    models.vessel.updateMatrixWorld();
    for (const mesh of models.vessel.children) {
      if (!mesh.isMesh || mesh.userData.shadow) continue;
      const s=stamp(mesh.geometry,mesh.matrixWorld,width,height,mesh.material.color,shaded);
      const floor=mesh.geometry.type==='CircleGeometry';
      if(floor && shaded && mesh.material.map?.image) {
        const image=mesh.material.map.image, tex=image.getContext('2d').getImageData(0,0,image.width,image.height).data;
        for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++) {
          const wx=((x+s.x+.5)/width-.5)*W, wz=(((y+s.y+.5)/height-.5)*H-aim*toward)/up;
          const u=Math.max(0,Math.min(image.width-1,Math.floor((.5+wx/15.0)*image.width)));
          const v=Math.max(0,Math.min(image.height-1,Math.floor((.5+wz/8.52)*image.height)));
          const at=(v*image.width+u)*4;
          s.rgba[y*s.w+x]=0xff000000|tex[at]|tex[at+1]<<8|tex[at+2]<<16;
        }
      }
      blend(s,width,base,rim,floor ? 0 : 254,wood);
    }
    const inside=[];
    for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
      const wx=((x+.5)/width-.5)*W, wz=(((y+.5)/height-.5)*H-aim*toward)/up;
      if((wx/7.50)**2+(wz/4.26)**2<1)inside.push(y*width+x);
    }
    function coverage(snapshot) {
      let covered=0;
      for(const k of inside) if(snapshot.ids[k]>0 && snapshot.ids[k]<91)covered++;
      return covered/inside.length;
    }
    let cache=new WeakMap();
    const whites=new T.Color(0xffffff);
    function draw(pieces, alive, poseFor, focus=-1) {
      const depth=base.slice(), ids=rim.slice(), pixels=wood?.slice();
      for (const piece of pieces) {
        if (!alive[piece.id]) continue;
        const pose=poseFor(piece,alive);
        let variants=cache.get(piece);
        if (!variants) { variants=new Map(); cache.set(piece,variants); }
        const key=models.foods[piece.dish].id+'/'+pose.step;
        let s=variants.get(key);
        if (!s) {
          s=stamp(models.foods[piece.dish],matrixFor(pose),width,height,whites,shaded);
          variants.set(key,s);
        }
        blend(s,width,depth,ids,piece.id+1,pixels);
      }
      const area=new Uint32Array(90), points=[];
      for (let k=0;k<size;k++) {
        const id=ids[k]-1;
        if (id<0 || id>=90) continue;
        const count=++area[id];
        // Pick a point strictly on the surface, including one-pixel slivers.
        if (count===1 || (count & (count-1))===0) points[id]=k;
        if (pixels && id===focus) {
          const c=pixels[k];
          pixels[k]=0xff000000 | Math.min(255,(c&255)+32) | (Math.min(255,((c>>>8)&255)+24)<<8) | (Math.min(255,((c>>>16)&255)+6)<<16);
        }
      }
      return {ids, area, points, pixels, width, height};
    }
    return {draw, coverage, clear(){cache=new WeakMap();}};
  }
  function renderPortrait(models,dish,angles,size,span) {
    const width=Math.round(size*W/span),height=Math.round(size*H/span);
    const matrix=matrixFor({...angles,x:0,y:aim,z:0,scale:1});
    const s=stamp(models.foods[dish],matrix,width,height,new T.Color(0xffffff),true);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');
    ctx.putImageData(new ImageData(new Uint8ClampedArray(s.rgba.buffer),s.w,s.h),Math.round(s.x-(width-size)/2),Math.round(s.y-(height-size)/2));
    return canvas;
  }
  window.TeaSurface={renderPortrait,W,H,up,toward,aim,project,matrixFor,makeSurface};
})();
