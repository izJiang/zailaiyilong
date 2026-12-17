(() => {
  'use strict';
  const {t,tr,lang,apply}=TeaLanguage;
  const K=TeaKitchen,$=id=>document.getElementById(id),game=document.querySelector('.game');
  const compare=new URLSearchParams(location.search).has('compare');
  const basket=$('basket'),dialog=$('dialog'),store=compare?'tea-compare-v1':'tea-house-campaign-v1';
  const fresh=()=>crypto.getRandomValues(new Uint32Array(1))[0];
  function read(key){try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}}
  const old=compare?{}:read('tea-house-finite-v5');
  const previous=compare?{}:read('tea-house-orders-v6');
  const {games:previousGames,unlocked:previousUnlock,...profile}=previous;
  const data={wallet:0,stock:{undo:0,move:0,hint:0,shake:0},
    sound:old.sound??true,quiet:old.quiet??false,
    owned:[],sign:{title:'再来一笼',color:0,frame:0},...old,...profile,games:{},records:{},attemptFailures:{},...read(store)};
  for(const [level,round] of Object.entries(data.games)){
    if(round.rules!==2)delete data.games[level];
  }
  const dishName=id=>t(K.names[id]);
  const shopName=()=>data.sign.title==='再来一笼'?t(data.sign.title):data.sign.title;
  apply();
  for(const control of document.querySelectorAll('.language-toggle')){
    control.textContent=lang==='en'?'中文':'EN';
    control.setAttribute('aria-label',lang==='en'?'切换到中文':'Switch to English');
    control.onclick=()=>{
      tick();save();
      localStorage.setItem('tea-language',lang==='en'?'zh':'en');
      location.reload();
    };
  }
  const models=createTeaModels(THREE);
  Packing.init(models);
  K.initSurface(TeaSurface.makeSurface(models,140));
  let state=null,visible=[],gesture=null,focusId=null,busy=false,audio,lastTick=performance.now(),timer;
  const reduceMotion=()=>data.quiet||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view=mountSteamer(basket,models,ids=>{visible=ids;},reduceMotion);
  const portraits=new Map();
  const tools={undo:['↶',t('撤回')],move:['⇧',t('移出')],shake:['⟳',t('打乱')],hint:['✧',t('提示')]};
  const elapsed=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
  function save(){
    if(state&&busy!=='replay')data.games[state.level]=state;
    try{localStorage.setItem(store,JSON.stringify(data));}catch{}
  }
  function daily(){
    const date=new Date().toDateString();
    if(data.day===date)return false;
    data.day=date;data.wallet+=15;
    for(const key of ['undo','move','hint'])data.stock[key]++;
    save();return true;
  }
  let claimed=daily();
  function el(tag,text,cls){
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  }
  function button(text,fn){const b=el('button',text);b.onclick=fn;return b;}
  let noticeUntil=0;
  function notify(text,kind='normal'){
    $('hint').dataset.kind=kind;$('hint').textContent=text;
    noticeUntil=kind==='mistake'?performance.now()+1700:0;
  }
  function mispick(message,plate){
    notify(message,'mistake');sound('wrong');
    plate?.classList.add('wrong-pick');
    document.querySelector('.toast')?.remove();
    const tag=el('strong',plate?t('夹错了 · 放入容错碟'):t('备餐笼已占用'),'toast mistake-toast');
    document.body.append(tag);
    setTimeout(()=>{tag.remove();plate?.classList.remove('wrong-pick');},1350);
  }
  function modal(title,lines,actions,locked=false){
    $('dialog-kicker').textContent=shopName();
    $('dialog-title').textContent=title;
    $('dismiss').hidden=locked;
    $('dialog-body').replaceChildren(...lines.map(t=>typeof t==='string'?el('p',t):t));
    $('dialog-actions').replaceChildren(...actions.map(([label,action])=>button(label,action)));
    if(!dialog.open)dialog.showModal();
  }
  const close=()=>dialog.close();
  $('dismiss').onclick=close;
  dialog.oncancel=e=>{if($('dismiss').hidden)e.preventDefault();};
  dialog.onclose=()=>{lastTick=performance.now();};
  function sound(kind,level=1){
    if(!data.sound)return;
    try{
      audio??=new (window.AudioContext||window.webkitAudioContext)();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
      const beat=kind==='heart',win=kind==='win',wrong=kind==='wrong';
      const frequency=beat?83:wrong?220:win?1260:kind==='serve'?550+level*92:kind==='shake'?184:424;
      const duration=beat?.125:wrong?.19:win?.54:kind==='serve'?.21:.08;
      for(let i=0;i<(beat||wrong?2:win?6:1);i++){
        const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+i*(beat?.16:wrong?.085:.018);
        osc.type=beat?'sine':wrong?'square':'triangle';
        osc.frequency.setValueAtTime(frequency*(1+i*(wrong?-.28:.137)),t);
        osc.frequency.exponentialRampToValueAtTime(frequency*(beat?.48:win?.88:.63),t+duration);
        gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(win||wrong?.026:.084,t+.006);
        gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
        osc.connect(gain).connect(audio.destination);osc.start(t);osc.stop(t+duration);
      }
    }catch{}
  }
  function dishCanvas(d) {
    if(!portraits.has(d))portraits.set(d,view.dishView(d));
    const source=portraits.get(d),canvas=document.createElement('canvas');
    canvas.width=source.width; canvas.height=source.height;
    canvas.getContext('2d').drawImage(source,0,0);
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label',dishName(d));canvas.dataset.dish=d;
    return canvas;
  }
  function clearFocus() {focusId=null;view.focus(null);$('food-label').hidden=true;delete basket.dataset.hover;}
  function highlight(id,point,keyboard=false) {
    if(!state || id==null || !state.alive[id] || (keyboard && !visible.includes(id))){clearFocus();return;}
    focusId=id;view.focus(id,keyboard);
    const d=state.pieces.find(p=>p.id===id).dish,rect=basket.getBoundingClientRect(),label=$('food-label');
    label.textContent=dishName(d);label.style.left=Math.min(rect.width-25,Math.max(25,point.x-rect.left))+'px';
    label.style.top=Math.max(24,point.y-rect.top-8)+'px';label.hidden=false;basket.dataset.hover='food';
    if(keyboard) $('focus-note').textContent=tr(dishName(d)+'，按回车夹取',`${dishName(d)} — press Enter to pick`);
  }
  function flight(piece,from,index,model) {
    if(reduceMotion() || !from) return;
    const rect=slotAt(state.last.ordered,index)?.getBoundingClientRect();if(!rect)return;
    const size=Math.min(106,Math.max(48,basket.clientWidth*.115));
    const art=model||dishCanvas(piece.dish);
    art.className='flight';art.setAttribute('aria-hidden','true');
    Object.assign(art.style,{width:size+'px',height:size+'px',left:(from.x-size/2)+'px',top:(from.y-size/2)+'px'});
    document.body.append(art);
    const dx=rect.x+rect.width/2-from.x,dy=rect.y+rect.height*.36-from.y;
    const anim=art.animate([{transform:'translate(0,0) scale(1)'},{transform:'translate('+dx*.46+'px,'+(dy*.32-20)+'px) scale(1.06)',offset:.39},{transform:'translate('+dx+'px,'+dy+'px) scale(.72)',opacity:.76}],{duration:235,easing:'cubic-bezier(.24,.67,.38,1)'});
    view.turnToTray(piece,art,anim);
    anim.onfinish=()=>art.remove();
  }
  function reward(n) {
    if(!reduceMotion()) {
      const tray=$('tray').getBoundingClientRect(),bank=$('cash').getBoundingClientRect();
      for(let i=0;i<Math.min(n,5);i++) {
        const money=el('i',undefined,'coin flying');
        const x=tray.left+tray.width*(.4+i*.05),y=tray.top;
        Object.assign(money.style,{position:'fixed',left:x+'px',top:y+'px',pointerEvents:'none',zIndex:5});
        document.body.append(money);
        const dx=bank.x-x,dy=bank.y-y;
        money.animate([{transform:'scale(.15)',opacity:0},{transform:'translate('+((i-2)*25)+'px,-55px) scale(.9)',opacity:1,offset:.28},
          {transform:'translate('+dx+'px,'+dy+'px) scale(.42) rotateY(360deg)',opacity:.2}],
          {duration:510,delay:i*45,easing:'ease-in-out',fill:'both'}).onfinish=()=>money.remove();
      }
    }
    if(reduceMotion())return;
    const box=$('cash').getBoundingClientRect(),tag=el('span',tr('+'+n+' 枚',`+${n} coins`),'reward');
    tag.style.left=(box.left-34)+'px';tag.style.top=box.top+'px';tag.setAttribute('aria-hidden','true');
    document.body.append(tag);tag.animate([{opacity:1,transform:'translateY(8px)'},{opacity:0,transform:'translateY(-24px)'}],{duration:670}).onfinish=()=>tag.remove();
  }
  function focusNearest(origin,vector) {
    const options=visible.map(id=>({id,p:view.point(id)})).filter(o=>o.p);
    if(!options.length)return;
    const from=origin||{x:basket.getBoundingClientRect().left+basket.clientWidth/2,y:basket.getBoundingClientRect().top+basket.clientHeight/2};
    function score(o) {
      const dx=o.p.x-from.x,dy=o.p.y-from.y;
      if(!vector)return Math.hypot(dx,dy);
      const ahead=dx*vector[0]+dy*vector[1],side=Math.abs(dx*vector[1]-dy*vector[0]);
      return ahead>1 ? ahead+2.4*side : Infinity;
    }
    options.sort((a,b)=>score(a)-score(b));
    const next=Number.isFinite(score(options[0]))?options[0]:options.sort((a,b)=>(a.p.x-b.p.x)*vector[0]+(a.p.y-b.p.y)*vector[1])[0];
    highlight(next.id,next.p,true);
  }
  function burst(win=false){
    if(reduceMotion())return;
    for(let i=0;i<(win?85:24);i++){
      const bit=el('i',null,'petal'),angle=Math.random()*Math.PI*2;
      bit.style.background=['#ffc85c','#ef6c45','#fff1ba','#68cca3'][i%4];
      bit.style.left=win?Math.random()*100+'%':'50%';bit.style.top=win?'-3%':'72%';
      document.body.append(bit);
      const x=win?100*Math.cos(angle):155*Math.cos(angle),y=win?innerHeight*1.1:125*Math.sin(angle);
      bit.animate([{transform:'scale(.4)'},{transform:'translate('+x+'px,'+y+'px) rotate(560deg)',opacity:0}],
        {duration:win?1400:610,delay:Math.random()*(win?290:75)}).onfinish=()=>bit.remove();
    }
  }
  function held(){return K.counts([...state.tray,...state.reserve]);}
  function tick(){
    const now=performance.now(),delta=now-lastTick;lastTick=now;
    if(!state||dialog.open||document.hidden||state.status!=='playing'||busy==='replay')return;
    const previous=state;
    state=K.advance(state,delta,visible);
    if(state.status!=='playing'){finishRound();return;}
    if(state!==previous){
      const missed=state.missed-previous.missed;
      gesture=null;clearFocus();
      if(state.pieces!==previous.pieces)view.update(state);
      hud();save();
      notify(tr('客单超时 · −'+missed+' 分',`Order expired · −${missed} pts`),'warn');
      sound('heart');
    }
    renderClocks();
    if(state.elapsed-state.lastMatch>6000)$('combo').textContent='';
  }
  setInterval(tick,200);
  setInterval(()=>{if(state?.status==='playing'&&state.plates.length===2&&!dialog.open&&!document.hidden)sound('heart');},1050);
  setInterval(()=>{if(state?.started)save();},3000);
  document.onvisibilitychange=()=>{
    lastTick=performance.now();
    if(!document.hidden&&daily()){
      claimed=true;$('balance').textContent=$('cash').textContent=data.wallet;
      if(state)hud();
    }
    save();
  };
  window.addEventListener('pagehide',save);
  function slotAt(ordered,index){
    return ordered?$('tray').querySelectorAll('.cup')[Math.min(5,index)]:$('plates').children[index];
  }
  function renderClocks(){
    const stage=K.config(state.level);
    const seconds=Math.ceil(Math.max(0,stage.duration-state.elapsed/1000));
    $('clock').textContent=tr('剩 '+elapsed(seconds*1000),`${elapsed(seconds*1000)} left`);
    Array.from($('dishes').children).forEach((card,i)=>{
      const left=Math.max(0,state.deadline[i]-state.elapsed),secs=Math.ceil(left/1000);
      const timer=card.querySelector('.ticket-time');
      if(!timer)return;
      const label=elapsed(secs*1000);
      if(timer.textContent!==label)timer.textContent=label;
      card.classList.toggle('urgent',left<=3000);
      card.style.setProperty('--ticket-left',Math.min(1,left/(stage.ticket*1000)));
    });
  }
  function renderOrders(){
    const counts=held();
    $('table-num').textContent=tr('已出 '+state.table+' 单',`${state.table} served`);
    state.active.forEach((dish,i)=>{
      let card=$('dishes').children[i];
      if(!card){card=el('article',null,'slip');$('dishes').append(card);}
      if(card.dataset.ticket!==String(state.tickets[i])||card.dataset.dish!==String(dish)){
        const old=card.dataset.ticket;
        card.dataset.ticket=state.tickets[i];
        card.dataset.dish=String(dish);
        card.replaceChildren();
        card.hidden=dish===null;
        if(dish===null)return;
        card.append(el('span',null,'ticket-time'),dishCanvas(dish),el('b',dishName(dish)),el('small'));
        if(old!==undefined&&!reduceMotion())card.animate([{opacity:0,transform:'translateY(-50%) rotate(-5deg)'},{opacity:1,transform:'none'}],{duration:320});
      }
      if(dish!==null)card.querySelector('small').textContent=counts[dish]+' / 3';
    });
  }
  function fillSlot(dish,counts){
    const slot=el('li',null,'cup');
    if(dish==null){slot.classList.add('empty');slot.setAttribute('aria-label',t('空位'));}
    else{slot.append(dishCanvas(dish));if(counts&&counts[dish]===2)slot.classList.add('pair');}
    return slot;
  }
  function guide(){
    const first=!state.started&&state.level==='tutorial';
    const ids=first?K.hint(state,visible).slice(0,1):[];
    view.mark(ids);
    if(performance.now()<noticeUntil)return;
    if(K.trays(state.tray).length===2)notify(t('两笼各备一种，先凑齐其中一笼再换菜。'));
    else if(state.plates.length===2)notify(t('容错碟只剩一只，先夹客单上的点心。'),'warn');
    else if(first)notify(t('先夹金边点心，露出一角也能夹。'));
    else if(held().includes(2))notify(t('笼里有一对，再夹一只同款就能上桌。'));
    else if(state.level==='tutorial')notify(t('照着上方客单找，三只同款自动上桌。'));
    else notify(t('客单点心进蒸笼，其他点心放小碟。三碟全满即收档。'));
  }
  function renderScore(stage){
    const track=$('score-track'), goal=stage.stars[2];
    const value=Math.max(0,Math.min(goal,state.score));
    if(track.dataset.stage!==stage.id){
      track.querySelectorAll('.score-milestone').forEach(node=>node.remove());
      const milestones=stage.id==='tutorial'
        ?[[goal,tr('★★★ 通关','★★★ Clear')]]
        :stage.stars.map((target,i)=>[target,[tr('★ 通关','★ Clear'),'★★','★★★'][i]]);
      for(const [target,label] of milestones){
        const marker=el('span',null,'score-milestone');
        marker.dataset.target=target;
        marker.style.left=100*target/goal+'%';
        marker.append(el('b',label+' '+target));
        track.append(marker);
      }
      track.dataset.stage=stage.id;
      track.setAttribute('aria-label',tr('分数进度','Score progress'));
      track.setAttribute('aria-valuemax',String(goal));
    }
    const passed=state.score>=stage.stars[0];
    track.dataset.passed=String(passed);
    track.style.setProperty('--score',100*value/goal+'%');
    track.setAttribute('aria-valuenow',String(value));
    track.setAttribute('aria-valuetext',tr(
      `${state.score} 分，通关 ${stage.stars[0]} 分，两星 ${stage.stars[1]} 分，三星 ${goal} 分`,
      `${state.score} points. Clear at ${stage.stars[0]}, two stars at ${stage.stars[1]}, three at ${goal}.`
    ));
    for(const marker of track.querySelectorAll('.score-milestone')){
      marker.dataset.reached=String(state.score>=Number(marker.dataset.target));
    }
    $('score-total').textContent=state.score+' / '+goal;
  }
  function hud(){
    const stage=K.config(state.level),counts=held(),left=K.remaining(state);
    $('cash').textContent=data.wallet;$('stock').textContent=left;
    $('stage-name').textContent=t(stage.title);
    renderScore(stage);
    $('combo').textContent=state.combo>1 && state.elapsed-state.lastMatch<=6000?tr('连消 ×'+state.combo,`Combo ×${state.combo}`):'';
    $('tray-count').textContent=state.tray.length+' / 6';
    $('sound').setAttribute('aria-pressed',String(data.sound));
    document.documentElement.dataset.motion=reduceMotion()?'quiet':'full';
    document.querySelector('.safety').dataset.risk=state.plates.length===2?'high':'normal';
    $('plates').replaceChildren(...Array.from({length:3},(_,i)=>fillSlot(state.plates[i])));
    const groups=K.trays(state.tray);
    $('tray').replaceChildren(...[0,1].map(group=>{
      const basket=el('li',null,'prep');
      const slots=el('ol');
      slots.append(...Array.from({length:3},(_,i)=>fillSlot(groups[group]?.[i],counts)));
      basket.append(slots);return basket;
    }));
    $('reserve').hidden=!state.reserve.length;
    $('reserve').replaceChildren(el('small',t('暂存 · 点回托盘')),...state.reserve.map((d,i)=>{
      const b=button('',()=>{
        if(busy||state.status!=='playing')return;
        if(K.traySlot(state.tray,d)<0)return mispick(tr('先上桌一笼，再放回 '+dishName(d)+'。',`Serve a basket before returning ${dishName(d)}.`));
        state.tray.push(state.reserve.splice(i,1)[0]);state.undo=null;hud();save();
      });
      b.append(dishCanvas(d));return b;
    }));
    $('powers').replaceChildren(...Object.entries(tools).map(([key,[icon,label]])=>{
      const b=button('',()=>use(key));b.id=key==='hint'?'suggest':key;
      b.append(el('i',icon),el('b',label),el('small',state.used[key]?t('已用'):data.stock[key]?t('免费'):tr(K.prices[key]+' 金币',`${K.prices[key]} coins`)));
      b.disabled=!!state.used[key]||state.status!=='playing';
      return b;
    }));
    renderOrders();renderClocks();guide();
  }
  function select(id,point,keyboard=false){
    if(!state||busy||dialog.open||state.status!=='playing'||!state.alive[id])return;
    tick();
    if(state.status!=='playing'||!state.alive[id])return;
    const before={...state,undo:null},piece=state.pieces.find(p=>p.id===id);
    if(state.active.includes(piece.dish)&&K.traySlot(state.tray,piece.dish)<0){
      mispick(tr(K.names[piece.dish]+' 有客单，先上桌一笼再夹它。',`Serve a basket before picking ${dishName(piece.dish)}.`));
      return;
    }
    noticeUntil=0;
    const art=reduceMotion()?null:view.portrait(piece);
    const next=K.pick(state,id,visible),last=next.last;
    if(last.matched&&!reduceMotion()){
      for(const i of last.completed){
        const card=$('dishes').children[i],box=card.getBoundingClientRect();
        const paper=el('div',t('已上桌'),'served-slip');
        Object.assign(paper.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'});
        document.body.append(paper);
        paper.animate([{transform:'rotate(-3deg)'},{transform:'translateY(-75%) rotate(7deg)',opacity:0}],{duration:350,easing:'ease-in'}).onfinish=()=>paper.remove();
      }
    }
    const previousSlots=last.matched?Array.from($('tray').querySelectorAll('.cup')).filter(slot=>
      slot.querySelector('canvas')?.dataset.dish===String(piece.dish)):[];
    if(!reduceMotion())for(const slot of previousSlots){
      const rect=slot.getBoundingClientRect(),img=dishCanvas(piece.dish);
      img.className='flight';
      Object.assign(img.style,{left:rect.x+'px',top:rect.y+'px',width:rect.width+'px',height:rect.height+'px'});
      document.body.append(img);
      img.animate([{transform:'scale(1)'},{transform:'translateY(-28px) scale(.28)',opacity:0}],{duration:315}).onfinish=()=>img.remove();
    }
    next.undo=before;data.wallet+=last.pay;
    clearFocus();state=next;
    view.update(state,'pick');hud();save();
    flight(piece,point,last.index,art);
    if(!last.matched)slotAt(last.ordered,last.index).classList.add('new');
    if(last.ordered)sound(last.matched?'serve':'pick',state.combo);
    else mispick(tr(K.names[piece.dish]+' 不在当前客单，已放入容错碟。',`${dishName(piece.dish)} is not on an order. Moved to a spare plate.`),slotAt(false,last.index));
    if(last.matched){
      reward(last.pay);
      const first=state.served.reduce((a,b)=>a+b,0)===1;
      if(first)burst();
      document.querySelector('.toast')?.remove();
      const message=el('strong',(state.combo>1?tr('连消 ×'+state.combo,`Combo ×${state.combo}`):first?t('新鲜出笼！'):t('上桌！'))+'  +'+last.pay,'toast');
      document.body.append(message);setTimeout(()=>message.remove(),850);
    }
    if(keyboard&&state.status==='playing')focusNearest(point);
    if(state.status!=='playing')finishRound();
  }
  function use(key){
    if(busy||!state||state.used[key]||state.status!=='playing'||dialog.open)return;
    const ids=K.hint(state,visible);
    if(key==='undo'&&!state.undo)return notify(t('还没有可撤回的夹取。'));
    if(key==='move'&&!state.plates.length&&!state.tray.length)return notify(t('备餐区还是空的。'));
    if(key==='hint'&&!ids.length)return notify(t('目前没有能直接凑齐的一组，提示次数已保留。'));
    if(key==='shake'&&K.remaining(state)<2)return notify(t('可以直接夹走最后一只。'));
    const fee=data.stock[key]?0:K.prices[key],refund=key==='undo'?state.last.pay:0;
    if(data.wallet<fee+refund)return notify(refund?t('撤回会退还本夹收入，余额不足。'):tr('还差 '+(fee-data.wallet)+' 枚金币。',`You need ${fee-data.wallet} more coins.`),'warn');
    const apply=()=>{
      close();clearFocus();
      if(fee)data.wallet-=fee;else data.stock[key]--;
      const used={...state.used,[key]:true};
      if(key==='undo'){
        data.wallet-=refund;
        state={...state.undo,elapsed:state.elapsed,started:true};
      }
      if(key==='move')state=K.move(state);
      if(key==='shake'){
        state=K.shake(state);sound('shake');busy=true;
        clearTimeout(timer);timer=setTimeout(()=>busy=false,reduceMotion()?0:490);
      }
      if(key==='move'||key==='shake')state.undo=null;
      state.used=used;
      view.update(state,key==='shake'?'shake':'');hud();save();
      if(key==='hint'){view.mark(ids);notify(t('夹取金边点心即可凑成一笼。'));}
    };
    if(fee)modal(tr('使用'+tools[key][1]+'？',`Use ${tools[key][1]}?`),[tr('花费 '+fee+' 枚金币，本盘限用一次。',`Costs ${fee} coins. Once per round.`)],[[t('确认使用'),apply],[t('取消'),close]]);
    else apply();
  }
  basket.onpointerdown=e=>{
    if(!state||!e.isPrimary||e.button!==0||busy||state.status!=='playing')return;
    const hit=view.hit(e.clientX,e.clientY);
    gesture={hit,id:e.pointerId,x:e.clientX,y:e.clientY};
    basket.setPointerCapture(e.pointerId);
    if(state.alive[hit]){
      highlight(hit,{x:e.clientX,y:e.clientY});
      if(!reduceMotion())$('food-label').animate([{transform:'translate(-50%,-90%)'},{transform:'translate(-50%,-110%)'}],{duration:80});
    }
  };
  basket.onpointermove=e=>{
    if(!state||busy||state.status!=='playing')return;
    const id=view.hit(e.clientX,e.clientY);
    if(gesture){
      if(id!==gesture.hit&&gesture.hit!==253){clearFocus();notify(t('松开取消，不消耗道具。'));}
      else if(state.alive[id] && focusId!==id){highlight(id,{x:e.clientX,y:e.clientY});guide();}
      return;
    }
    if(state.alive[id])highlight(id,{x:e.clientX,y:e.clientY});
    else{clearFocus();if(id===253)basket.dataset.hover='rim';}
  };
  basket.onpointerup=e=>{
    if(!state||gesture?.id!==e.pointerId)return;
    const g=gesture;gesture=null;
    if(g.hit===253&&Math.hypot(e.clientX-g.x,e.clientY-g.y)>=18)return use('shake');
    if(state.alive[g.hit]&&view.hit(e.clientX,e.clientY)===g.hit)select(g.hit,{x:e.clientX,y:e.clientY});
    else{clearFocus();guide();}
  };
  basket.onpointercancel=()=>{gesture=null;clearFocus();if(state)guide();};
  basket.onpointerleave=clearFocus;basket.onblur=clearFocus;
  basket.onfocus=()=>{if(state&&basket.matches(':focus-visible')&&!gesture)focusNearest();};
  basket.onkeydown=e=>{
    if(!state||busy||state.status!=='playing')return;
    const vectors={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(vectors[e.key]){e.preventDefault();focusNearest(view.point(focusId),vectors[e.key]);}
    if(['Enter',' '].includes(e.key)){e.preventDefault();if(!e.repeat&&focusId!=null)select(focusId,view.point(focusId),true);}
    if(['[',']'].includes(e.key)&&visible.length){
      e.preventDefault();const i=visible.indexOf(focusId),id=visible[(i+(e.key===']'?1:-1)+visible.length)%visible.length];
      highlight(id,view.point(id),true);
    }
  };
  function finishRound(){
    if(state.status==='lost'&&!state.failureCounted){
      data.attemptFailures[state.level]=(data.attemptFailures[state.level]??0)+1;
      state.failureCounted=true;
    }
    if(state.status==='won'&&!state.recorded){
      delete data.attemptFailures[state.level];
      const old=data.records[state.level];
      const stars=K.stars(state);
      if(!old||stars>old.stars||state.score>old.score)data.records[state.level]={stars,score:state.score};
      state.firstClear=!old;
      state.prize=old?0:state.level==='tutorial'?20:30;
      data.wallet+=state.prize;
      state.recorded=true;
      burst(true);sound('win');
    }
    gesture=null;clearFocus();hud();save();result();
  }
  function start(s,newAttempt=false){
    close();clearTimeout(timer);busy=false;gesture=null;
    document.querySelector('.toast')?.remove();
    game.hidden=false;$('home').hidden=true;$('journey').hidden=true;state=K.guideStock(K.fitMarket(s));
    history.replaceState(null,'','#'+s.level);
    noticeUntil=0;$('dishes').replaceChildren();
    lastTick=performance.now();view.resize();view.update(state);hud();save();
    if(state.status!=='playing')result();
    else if(newAttempt&&(data.attemptFailures[state.level]??0)>=3){
      modal(t('开局提醒'),[
        t('这个关卡已连续至少三次未通关。每张超时的客单都会扣 1 分，优先处理快到期的订单。')
      ],[[t('继续营业'),close]]);
    }
  }
  function restart(same){
    start(K.create(state.level,same?state.seed:fresh()),true);
  }
  function replay(){
    const end=state;
    close();busy='replay';state=end.undo;view.update(state);hud();
    const point=view.point(end.last.id);
    view.mark([end.last.id]);notify(tr('最后一夹 · '+K.names[end.last.dish],`Last pick · ${dishName(end.last.dish)}`));
    timer=setTimeout(()=>{
      state=end;view.update(end,'pick');hud();flight(end.pieces.find(p=>p.id===end.last.id),point,end.last.index);
      timer=setTimeout(()=>{busy=false;result();},650);
    },950);
  }
  function result(){
    const win=state.status==='won',stage=K.config(state.level),stars=win?K.stars(state):0;
    const next=K.levels[K.levels.indexOf(stage)+1];
    const actions=[];
    if(win&&next)actions.push([t('下一关'),()=>openTable(next.id)]);
    if(!win&&state.end==='plates'&&!state.revived&&data.wallet>=25)actions.push([t('复活 · 25 金币'),()=>{
      data.wallet-=25;start({...K.move(state),revived:true,undo:null});
    }]);
    if(!win&&state.end==='plates'&&state.undo)actions.push([t('回放最后一步'),replay]);
    if(win)actions.push([t('查看图鉴'),()=>showMap('collection')]);
    actions.push([t('关卡地图'),()=>showMap()],[t('再玩一局'),()=>restart(false)]);
    const rating=el('div','★'.repeat(stars)+'☆'.repeat(3-stars),'result-stars');
    rating.setAttribute('aria-label',tr(stars+' 星',`${stars} stars`));
    const lines=[rating,tr('得分 '+state.score+' · 完成 '+state.table+' 单 · 超时 '+state.missed+' 单',`Score ${state.score} · Served ${state.table} · Expired ${state.missed}`),
      tr('用时 '+elapsed(state.elapsed)+' · 最高连消 ×'+state.best,`Time ${elapsed(state.elapsed)} · Best combo ×${state.best}`)];
    if(!win&&state.end==='time')lines.push(tr('离通关还差 '+Math.max(0,stage.stars[0]-state.score)+' 分。',`${Math.max(0,stage.stars[0]-state.score)} more points to clear this level.`));
    let rewardCard, rewardArt;
    const dish=K.names.indexOf(stage.reward);
    if(win){
      const label=t(state.firstClear?'新图鉴解锁':'图鉴已收录');
      rewardCard=el('section',null,'unlock-reward');
      rewardCard.classList.toggle('unlock-repeat',!state.firstClear);
      rewardCard.setAttribute('aria-label',label);
      rewardArt=dishCanvas(dish);
      const stand=el('div',null,'unlock-portrait');
      stand.append(rewardArt);
      rewardCard.append(el('span',label,'unlock-label'),stand,el('strong',t(stage.reward)),
        el('small',state.firstClear&&next?t('下一关起加入蒸笼'):t('已收录进点心图鉴')));
      lines.push(rewardCard);
      if(state.firstClear)lines.push(tr('通关奖励 +'+state.prize+' 金币。',`Clear reward: +${state.prize} coins`));
    }
    modal(win?tr('通关 · '+stage.title,`Cleared · ${t(stage.title)}`):state.end==='time'?t('今日收档'):t('三只容错碟都满了'),lines,actions,true);
    if(rewardCard&&state.firstClear)rotatePortrait(rewardCard,rewardArt,dish,true);
  }
  function help(){
    modal(t('早茶怎么做'),[
      t('点心露出一角就能夹。按住拖出再松开可取消。键盘用方向键选择，回车夹取。'),
      t('三张客单各要三只同款。下方两只备餐笼每笼只备一种菜。凑齐自动上桌，再换上一张客单。'),
      t('客单挂出即开始倒计时，最后 3 秒会亮红提醒。按时出餐 +1 分，超时 −1 分，已备好的同款会撤掉。'),
      t('蒸笼会补货。收档按净得分评星，达到三星立即结算，一星起即可解锁下一关和点心图鉴。'),
      t('每种道具每盘一次。拖动笼沿也能打乱。暂存栏参与三消。移出、打乱或放回会结束上一步撤回机会。')
    ],[[t('知道了'),close],[data.quiet?t('开启动效'):t('减少动效'),()=>{data.quiet=!data.quiet;document.documentElement.dataset.motion=reduceMotion()?'quiet':'full';save();if(state)hud();help();}]]);
  }
  function pause(){
    if(busy||!state||state.status!=='playing')return;
    modal(t('歇一歇'),[tr('用时 '+elapsed(state.elapsed)+' · 当前 '+state.score+' 分',`Time ${elapsed(state.elapsed)} · Score ${state.score}`)],
      [[t('继续营业'),close],[t('同盘重试'),()=>restart(true)],[t('换一盘'),()=>restart(false)],[t('回茶楼'),home]]);
  }
  function signStyle(sign,node){
    node.textContent=sign.title;node.dataset.color=sign.color;node.dataset.frame=sign.frame;
    node.dataset.long=lang!=='en'&&Array.from(sign.title).length>4;
  }
  function home(){
    if(busy==='replay')return;
    document.querySelector('.toast')?.remove();
    leaveRound();$('journey').hidden=true;$('home').hidden=false;
    history.replaceState(null,'','#home');signStyle({...data.sign,title:shopName()},$('sign'));
    $('balance').textContent=data.wallet;
    $('gift').textContent=claimed?t('今日补给已领取 · 金币 +15'):t('点心已上笼，等你开档');
  }
  function leaveRound(){
    if(state&&state.status==='playing')tick();
    save();state=null;gesture=null;close();game.hidden=true;
  }
  function unlocked(index){
    return index===0||!!data.records[K.levels[index-1].id];
  }
  function showMap(tab='map'){
    leaveRound();$('home').hidden=true;$('journey').hidden=false;
    history.replaceState(null,'',tab==='map'?'#map':'#collection');
    $('map-tab').setAttribute('aria-pressed',String(tab==='map'));
    $('collection-tab').setAttribute('aria-pressed',String(tab==='collection'));
    $('map-panel').hidden=tab!=='map';$('collection-panel').hidden=tab!=='collection';
    document.documentElement.dataset.motion=reduceMotion()?'quiet':'full';
    const count=K.levels.filter(stage=>data.records[stage.id]).length;
    $('collection-count').textContent=count+' / '+K.levels.length;
    const nodes=[],cards=[];
    K.levels.forEach((stage,i)=>{
      const record=data.records[stage.id],dish=K.names.indexOf(stage.reward);
      const playing=data.games[stage.id]?.status==='playing',available=unlocked(i);
      const node=button('',()=>{if(available)openTable(stage.id);});
      node.className='map-node';node.setAttribute('aria-disabled',String(!available));
      node.style.setProperty('--node-x',[12,34,57,80][i]+'%');
      node.style.setProperty('--node-y',[68,32,72,35][i]+'%');
      const art=dishCanvas(dish);
      art.className='map-dish';
      node.append(art,el('strong',t(stage.title)),el('small',i===0?t('第 1 关 · 教学'):tr('第 '+(i+1)+' 关',`Level ${i+1}`)),
        el('b',record?'★'.repeat(record.stars)+'☆'.repeat(3-record.stars):playing?t('继续营业'):available?t('可挑战'):t('未解锁')));
      rotatePortrait(node,art,dish);
      nodes.push(node);
      cards.push(collectionCard(t(stage.reward),dish,!!record,i));
    });
    $('map-nodes').replaceChildren(...nodes);
    $('collection-cards').replaceChildren(...cards);
    (tab==='map'?nodes.find(n=>n.getAttribute('aria-disabled')==='false'):$('collection-tab'))?.focus({preventScroll:true});
  }
  const dishGreetings=[t('噗，热乎着呢！'),t('酥皮跳一下！'),t('嘿，再跳一次！'),t('弹起来啦！')];
  function collectionCard(name,dish,unlocked,index){
    const card=el(unlocked?'button':'article',null,'collection-card');
    card.dataset.locked=String(!unlocked);
    const art=dishCanvas(dish);
    art.removeAttribute('role');
    art.removeAttribute('aria-label');
    art.setAttribute('aria-hidden','true');
    if(!unlocked){
      card.append(art,el('strong',name),el('small',tr('通关第 '+(index+1)+' 关解锁',`Clear level ${index+1} to unlock`)));
      return card;
    }

    card.type='button';
    card.setAttribute('aria-label',tr(name+'，摸摸它',`${name} — tap to make it hop`));
    card.style.setProperty('--idle-delay',-index*.88+'s');
    const portrait=el('span',null,'collection-portrait');
    const shadow=el('span',null,'collection-shadow');
    const idle=el('span',null,'collection-idle');
    idle.append(art);
    portrait.append(shadow,idle);
    const reply=el('small',t('摸摸它'),'collection-reply');
    reply.setAttribute('aria-live','polite');
    card.append(portrait,el('strong',name),reply);
    let jump,ground,reaction;
    card.onclick=()=>{
      clearTimeout(reaction);
      jump?.cancel();
      ground?.cancel();
      card.dataset.reacting='true';
      reply.textContent=dishGreetings[index];
      sound('pick',1);
      if(!reduceMotion()){
        jump=art.animate([
          {transform:'scale(1)'},
          {transform:'scale(1.12,.82)',offset:.12},
          {transform:'translateY(-29%) rotate(-13deg) scale(.93,1.12)',offset:.36},
          {transform:'scale(1.16,.83)',offset:.61},
          {transform:'translateY(-12%) rotate(8deg)',offset:.78},
          {transform:'scale(1)'}
        ],{duration:690,easing:'ease-in-out'});
        ground=shadow.animate([
          {transform:'scale(1)',opacity:.6},
          {transform:'scale(.64)',opacity:.21,offset:.36},
          {transform:'scale(1.06)',opacity:.7,offset:.61},
          {transform:'scale(1)',opacity:.6}
        ],{duration:690,easing:'ease-in-out'});
      }
      reaction=setTimeout(()=>{
        delete card.dataset.reacting;
        reply.textContent=t('摸摸它');
      },1300);
    };
    return card;
  }
  function rotatePortrait(node,art,dish,autoplay=false){
    const ctx=art.getContext('2d'),original=dishCanvas(dish),frames=[];
    let frame=0,timer=null;
    function stop(){
      clearInterval(timer);timer=null;
      ctx.clearRect(0,0,art.width,art.height);ctx.drawImage(original,0,0);
    }
    function spin(){
      if(timer||reduceMotion()||!node.isConnected)return;
      timer=setInterval(()=>{
        if(!node.isConnected||reduceMotion()||(autoplay&&!dialog.open)){stop();return;}
        frame=(frame+1)%16;
        frames[frame]??=TeaSurface.renderPortrait(models,dish,{rx:.15,ry:-.54+frame*Math.PI/8,rz:0},96,models.foods[dish].boundingSphere.radius*2.35);
        ctx.clearRect(0,0,art.width,art.height);
        ctx.drawImage(frames[frame],0,0,art.width,art.height);
      },72);
    }
    if(autoplay){spin();return;}
    node.onpointerenter=spin;node.onpointerleave=stop;
    node.onfocus=()=>{if(node.matches(':focus-visible'))spin();};node.onblur=stop;
  }
  function openTable(level){
    const index=K.levels.findIndex(s=>s.id===level);
    if(index<0||!unlocked(index)){showMap();return;}
    const current=data.games[level];
    if(!reduceMotion())game.animate([{opacity:.2,transform:'scale(.92)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'});
    const resuming=current?.status==='playing';
    start(resuming?current:K.create(level,fresh()),!resuming);
    if(!dialog.open)basket.focus({preventScroll:true});
  }
  window.addEventListener('blur',()=>{gesture=null;if(state)clearFocus();});
  $('back').onclick=()=>showMap();$('pause').onclick=pause;$('help').onclick=$('rules').onclick=help;
  $('sound').onclick=()=>{data.sound=!data.sound;hud();save();sound('pick');};
  $('daily').onclick=()=>{
    daily();$('balance').textContent=data.wallet;
    modal(t('每日补给'),[t('今天已领取 15 金币，撤回、移出、提示各一次。'),t('库存 · ')+Object.keys(tools).map(k=>tools[k][1]+' '+data.stock[k]).join('  ')],[[t('收好'),close]]);
  };
  $('play').onclick=()=>showMap();
  $('map-home').onclick=home;
  $('map-tab').onclick=()=>showMap();
  $('collection-tab').onclick=$('home-collection').onclick=()=>showMap('collection');
  document.onkeydown=e=>{if(e.key==='Escape'&&!dialog.open)pause();};
  function switchMesh(enabled){
    if(busy||gesture||!state)return;
    clearFocus();
    models.useBlender(enabled);
    portraits.delete(K.names.indexOf('水晶虾饺'));
    $('dishes').replaceChildren();
    $('new-dumpling').setAttribute('aria-pressed',String(enabled));
    $('old-dumpling').setAttribute('aria-pressed',String(!enabled));
    view.update(state);hud();
  }
  if(compare){
    $('comparison').hidden=false;
    $('new-dumpling').onclick=()=>switchMesh(true);
    $('old-dumpling').onclick=()=>switchMesh(false);
    const reset=()=>{
      models.useBlender(true);
      start(K.create('tutorial',37));
      switchMesh(true);
    };
    $('reset-sample').onclick=reset;
    reset();
    return;
  }
  const link=location.hash.slice(1);
  if(link==='collection')showMap('collection');
  else if(link==='map')showMap();
  else if(K.config(link))openTable(link);
  else home();
})();
