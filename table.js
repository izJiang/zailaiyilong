(() => {
  'use strict';
  // Printed still life. The entrance and the playing table share the same
  // little set of porcelain, bamboo and pastry drawing primitives.
  const tau=Math.PI*2, ink='#50331f', blue='#628199', pale='#afc3ca', white='#fffdf4', jade='#879984';
  let c,seed=431;
  function random(){seed=seed*16807%2147483647;return seed/2147483647;}
  function sheet(id,w,h){
    const canvas=document.getElementById(id);
    canvas.width=w*2;canvas.height=h*2;
    c=canvas.getContext('2d');c.scale(2,2);c.lineCap='round';c.lineJoin='round';
  }
  function local(x,y,s,draw,angle=0){c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);draw();c.restore();}
  function oval(x,y,w,h,col,a=0){
    c.beginPath();c.ellipse(x,y,w,h,a,0,tau);c.fillStyle=col;c.fill();
  }
  function path(d,col,width=0){
    const p=new Path2D(d);
    if(width){c.lineWidth=width;c.strokeStyle=col;c.stroke(p);}
    else{c.fillStyle=col;c.fill(p);}
  }
  function flower(x,y,s,col){
    local(x,y,s,()=>{
      for(let n=0;n<6;n++){c.rotate(tau/6);oval(0,-5,2.8,4.5,col);}
      oval(0,0,2.2,2.2,white);
    });
  }
  function saucer(x,y,s,col=blue){
    local(x,y,s,()=>{
      oval(6,10,107,37,'#21130930');oval(0,6,106,37,'#ddd9cc');
      oval(0,0,110,38,white);oval(0,0,103,34,col);oval(0,-1,100,32,white);
      oval(0,0,83,26,'#eae7dc');
      for(let i=0;i<26;i++){
        const a=i*tau/26,dx=92*Math.cos(a),dy=28*Math.sin(a);
        if(i%2)flower(dx,dy,.49,col);
        else oval(dx,dy,4.5,1.65,col,.42*Math.sin(a*2));
      }
    });
  }
  function cup(x,y,s){
    local(x,y,s,()=>{
      saucer(0,26,.57,pale);
      oval(0,26,24,8,blue);
      path('M-45 -9 Q-43 29 0 29 Q43 29 45 -9Z','#eae7d9');
      path('M-43 0 Q0 20 43 0','#7a94a2',2);
      oval(0,-9,45,15,white);oval(0,-9,40,12,'#d5cbb7');oval(0,-6,38,9,'#a75624');
      for(let i=-2;i<=2;i++)flower(i*13,17-i*i*1.55,.55,blue);
    });
  }
  function kettle(x,y,s){
    local(x,y,s,()=>{
      oval(4,96,103,20,'#241c1329');
      path('M-72 -25 C-77 -94 -126 -178 -9 -180 S79 -120 72 -26','#ccaa62',10);
      path('M-57 -174 Q-10 -187 39 -176',ink,14);
      for(let i=0;i<14;i++)path('M'+(-50+6*i)+' '+(-177-4*Math.sin(i*.23))+'l2 7','#966639',1.1);
      path('M-82 59 C-142 45 -123 -9 -166 -29 Q-150 -40 -133 -25 C-103 1 -109 8 -74 11Z','#d9ded6');
      oval(-154,-30,13,3.5,'#635142',-.23);
      oval(0,84,78,25,blue);
      path('M-63 -52 C-101 -16 -116 49 -74 86 Q0 121 74 86 C115 54 101 -18 61 -52Z','#f0f0e7');
      path('M-96 22 Q-99 72 -72 85 Q-30 104 24 99 Q-67 92 -70 44Z','#e0e3da');
      oval(0,-48,67,25,pale);oval(0,-53,60,20,white);oval(0,-58,50,15,'#364a4d');
      path('M-50 -61 Q-32 -87 0 -87 Q33 -87 50 -61 Q0 -39 -50 -61Z','#edeadf');
      oval(0,-86,15,9,blue);
      path('M-53 -65 Q0 -43 53 -65',blue,2);
      for(const i of [-1,1]){oval(i*72,-32,10,17,'#ddddd2',-.4*i);oval(i*73,-42,5,4,ink);}
      for(let i=-5;i<=5;i++)flower(i*11,-29-i*i*.55,.34,white);
      for(let i=-2;i<=2;i++){
        flower(i*22,34-7*Math.cos(i*2),1.12,blue);
        oval(i*22+8,45,7,2.6,jade,-.65);
      }
      path('M-80 71 Q0 106 80 71',blue,2);
    });
  }
  function bun(x,y,s,kind=0){
    local(x,y,s,()=>{
      const base=['#fff6dc','#fbd9bf','#f5bf61','#df9b5a'][kind];
      const fold=['#dfc8a5','#e9a288','#d99837','#a76032'][kind];
      oval(1,3,41,12,'#57332132');
      path('M-43 -8 C-43 -26 -20 -48 0 -48 C22 -48 45 -26 43 -5 C40 17 -42 19 -43 -8',base);
      for(let i=-3;i<=3;i++){
        const dx=i*10;
        path('M'+(i*2)+' -44 Q'+(dx*1.12)+' -27 '+dx+' -4 Q'+(dx*.82)+' -22 '+(i*2-1)+' -42',fold);
      }
      const garnish=['#829145','#dc703a','#efa439','#779344'][kind];
      for(let i=-2;i<=2;i++)oval(i*4,-45+Math.abs(i)*1.3,3.1,4.1,garnish,i*.31);
    });
  }
  function bamboo(x,y,s,kind,lid=false){
    local(x,y,s,()=>{
      oval(4,76,124,40,'#27181229');
      path('M-122 0 H122 V65 C122 125 -122 125 -122 65Z','#dfad71');
      for(let i=0;i<9;i++){
        const dy=i*7;
        path('M-121 '+dy+'c0 58 242 58 242 0',i===1||i===8?'#b57d40':'#cc9658',i===1?2:1);
      }
      oval(0,0,122,46,'#ffda99');oval(0,1,114,40,'#b57b42');oval(0,9,109,32,'#815335');
      if(lid){
        c.save();c.beginPath();c.ellipse(0,0,113,41,0,0,tau);c.clip();
        oval(0,0,113,42,'#eac087');
        for(let j=-200;j<200;j+=23){
          path('M'+j+' -45l100 85','#c28e56',3);
          path('M'+j+' -45l-100 85','#c28e56',3);
        }
        c.restore();path('M-10 0q10 -24 20 0',ink,5);
      }else{
        bun(-49,4,1.03,kind);bun(42,1,1.06,kind);bun(-1,32,1.09,kind);
        path('M-122 0 C-122 62 122 62 122 0 C113 55 -113 55 -122 0','#ffe2a7');
      }
      for(const dx of [-92,82]){
        path('M'+dx+' 39l10 11 -9 8 10 9','#80512c',2.6);
        path('M'+(dx+9)+' 39v29','#99602f',1.4);
      }
    });
  }
  function parcel(x,y,s){
    local(x,y,s,()=>{
      path('M-51 -5L-43 -42Q-34 -55 35 -47L53 -22L48 4Q22 19 -51 -5','#687148');
      path('M-43 -42L26 -28L48 4L-19 -10Z','#859058');
      path('M-20 -49L-6 -31L-11 6M16 -48L28 -26L26 9M-49 -18L43 -8','#e0c68b',2);
    },-.15);
  }
  function sticks(x,y,s,angle){
    local(x,y,s,()=>{
      oval(0,14,18,10,'#a4b6a5',1.25);
      for(let i=0;i<2;i++)path('M-85 '+(i*12)+' l252 '+(i*6)+' v8 l-252 '+(-i*6-4)+'Z','#39251e');
    },angle);
  }
  sheet('facade',1440,900);
  // Oval walnut table, cropped at the lower right.
  oval(1160,791,825,403,'#261e1c');oval(1160,755,825,399,'#4a362e');
  oval(1160,750,818,392,'#594037');oval(1160,747,814,391,'#402f29');
  for(let i=0;i<3200;i++){
    const x=1440*random(),y=900*random();
    if(((x-1160)/814)**2+((y-747)/391)**2<1)oval(x,y,random()*1.7,random()*1.1,'#f7d19238');
  }
  kettle(1065,325,1.12);
  cup(1230,403,.83);
  saucer(783,506,1.39);bamboo(783,407,1.08,0);
  saucer(1395,603,1.54,pale);bamboo(1390,510,1.13,2);bamboo(1390,431,1.13,0,true);
  saucer(1085,668,1.83,pale);bamboo(1085,542,1.39,1);
  saucer(585,675,1.4);bun(526,665,1.08,2);bun(609,648,1,2);bun(608,686,1.04,2);
  cup(866,725,1.13);
  saucer(1322,816,1.44,jade);parcel(1272,797,1);parcel(1360,809,1.11);
  sticks(695,860,1.13,-.32);
  cup(454,836,1.1);
  // Re-use the crockery as small, non-interactive table details on the playfield.
  sheet('cloth',1440,900);
  oval(720,1280,1250,627,'#47352d');
  saucer(53,813,1.03);parcel(12,789,.83);parcel(92,813,.71);
  sticks(215,836,.84,-.54);
  kettle(1357,796,.66);cup(1200,842,.71);
  // Seamless paper fibres cover both artwork and live game geometry.
  const tile=document.createElement('canvas');
  tile.width=tile.height=384;
  const ctx=tile.getContext('2d'),img=ctx.createImageData(384,384);
  for(let i=0;i<img.data.length;i+=4){
    const value=255*random();
    img.data[i]=value;img.data[i+1]=value;img.data[i+2]=value;img.data[i+3]=255;
  }
  ctx.putImageData(img,0,0);
  const inkTile=document.createElement('canvas');
  inkTile.width=inkTile.height=240;
  const dry=inkTile.getContext('2d');
  dry.fillStyle='#000';dry.fillRect(0,0,240,240);
  dry.globalCompositeOperation='destination-out';
  for(let i=0;i<195;i++){
    const x=random()*240,y=random()*240,size=.25+random()**4*1.7;
    dry.globalAlpha=.65+random()*.35;
    dry.beginPath();dry.ellipse(x,y,size*1.3,size,.5,0,tau);dry.fill();
    if(size>1)dry.fillRect(x+3,y+2,1.3,1.2);
  }
  document.body.style.setProperty('--dry-ink','url('+inkTile.toDataURL()+')');
  document.body.style.setProperty('--paper-noise','url('+tile.toDataURL()+')');
})();
