(() => {
  'use strict';
  // Projection intervals are conservative for the entire triangle mesh.
  // On a vertical drop every pair keeps at least one separating plane.
  const directions=[[0,1,0]];
  for(const slope of [0,.48,1.4,3.2]) {
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      directions.push([Math.cos(a),slope,Math.sin(a)*(slope===0?7.5/4.26:1)]);
    }
  }
  const bounds=new WeakMap();
  let models;
  function measure(p) {
    if(bounds.has(p))return bounds.get(p);
    const e=TeaSurface.matrixFor(p).elements;
    // Both variants share a conservative envelope, so a comparison never shifts the pile.
    const vertices=TeaKitchen.names[p.dish]==='水晶虾饺' && new URLSearchParams(location.search).has('compare')?models.collision:models.foods[p.dish].attributes.position.array;
    const spans=directions.map(([x,y,z])=>{
      const a=x*e[0]+y*e[1]+z*e[2], b=x*e[4]+y*e[5]+z*e[6], c=x*e[8]+y*e[9]+z*e[10];
      let lo=Infinity,hi=-Infinity;
      for(let k=0;k<vertices.length;k+=3){
        const v=a*vertices[k]+b*vertices[k+1]+c*vertices[k+2];
        lo=Math.min(lo,v);hi=Math.max(hi,v);
      }
      return {lo,hi};
    });
    const {up,toward}=TeaSurface;
    const a=e[1]*toward-e[2]*up,b=e[5]*toward-e[6]*up,c=e[9]*toward-e[10]*up;
    spans.top=-Infinity;
    for(let k=0;k<vertices.length;k+=3)
      spans.top=Math.max(spans.top,a*vertices[k]+b*vertices[k+1]+c*vertices[k+2]);
    bounds.set(p,spans);
    return spans;
  }
  function gap(p,q){
    const a=measure(p),b=measure(q),dx=q.x-p.x,dz=q.z-p.z;
    let rise=Infinity;
    for(let i=1;i<directions.length;i++){
      const [x,y,z]=directions[i],d=b[i].hi-a[i].lo+x*dx+z*dz+.009;
      if(y===0){if(d<=0)return -Infinity;}
      else rise=Math.min(rise,d/y);
    }
    return Math.min(rise,b[0].hi-a[0].lo+.009);
  }
  function base(p,below){
    let y=.012-measure(p)[0].lo;
    for(const q of below)y=Math.max(y,q.y+gap(p,q));
    return y;
  }
  function drop(entry,placed,r,lesson,avoid=[],expose=false){
    const p={...entry,x:0,y:0,z:0,rx:(r()-.5)*.53,ry:r()*Math.PI*2,rz:(r()-.5)*.62,
      scale:lesson===true?2.04:(lesson===2?1.54:1.85)+r()*.12,step:0};
    if(!lesson && entry.layer===1)p.scale*=.61;
    if(!lesson && entry.layer===2)p.scale*=.86;
    let spans=measure(p);
    let best=Infinity,choice;
    for(let i=0;i<420;i++){
      if(i%84===0 && i){
        if(choice)break;
        p.scale*=.90;
        bounds.delete(p);spans=measure(p);
      }
      const a=r()*Math.PI*2,d=Math.sqrt(r());
      p.x=7.4*d*Math.cos(a);p.z=4.2*d*Math.sin(a);
      if(!lesson && entry.layer===2 && i%3!==2){
        const target=placed[placed.length-15];
        p.x=target.x+(r()-.5)*.32;
        p.z=target.z+.32+(r()-.5)*.32;
      }
      const inside=directions.slice(1,17).every(([x,,z],j)=>
        x*p.x+z*p.z+spans[j+1].hi<.974*Math.hypot(7.50*x,4.26*z));
      if(!inside)continue;
      if(placed.some(q=>q.layer===p.layer && gap(p,q)!==-Infinity))continue;
      const y=base(p,placed);
      const protectedZone=placed.some(q=>avoid.includes(q.id)&&Math.hypot(q.x-p.x,q.z-p.z)<2.1);
      const top=(y-TeaSurface.aim)*TeaSurface.toward-p.z*TeaSurface.up+spans.top;

      if(top>4.82)continue;
      const spacing=placed.reduce((min,q)=>Math.min(min,(q.x-p.x)**2+
        (q.z-p.z+(y-q.y)*TeaSurface.toward/TeaSurface.up)**2),6);
      const spread=placed.length>=40 && !lesson?Math.min(3,spacing)*.53:0;
      const anchor=placed[placed.length-15];
      const align=!lesson&&anchor&&entry.layer===2?
        Math.min(10,(p.x-anchor.x)**2+(p.z-anchor.z-(y-anchor.y)*.35)**2)*2.6:0;
      const heightPreference=expose?-y*.54:y;
      const protection=protectedZone?(expose?5:2):0;
      const score=heightPreference+align-spread+spans[0].hi*.36+d*d*(lesson===true?1.1:.28)+r()*.38+protection
        -p.z*(expose?.72:lesson===true?0:.34)+Math.max(0,top-4.41)*40;
      if(score<best){best=score;choice={x:p.x,z:p.z,y};}
    }
    if(!choice){
      // Narrow residual pockets can still take a small piece at the edge.
      p.scale*=.72;bounds.delete(p);spans=measure(p);
      for(let x=-6;x<=6&&!choice;x+=.35)for(let z=-3;z<=3;z+=.35){
        p.x=x;p.z=z;
        if(!directions.slice(1,17).every(([a,,b],j)=>a*x+b*z+spans[j+1].hi<7.30))continue;
        if(!placed.some(q=>q.layer===p.layer&&gap(p,q)!==-Infinity)){
          choice={x,z,y:base(p,placed)};break;
        }
      }
      if(!choice)return null;
    }
    Object.assign(p,choice);
    p.order=1+placed.reduce((m,q)=>Math.max(m,q.order||0),0);
    return p;
  }
  function settle(pieces,alive){
    const placed=[], byId=new Map();
    for(const p of pieces.filter(p=>alive[p.id]).sort((a,b)=>a.order-b.order)){
      const y=base(p,placed);
      const next=y===p.y?p:{...p,y};
      bounds.set(next,measure(p));placed.push(next);byId.set(p.id,next);
    }
    return pieces.map(p=>byId.get(p.id)||p);
  }
  function arrange(stock,r,lesson=false){
    const placed=[];
    const lessonBoard=lesson===true;
    const perLayer=lessonBoard?6:15;
    for(let start=0;start<stock.length;start+=perLayer){
      const layer=1+start/perLayer, rows=stock.slice(start,start+perLayer);
      for(let attempt=0;attempt<=3;attempt++){
        placed.length=start;
        for(const [i,entry] of rows.entries()){
          let p;
          if(attempt<3){
            p=drop({...entry,layer},placed,r,lesson);
            if(!p||p.scale<.81)break;
          }else{
            // Last resort: disjoint bounding spheres on a staggered lattice.
            const x=(i%5-2)*2.23,z=(Math.floor(i/5)-1)*2.12;
            p={...entry,x,z,y:0,layer,order:start+i+1,step:0,rx:0,ry:r()*Math.PI*2,rz:0,
              scale:.84/(models.foods[entry.dish].boundingSphere.radius+models.foods[entry.dish].boundingSphere.center.length())};
            p.y=base(p,placed);
          }
          placed.push(p);
        }
        if(placed.length===start+rows.length)break;
      }
    }
    if(!lesson && stock.length===90){
      // Tuck small pieces underneath wider ones. Correct the depth offset in
      // screen space and re-settle the whole stack after each adjustment.
      const alive=Array(90).fill(1);
      for(let pass=0;pass<2;pass++){
        const original=placed.slice();
        for(let i=0;i<21;i++){
          const p=placed[i],cover=placed[i+ (i<15?15:30)];
          const near={...p,x:cover.x,z:cover.z-(cover.y-p.y)*TeaSurface.toward/TeaSurface.up};
          const spans=measure(p);
          if(!directions.slice(1,17).every(([x,,z],j)=>x*near.x+z*near.z+spans[j+1].hi<7.30))continue;
          bounds.set(near,spans);
          if(placed.some(q=>q!==p && q.layer===near.layer && gap(near,q)!==-Infinity))continue;
          placed[i]=near;
        }
        const settled=settle(placed,alive);
        const cropped=settled.some(p=>(p.y-TeaSurface.aim)*TeaSurface.toward-p.z*TeaSurface.up+measure(p).top>4.94);
        if(cropped){placed.splice(0,placed.length,...original);break;}
        placed.splice(0,placed.length,...settled);
      }
    }
    return placed;
  }
  window.Packing={init:m=>{models=m;},arrange,drop,settle,gap,measure};
})();
