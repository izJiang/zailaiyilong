(() => {
  'use strict';
  const names=['水晶虾饺','蟹籽烧卖','蜜汁叉烧包','豉汁凤爪','葡式蛋挞','荷叶糯米鸡','虾仁肠粉','脆皮春卷','蜜汁叉烧','凤凰流沙包','古法马拉糕','香芒椰汁糕','金沙红米肠','马蹄糕','萝卜糕','糯米烧卖','菠萝包','斑斓椰汁糕','香茜饺','陈皮牛肉丸','蒸排骨','油条'];
  function rng(seed) {
    let v=seed>>>0;
    return () => {v=(v+0x6d2b79f5)>>>0; let n=Math.imul(v^(v>>>15),v|1); n^=n+Math.imul(n^(n>>>7),n|61); return ((n^(n>>>14))>>>0)/4294967296;};
  }
  function shuffle(list,r) {
    const out=[...list];
    for(let i=out.length-1;i>0;i--){const j=Math.floor(r()*(i+1)); [out[i],out[j]]=[out[j],out[i]];}
    return out;
  }
  function counts(list) {const out=Array(names.length).fill(0);for(const d of list)out[d]++;return out;}
  const poseFor=p=>p;
  const prices={undo:10,move:15,shake:20,hint:8};
  function remaining(s){return s.alive.reduce((a,b)=>a+b,0);}
  const starters=['水晶虾饺','蟹籽烧卖','凤凰流沙包'];
  const levels=[
    {id:'tutorial', title:'开档迎客', reward:'蜜汁叉烧包', duration:150, ticket:60, size:9, stars:[3,3,3], layout:true},
    {id:'market', title:'街坊早市', reward:'菠萝包', duration:180, ticket:25, size:78, stars:[10,13,15], layout:false},
    {id:'rush', title:'茶楼满座', reward:'豉汁凤爪', duration:180, ticket:20, size:81, stars:[12,15,18], layout:false},
    {id:'banquet', title:'周日茶宴', reward:'斑斓椰汁糕', duration:180, ticket:16, size:90, stars:[14,17,20], layout:false}
  ];
  const config=id=>levels.find(l=>l.id===id);
  const held=s=>counts([...s.tray,...s.reserve]);
  let surface;
  function surfaceQuota(s){
    const [pass,twoStars]=config(s.level).stars;
    if(s.table<pass-1)return 3;
    if(s.table<twoStars-1)return 2;
    return 1;
  }
  // Keep the early orders readable, then reduce help as the player nears each star.
  function surfaceArea(s){
    return surface?.draw(s.pieces,s.alive,poseFor).area;
  }
  function stars(s){
    return config(s.level).stars.reduce((n,target)=>n+(s.score>=target?1:0),0);
  }
  function create(level,seed){
    const stage=config(level),random=rng(seed),index=levels.indexOf(stage);
    const rewards=levels.map(l=>l.reward);
    const menu=index===0?starters:names.filter(n=>!rewards.includes(n)||rewards.indexOf(n)<index);
    const pool=menu.map(n=>names.indexOf(n));
    const active=shuffle(pool,random).slice(0,3);
    const stock=Array.from({length:stage.size},(_,id)=>({id,dish:pool[id%pool.length]}));
    const opening=shuffle(stock,random);
    if(index>0){
      const front=[];
      for(const dish of active){
        front.push(...opening.filter(p=>p.dish===dish).slice(0,3));
      }
      const ids=new Set(front.map(p=>p.id));
      opening.splice(0,opening.length,...opening.filter(p=>!ids.has(p.id)),...shuffle(front,random));
    }
    const pieces=Packing.arrange(opening,random,stage.layout);
    return {rules:2,level,seed,pool,pieces,active,alive:pieces.map(()=>1),deadline:active.map(()=>stage.ticket*1000),
      tickets:[0,1,2],serial:3,cycle:0,table:0,score:0,missed:0,served:counts([]),tray:[],reserve:[],plates:[],
      earned:0,elapsed:0,started:false,combo:0,best:0,lastMatch:-10000,status:'playing',used:{},revived:false};
  }
  function trays(tray){
    return [...new Set(tray)].map(dish=>tray.filter(d=>d===dish));
  }
  function traySlot(tray,dish){
    const groups=trays(tray),group=groups.findIndex(row=>row[0]===dish);
    if(group>=0)return group*3+groups[group].length;
    return groups.length<2?groups.length*3:-1;
  }
  function collectPlates(s){
    for(let i=0;i<s.plates.length;){
      const d=s.plates[i];
      if(s.active.includes(d)&&traySlot(s.tray,d)>=0)s.tray.push(s.plates.splice(i,1)[0]);
      else i++;
    }
  }
  function renew(s,slot,visible=[]){
    const previous=s.active[slot], stock=counts(s.pieces.filter(p=>s.alive[p.id]).map(p=>p.dish));
    const exposed=counts(s.pieces.filter(p=>s.alive[p.id]&&visible.includes(p.id)).map(p=>p.dish));
    const plates=counts(s.plates);
    const choices=shuffle(s.pool.filter(d=>d===previous||!s.active.includes(d)),rng(s.seed^Math.imul(s.serial,0x9e3779b1)));
    const visibleWeight=s.level==='tutorial'||surfaceQuota(s)>1?7:3;
    const rate=d=>3*Math.min(3,stock[d]+plates[d])+visibleWeight*Math.min(3,exposed[d]+plates[d])+(d!==previous?4:0);
    choices.sort((a,b)=>rate(b)-rate(a));
    s.active[slot]=choices[0];
    s.deadline[slot]=s.elapsed+config(s.level).ticket*1000;
    s.tickets[slot]=s.serial++;
  }
  function refill(s,visible=[],requested=[]){
    const vacancy=s.alive.length-remaining(s);
    const placed=s.pieces.filter(p=>s.alive[p.id]);
    const stock=counts(placed.map(p=>p.dish)), ready=held(s);
    const assisted=s.level!=='tutorial';
    const quota=surfaceQuota(s);
    if(!vacancy || (!assisted && vacancy<3 && s.active.every(d=>stock[d]+ready[d]>=3)))return s;
    const visibleIds=new Set(visible);
    const exposed=counts(placed.filter(p=>visibleIds.has(p.id)).map(p=>p.dish));
    const available=s.active.filter(d=>traySlot(s.tray,d)>=0);
    const next={...s,alive:s.alive.slice(),pieces:s.pieces.slice(),cycle:s.cycle+1};
    const random=rng(s.seed^Math.imul(next.cycle,0x85ebca6b));
    for(let id=0;id<s.alive.length;id++){
      if(s.alive[id])continue;
      // Near three stars, reserve visible replenishment for a pile with no eligible pick.
      const needsSurface=assisted&&(quota>1||!available.some(d=>exposed[d]>0))
        ?available.filter(d=>exposed[d]<Math.max(1,quota-ready[d])):[];
      const rank=d=>exposed[d]+ready[d]-(requested.includes(d)?0.6:0);
      needsSurface.sort((a,b)=>rank(a)-rank(b));
      const weakest=needsSurface[0]??s.active.find(d=>stock[d]+ready[d]<3);
      const dish=weakest??s.pool[Math.floor(random()*s.pool.length)];
      const layer=Math.max(1,...placed.map(p=>p.layer))+1;
      const avoid=placed.filter(p=>s.active.includes(p.dish)&&(assisted?visibleIds.has(p.id):!s.active.includes(dish))).map(p=>p.id);
      const piece=Packing.drop({id,dish,layer,refillAt:next.cycle},placed,random,config(s.level).layout,avoid,needsSurface.length>0);
      if(!piece)continue;
      next.alive[id]=1;
      const index=next.pieces.findIndex(p=>p.id===id);
      if(index<0)next.pieces.push(piece);
      else next.pieces[index]=piece;
      placed.push(piece);stock[dish]++;exposed[dish]++;
    }
    // If the pile dwindles and no valid placement was found, rebuild a shallow stock.
    if((assisted&&next.alive.includes(0)) || remaining(next)<Math.min(s.alive.length,6)){
      const stock=next.alive.map((_,id)=>({id,dish:next.pieces.find(p=>p.id===id)?.dish??s.pool[id%s.pool.length]}));
      next.pieces=Packing.arrange(shuffle(stock,random),random,config(s.level).layout);
      next.alive.fill(1);
    }
    return next;
  }
  function guideStock(s,requested=[]){
    if(s.level==='tutorial'||s.status!=='playing'||!surface)return s;
    const quota=surfaceQuota(s), ready=held(s);
    const eligible=s.active.filter(d=>traySlot(s.tray,d)>=0);
    const facing=piece=>area[piece.id]>=15;
    let area=surfaceArea(s),next=s;
    const visibleCount=d=>next.pieces.filter(p=>next.alive[p.id]&&p.dish===d&&facing(p)).length;
    if(quota===1 && eligible.some(d=>visibleCount(d)>0))return s;
    const loaded=eligible.filter(d=>ready[d]>0);
    // Support the basket the player is filling before promoting a new ticket.
    loaded.sort((a,b)=>Number(b===s.last?.dish)-Number(a===s.last?.dish)||ready[b]-ready[a]);
    eligible.sort((a,b)=>Number(requested.includes(b))-Number(requested.includes(a))||visibleCount(b)-visibleCount(a));
    const target=loaded[0]??eligible[0];
    if(target==null)return s;
    if(!loaded.length&&!requested.includes(target)&&eligible.some(d=>visibleCount(d)>=quota))return s;
    const random=rng(s.seed^Math.imul(s.serial+s.cycle,0x51d7348d));
    const want=Math.max(1,quota-ready[target]), tried=new Set();
    for(let attempt=0;attempt<5&&visibleCount(target)<want;attempt++){
      const hidden=next.pieces.filter(p=>next.alive[p.id]&&!facing(p)&&!tried.has(p.id));
      const totals=counts(next.pieces.filter(p=>next.alive[p.id]).map(p=>p.dish));
      // Move an existing hidden piece first. When substituting a hidden filler, keep its type in the pile.
      const source=hidden.find(p=>p.dish===target)??hidden.find(p=>!s.active.includes(p.dish)&&totals[p.dish]>1);
      if(!source)break;
      tried.add(source.id);
      const alive=next.alive.slice();alive[source.id]=0;
      const settled=Packing.settle(next.pieces,alive),placed=settled.filter(p=>alive[p.id]);
      const layer=Math.max(1,...placed.map(p=>p.layer))+1;
      const avoid=placed.filter(p=>p.dish===target&&facing(p)).map(p=>p.id);
      const piece=Packing.drop({id:source.id,dish:target,layer,refillAt:s.cycle+1},placed,random,false,avoid,true);
      if(!piece)continue;
      const pieces=settled.map(p=>p.id===source.id?piece:p);
      const candidate={...next,pieces,cycle:s.cycle+1};
      const updated=surfaceArea(candidate);
      const count=pieces.filter(p=>candidate.alive[p.id]&&p.dish===target&&updated[p.id]>=15).length;
      if(count<=visibleCount(target))continue;
      next=candidate;area=updated;
    }
    return next;
  }
  function fitMarket(s){
    if(s.level!=='market'||s.alive.length>=config(s.level).size)return s;
    const alive=Array.from({length:config(s.level).size},(_,id)=>s.alive[id]??0);
    const undo=s.undo?fitMarket(s.undo):null;
    return refill({...s,alive,undo});
  }
  function pick(s,id,visible){
    if(s.status!=='playing'||!s.alive[id])return null;
    const dish=s.pieces.find(p=>p.id===id).dish;
    const alive=s.alive.slice();alive[id]=0;
    const next={...s,alive,pieces:Packing.settle(s.pieces,alive),
      tray:s.tray.slice(),plates:s.plates.slice(),reserve:s.reserve.slice(),active:s.active.slice(),
      deadline:s.deadline.slice(),tickets:s.tickets.slice(),served:s.served.slice(),started:true};
    const slot=s.active.indexOf(dish),ordered=slot>=0;
    const index=ordered?traySlot(next.tray,dish):next.plates.length;
    if(index<0)return null;
    if(ordered)next.tray.push(dish);
    else next.plates.push(dish);
    const completed=[];
    let pay=0;
    if(ordered&&held(next)[dish]>=3){
      next.tray=next.tray.filter(d=>d!==dish);
      next.reserve=next.reserve.filter(d=>d!==dish);
      next.served[dish]++;next.table++;next.score++;
      next.combo=s.elapsed-s.lastMatch<=6000?Math.min(5,s.combo+1):1;
      next.best=Math.max(s.best,next.combo);next.lastMatch=s.elapsed;
      pay=next.combo+6;next.earned+=pay;
      completed.push(slot);
      renew(next,slot,visible);
      collectPlates(next);
    }
    next.last={dish,id,ordered,index,matched:completed.length>0,pay,completed};
    if(next.score>=config(s.level).stars[2]){next.status='won';next.end='target';}
    else if(next.plates.length===3){next.status='lost';next.end='plates';}
    const requested=completed.map(slot=>next.active[slot]);
    return next.status==='playing'?guideStock(refill(next,visible,requested),requested):next;
  }
  function advance(s,delta,visible){
    const stage=config(s.level);
    if(s.score>=stage.stars[2])return {...s,status:'won',end:'target'};
    const limit=stage.duration*1000;
    s.elapsed=Math.min(s.elapsed+delta,limit);
    const expired=s.deadline.flatMap((deadline,i)=>deadline<limit&&deadline<=s.elapsed?[i]:[]);
    if(s.elapsed===limit){
      const final={...s,score:s.score-expired.length,missed:s.missed+expired.length,end:'time',undo:null};
      final.status=stars(final)?'won':'lost';
      return final;
    }
    if(!expired.length)return s;
    const next={...s,active:s.active.slice(),deadline:s.deadline.slice(),tickets:s.tickets.slice(),
      plates:s.plates.slice(),undo:null,score:s.score-expired.length,missed:s.missed+expired.length,combo:0,lastMatch:-10000};
    // Discard all expired orders' prep before rotating any of their tickets.
    const dishes=expired.map(i=>s.active[i]);
    next.tray=s.tray.filter(d=>!dishes.includes(d));
    next.reserve=s.reserve.filter(d=>!dishes.includes(d));
    for(const slot of expired)renew(next,slot,visible);
    collectPlates(next);
    const requested=expired.map(slot=>next.active[slot]);
    return guideStock(refill(next,visible,requested),requested);
  }
  function hint(s,visible){
    const stock=held(s);
    for(const d of s.active.filter(d=>traySlot(s.tray,d)>=0).sort((a,b)=>stock[b]-stock[a])){
      const ids=visible.filter(id=>s.alive[id]&&s.pieces.find(p=>p.id===id).dish===d);
      if(ids.length+stock[d]>=3)return ids.slice(0,3-stock[d]);
    }
    return [];
  }
  function move(s){
    const first=trays(s.tray)[0]||[];
    return {...s,plates:[],tray:s.plates.length?s.tray:s.tray.filter(d=>d!==first[0]),
      reserve:s.plates.length?s.reserve:[...s.reserve,...first],status:'playing',end:null};
  }
  function shake(s){
    const random=rng(s.seed^Math.imul(s.serial+s.cycle,0x85ebca6b));
    const stock=shuffle(s.pieces.map(({id,dish})=>({id,dish})),random);
    const arranged=Packing.arrange(stock,random,config(s.level).layout);
    return {...s,pieces:Packing.settle(arranged,s.alive)};
  }
  window.TeaKitchen={names,levels,config,stars,prices,counts,trays,traySlot,create,fitMarket,guideStock,initSurface:value=>{surface=value;},pick,advance,hint,move,shake,remaining,poseFor,rng};
})();
