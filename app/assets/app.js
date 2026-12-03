/* HRITEY app. Vanilla JS. Daily content is reused from ../data/days.json
   (verses, saint saying in `commentary`, quiz, weekly themes) and
   ../audio/<date>.mp3 where present. App-only settings: ./data/app.json.
   Push notifications are intentionally NOT wired up yet: registerServiceWorker()
   keeps the registration on window.HRITEY_APP.registration so a daily push
   subscription (iOS 16.4+ home-screen PWAs) can be added later without
   reshaping the app. No tracking, no cookies; streak uses localStorage only. */
(function () {
  'use strict';
  var SITE = 'https://hritey.com/app/';
  var ETH_MONTHS_T = ['Meskerem','Tikimt','Hidar','Tahsas','Tir','Yekatit','Megabit','Miyazya','Ginbot','Sene','Hamle','Nehase','Pagume'];
  var ETH_MONTHS = ['መስከረም','ጥቅምት','ኅዳር','ታኅሣሥ','ጥር','የካቲት','መጋቢት','ሚያዝያ','ግንቦት','ሰኔ','ሐምሌ','ነሐሴ','ጳጉሜን'];
  var GREG_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var WEEKDAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  var CHURCHES = [
    { key:'eritrean', name:'Eritrean' }, { key:'ethiopian', name:'Ethiopian' },
    { key:'coptic', name:'Coptic' }, { key:'syriac', name:'Syriac' },
    { key:'armenian', name:'Armenian' }, { key:'malankara', name:'Indian (Malankara)' }
  ];
  function $(id){return document.getElementById(id);}
  function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
  function pad(n){return (n<10?'0':'')+n;}
  function isoDate(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  function parseKey(k){var p=k.split('-').map(Number);return new Date(p[0],p[1]-1,p[2]);}
  function addDays(k,n){var d=parseKey(k);d.setDate(d.getDate()+n);return isoDate(d);}

  /* Ethiopian calendar — logic reused from the main site (assets/js/app.js). */
  function gregToJdn(y,m,d){var a=Math.floor((14-m)/12),yy=y+4800-a,mm=m+12*a-3;
    return d+Math.floor((153*mm+2)/5)+365*yy+Math.floor(yy/4)-Math.floor(yy/100)+Math.floor(yy/400)-32045;}
  function jdnToEthiopian(jdn){var EPOCH=1723856;var r=((jdn-EPOCH)%1461+1461)%1461;
    var n=(r%365)+365*Math.floor(r/1460);
    var year=4*Math.floor((jdn-EPOCH)/1461)+Math.floor(r/365)-Math.floor(r/1460);
    return {year:year,month:Math.floor(n/30)+1,day:(n%30)+1};}
  function ethiopianFor(d){return jdnToEthiopian(gregToJdn(d.getFullYear(),d.getMonth()+1,d.getDate()));}

  function pickDay(days,key){if(days[key])return key;var keys=Object.keys(days).sort();
    var past=keys.filter(function(k){return k<=key;});return past.length?past[past.length-1]:(keys[keys.length-1]||null);}
  function weekHasDays(days,sunday){var end=addDays(sunday,6);
    return Object.keys(days||{}).some(function(k){return k>=sunday&&k<=end;});}
  function themeFor(weeks,dayKey,schedule,days){var map={};
    Object.keys(weeks||{}).forEach(function(k){if(weeks[k]&&weeks[k].theme)map[k]=weeks[k].theme;});
    if(schedule&&schedule.themes)schedule.themes.forEach(function(t){
      if(!t||!t.sunday||!t.theme||map[t.sunday])return;
      if(weekHasDays(days,t.sunday))map[t.sunday]=t.theme;});
    var starts=Object.keys(map).sort().filter(function(k){return k<=dayKey;});
    return starts.length?map[starts[starts.length-1]]:'';}
  function sundayOf(key){var d=parseKey(key);d.setDate(d.getDate()-d.getDay());return isoDate(d);}
  function youtubeId(url){if(!url)return '';
    var m=String(url).match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);return m?m[1]:'';}

  /* ---- views / tabs ---- */
  var views=['home','bread','family'];
  function showView(name){
    views.forEach(function(v){ $('view-'+v).hidden = v!==name; });
    document.querySelectorAll('.tabbar button').forEach(function(b){
      if(b.dataset.view===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    if(location.hash!=='#/'+name){try{history.replaceState(null,'','#/'+name);}catch(e){}}
    window.scrollTo(0,0);
  }
  document.querySelectorAll('.tabbar button').forEach(function(b){
    b.addEventListener('click',function(){showView(b.dataset.view);});});
  $('goto-bread').addEventListener('click',function(){showView('bread');});

  /* ---- daily page style rotation: one of the six churches per day ---- */
  function applyChurchRotation(date){
    var jdn=gregToJdn(date.getFullYear(),date.getMonth()+1,date.getDate());
    var c=CHURCHES[((jdn%6)+6)%6];
    document.documentElement.dataset.church=c.key;
    $('accent-line').textContent='Today in the '+c.name+' accent · one Church, six traditions';
    return c;
  }

  /* ---- streak: pomegranate seeds in localStorage ---- */
  var STREAK_KEY='hritey.streak.v1';
  function loadStreak(){try{return JSON.parse(localStorage.getItem(STREAK_KEY))||{count:0,last:'',dates:[]};}catch(e){return{count:0,last:'',dates:[]};}}
  function recordReading(key){
    var s=loadStreak(); if(s.dates.indexOf(key)>=0)return s;
    s.dates.push(key); s.dates.sort();
    if(s.last===addDays(key,-1))s.count+=1; else if(s.last!==key)s.count=1;
    s.last=key; try{localStorage.setItem(STREAK_KEY,JSON.stringify(s));}catch(e){}
    return s;
  }
  function renderPom(count){
    var filled=Math.min(count,30), circles='', i, x, y;
    for(i=0;i<30;i++){ x=16+(i%5)*11; y=22+Math.floor(i/5)*10;
      circles+='<circle cx="'+x+'" cy="'+y+'" r="4.6" fill="'+(i<filled?'#a31628':'none')+'" stroke="#a31628" stroke-width="1.2"/>';
    }
    $('pom-wrap').innerHTML='<svg viewBox="0 0 74 84" width="74" height="84" aria-hidden="true">'+
      '<path d="M37 80 C16 68 7 54 7 38 C7 22 20 12 31 11 L37 19 L43 11 C54 12 67 22 67 38 C67 54 58 68 37 80Z" fill="#f7dfae" stroke="#c99e46" stroke-width="2.5"/>'+
      '<path d="M28 11 C31 5 34 3 37 1 C40 3 43 5 46 11 C42 9 40 9 37 12 C34 9 32 9 28 11Z" fill="#c99e46"/>'+circles+'</svg>';
    $('streak-text').textContent = count>0
      ? count+(count===1?' seed':' seeds')+' · '+count+'-day streak. Keep returning tomorrow.'
      : 'A seed fills for each day you read, day after day.';
  }

  /* ---- listen: audio URL, then recorded file, then device voice ---- */
  var listen=(function(){
    var btn=$('listen-btn'), audio=null, src='', parts=[], speaking=false;
    function label(on){speaking=on;btn.setAttribute('aria-pressed',on?'true':'false');
      btn.querySelector('span').textContent=on?'Stop':'Listen';}
    function stop(){if(audio){audio.pause();try{audio.currentTime=0;}catch(e){}}
      if(window.speechSynthesis)window.speechSynthesis.cancel();label(false);}
    function speak(){var synth=window.speechSynthesis;
      if(!synth||!window.SpeechSynthesisUtterance){label(false);return;}
      synth.cancel();var u=new SpeechSynthesisUtterance(parts.join('. '));
      u.lang='en-US';u.rate=0.92;u.onend=u.onerror=function(){label(false);};label(true);synth.speak(u);}
    function play(){ if(src){ if(!audio){audio=new Audio();audio.preload='auto';
        audio.addEventListener('ended',function(){label(false);});}
        if(audio.getAttribute('data-src')!==src){audio.src=src;audio.setAttribute('data-src',src);}
        label(true);var p=audio.play(); if(p&&p.catch)p.catch(function(){src='';speak();});
      } else speak(); }
    btn.addEventListener('click',function(){speaking?stop():play();});
    window.addEventListener('pagehide',stop);
    return { set:function(newParts,audioUrl){ stop(); parts=newParts; src=audioUrl||''; },
             stop:stop };
  })();

  /* ---- share card (canvas, manuscript style) ---- */
  function wrap(ctx,text,maxW){var words=text.split(' '),lines=[],line='';
    words.forEach(function(w){var t=line?line+' '+w:w;
      if(ctx.measureText(t).width>maxW&&line){lines.push(line);line=w;}else line=t;});
    if(line)lines.push(line);return lines;}
  function drawShareCard(state){
    var W=1080,H=1350,P=96,c=document.createElement('canvas');c.width=W;c.height=H;
    var x=c.getContext('2d');var INK='rgb(56,30,20)',POM='rgb(136,20,34)',GOLD='rgb(201,158,70)';
    var SERIF='"Cormorant Garamond",Georgia,serif';
    x.fillStyle='rgb(245,228,196)';x.fillRect(0,0,W,H);
    x.strokeStyle=GOLD;x.lineWidth=5;x.strokeRect(36,36,W-72,H-72);
    x.strokeStyle=POM;x.lineWidth=2;x.strokeRect(54,54,W-108,H-108);
    x.textAlign='center';x.fillStyle=POM;
    x.font='700 74px '+SERIF;x.fillText('HRITEY',W/2,170);
    x.fillStyle=INK;x.font='italic 600 44px '+SERIF;
    x.fillText("Today's Bread",W/2,232);
    if(state.theme){x.font='italic 400 36px '+SERIF;x.fillStyle='#7a5f49';
      x.fillText('This week: '+state.theme,W/2,292);}
    x.fillStyle=POM;x.font='700 58px '+SERIF;
    x.fillText('You got '+state.score+' of '+state.total,W/2,420);
    var v=state.day.verses[0];
    x.fillStyle=INK;x.font='italic 500 46px '+SERIF;
    var lines=wrap(x,'“'+v.text+'”',W-2*P), y=540;
    lines.forEach(function(ln){x.fillText(ln,W/2,y);y+=62;});
    x.fillStyle=POM;x.font='600 38px '+SERIF;x.fillText(v.ref,W/2,y+28);
    x.fillStyle=INK;x.font='600 40px '+SERIF;x.fillText('hritey.com/app/',W/2,H-130);
    x.fillStyle='#7a5f49';x.font='italic 400 32px '+SERIF;
    x.fillText('Read. Reflect. Return tomorrow.',W/2,H-84);
    return c;
  }

  /* ---- app state / rendering ---- */
  var state={data:null,appData:{},key:null,todayKey:null,day:null,theme:'',quizDone:null,shareUrl:null};
  function renderDates(date){
    var e=ethiopianFor(date);
    $('date-greg').textContent=WEEKDAYS[date.getDay()]+', '+GREG_LONG[date.getMonth()]+' '+date.getDate()+', '+date.getFullYear();
    var eth=$('date-eth'); eth.textContent=ETH_MONTHS[e.month-1]+' '+e.day+' '+e.year+' ዓ.ም';
    eth.setAttribute('aria-label',ETH_MONTHS_T[e.month-1]+' '+e.day+', '+e.year+' E.C.');
  }
  function renderDay(key){
    var day=state.data.days[key]; if(!day)return;
    state.key=key; state.day=day;
    state.theme=themeFor(state.data.weeks,key,state.data.schedule,state.data.days);
    var themeEth=(state.appData.themeEth||{})[state.theme]||'';
    $('header-theme').textContent=state.theme?('This Week: '+state.theme+(themeEth?' · '+themeEth:'')):'';
    $('week-theme').textContent=state.theme?('This week: '+state.theme+(day.side?' — '+day.side:'')):'';
    var notice=$('notice');
    if(key<state.todayKey){var d=parseKey(key);
      notice.textContent='New bread coming soon. Showing '+GREG_LONG[d.getMonth()]+' '+d.getDate()+'.';
      notice.hidden=false;}else notice.hidden=true;
    $('back-today').hidden=key===state.todayKey;

    var list=$('verses'); list.textContent=''; list.classList.remove('blurred');
    day.verses.forEach(function(v){
      var li=el('li','verse'); li.appendChild(el('p','ref',v.ref));
      li.appendChild(el('blockquote',null,v.text)); list.appendChild(li);});

    var c=day.commentary, hasSaint=!!(c&&c.text&&c.father);
    $('saint-box').hidden=!hasSaint; $('no-saint').hidden=hasSaint;
    if(hasSaint){$('saint-text').textContent='“'+c.text+'”';
      $('saint-cite').textContent='— '+c.father+(c.work?', '+c.work:'');}

    var daily=(state.appData.daily||{})[key]||{};
    var videoUrl=daily.videoUrl||'', vid=youtubeId(videoUrl);
    var watch=$('watch-btn'), note=$('video-note'), ph=$('video-placeholder');
    var box=$('video-box'); var old=box.querySelector('iframe'); if(old)old.remove();
    $('play-btn').hidden=false; note.hidden=false;
    if(vid){ watch.href=videoUrl; ph.hidden=true; note.textContent="Today's Daily Bread video";
      $('play-btn').onclick=function(){
        var f=document.createElement('iframe');
        f.src='https://www.youtube-nocookie.com/embed/'+vid+'?autoplay=1&rel=0';
        f.title="Today's Daily Bread video"; f.allow='autoplay; encrypted-media; picture-in-picture';
        f.allowFullscreen=true; box.appendChild(f);
        $('play-btn').hidden=true; note.hidden=true; };
    }else{ watch.href=videoUrl||'https://www.youtube.com/@hriteyofficial';
      ph.hidden=false; note.textContent="Today's Daily Bread video";
      $('play-btn').onclick=function(){window.open(watch.href,'_blank','noopener');}; }

    var parts=day.verses.map(function(v){return v.ref+'. '+v.text;});
    if(hasSaint)parts.push(c.text+'. '+c.father+(c.work?', '+c.work:''));
    var audioUrl=daily.audioUrl||'';
    listen.set(parts,audioUrl);
    if(!audioUrl){ /* reuse the main site's recorded reading when it exists */
      fetch('../audio/'+key+'.mp3',{method:'HEAD',cache:'no-cache'})
        .then(function(r){if(r.ok&&state.key===key)listen.set(parts,'../audio/'+key+'.mp3');})
        .catch(function(){});
    }
    renderWeek(key); setupQuiz(day);
    if(key===state.todayKey)renderPom(recordReading(key).count);
  }
  function renderWeek(aroundKey){
    var sunday=sundayOf(aroundKey), list=$('week-list'); list.textContent='';
    for(var i=0;i<7;i++){ (function(k){
      var day=state.data.days[k], li=el('li'), d=parseKey(k);
      var b=el('button','week-day'+(k===state.todayKey?' today':''));
      b.type='button'; b.disabled=!day;
      b.appendChild(el('strong',null,WEEKDAYS[d.getDay()]+' · '+GREG_LONG[d.getMonth()]+' '+d.getDate()+(k===state.todayKey?' (today)':'')));
      b.appendChild(el('span',null,day?(day.side||day.verses.map(function(v){return v.ref;}).join(' · ')):'No reading added yet'));
      if(day)b.addEventListener('click',function(){renderDay(k);showView('home');});
      li.appendChild(b); list.appendChild(li);
    })(addDays(sunday,i)); }
  }
  $('back-today').addEventListener('click',function(){renderDay(state.todayKey);});

  /* ---- quiz + private score + share card ---- */
  function setupQuiz(day){
    var quiz=$('quiz'), qs=day.quiz||[], i=0, score=0;
    $('share-card').hidden=true; state.quizDone=null;
    function intro(){quiz.textContent='';
      var h=el('h2',null,"Today's Quiz");h.id='quiz-title';quiz.appendChild(h);
      quiz.appendChild(el('p','section-sub','Hide His word in your heart, then begin.'));
      var b=el('button','btn-primary','Start quiz');b.type='button';b.id='quiz-start';
      b.addEventListener('click',start);quiz.appendChild(b);
      if(!qs.length){b.disabled=true;quiz.appendChild(el('p','section-sub','Placeholder: no quiz questions have been added for this day yet.'));}}
    function start(){i=0;score=0;$('verses').classList.add('blurred');show();}
    function show(){var q=qs[i];quiz.textContent='';
      var h=el('h2',null,"Today's Quiz");h.id='quiz-title';quiz.appendChild(h);
      quiz.appendChild(el('p','q-count','Question '+(i+1)+' of '+qs.length));
      quiz.appendChild(el('p','q-text',q.q));
      var wrapEl=el('div','choices');
      q.choices.forEach(function(txt,idx){var b=el('button','choice',txt);b.type='button';
        b.addEventListener('click',function(){answer(idx,b,q);});wrapEl.appendChild(b);});
      quiz.appendChild(wrapEl);}
    function answer(idx,btn,q){var right=idx===q.answer;if(right)score++;
      quiz.querySelectorAll('.choice').forEach(function(b,k){b.disabled=true;
        if(k===q.answer)b.classList.add('correct');else if(b===btn)b.classList.add('wrong');});
      var v=day.verses[q.verse!=null?q.verse:i];
      var r=el('div','reveal');
      r.appendChild(el('p',null,(right?"That's right! ":'Not quite. ')+'The answer is: '+q.choices[q.answer]+'.'));
      r.appendChild(el('p','ref',v.ref));r.appendChild(el('blockquote',null,v.text));
      quiz.appendChild(r);
      var last=i===qs.length-1;
      var n=el('button','btn-primary',last?'See my score':'Next');n.type='button';
      n.addEventListener('click',function(){last?done(): (i++,show());});quiz.appendChild(n);}
    function done(){$('verses').classList.remove('blurred');quiz.textContent='';
      var h=el('h2',null,"Today's Quiz");h.id='quiz-title';quiz.appendChild(h);
      quiz.appendChild(el('p','score','You got '+score+' of '+qs.length+'.'));
      quiz.appendChild(el('p','section-sub',score===qs.length?'Well done! Glory to God.':'Read the verses again and return tomorrow.'));
      quiz.appendChild(el('p','section-sub','Your score is private — it is only shared if you tap Share below.'));
      var again=el('button','btn-secondary','Try again');again.type='button';
      again.addEventListener('click',start);quiz.appendChild(again);
      state.quizDone={score:score,total:qs.length};
      showShareCard();}
    intro();
  }
  function showShareCard(){
    var fontsReady=(document.fonts&&document.fonts.load)?
      Promise.all([document.fonts.load('700 74px "Cormorant Garamond"'),document.fonts.load('italic 500 46px "Cormorant Garamond"')]).catch(function(){}):Promise.resolve();
    fontsReady.then(function(){
      var canvas=drawShareCard({day:state.day,theme:state.theme,score:state.quizDone.score,total:state.quizDone.total});
      canvas.toBlob(function(blob){ if(!blob)return;
        if(state.shareUrl)URL.revokeObjectURL(state.shareUrl);
        state.shareUrl=URL.createObjectURL(blob); state.shareBlob=blob;
        $('share-img').src=state.shareUrl; $('share-card').hidden=false;
        $('share-card').scrollIntoView({behavior:'smooth',block:'center'});
      },'image/png');
    });
  }
  $('share-btn').addEventListener('click',function(){
    var text="Today's Bread — I got "+state.quizDone.score+' of '+state.quizDone.total+'. '+state.day.verses[0].ref+' — '+state.day.verses[0].text;
    var status=$('share-status');
    function fallback(){status.textContent='Sharing is not available here — use Download image or Copy link.';}
    try{
      if(state.shareBlob&&navigator.canShare){
        var file=new File([state.shareBlob],'hritey-share-card.png',{type:'image/png'});
        if(navigator.canShare({files:[file]})){navigator.share({files:[file],title:"Today's Bread",text:text+' '+SITE}).catch(function(){});return;}
      }
      if(navigator.share){navigator.share({title:"Today's Bread",text:text,url:SITE}).catch(function(){});return;}
    }catch(e){}
    fallback();
  });
  $('download-btn').addEventListener('click',function(){
    if(!state.shareUrl)return;var a=document.createElement('a');
    a.href=state.shareUrl;a.download='hritey-share-card.png';document.body.appendChild(a);a.click();a.remove();});
  $('copy-btn').addEventListener('click',function(){
    var status=$('share-status');
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(SITE).then(function(){status.textContent='Link copied: '+SITE;},
        function(){status.textContent='Copy this link: '+SITE;});
    }else status.textContent='Copy this link: '+SITE;});

  /* ---- Hritey Family ---- */
  function renderFamily(){
    var fam=state.appData.family||{};
    if(fam.intro)$('family-intro').textContent=fam.intro;
    if(fam.channelUrl)$('family-channel').href=fam.channelUrl;
    var list=$('episodes');list.textContent='';
    (fam.episodes||[]).forEach(function(ep){
      var li=el('li','episode');
      if(ep.placeholder)li.appendChild(el('span','placeholder-tag','Placeholder — owner to fill in'));
      li.appendChild(el('h3',null,ep.title||'Untitled episode'));
      if(ep.note)li.appendChild(el('p',null,ep.note));
      var a=el('a',null,'Watch this episode on YouTube →');a.href=ep.url||fam.channelUrl||'https://www.youtube.com/@hriteyofficial';
      a.target='_blank';a.rel='noopener noreferrer';li.appendChild(a);list.appendChild(li);});
    if(!(fam.episodes||[]).length)
      list.appendChild(el('li','episode','Placeholder: no episodes have been added yet. The owner adds them in app/data/app.json.'));
  }

  /* ---- install hint (iOS) + service worker (push-ready) ---- */
  function setupInstallHint(){
    var isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
    var standalone=window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone;
    var dismissed=false;try{dismissed=localStorage.getItem('hritey.installHintDismissed')==='1';}catch(e){}
    if(isIOS&&!standalone&&!dismissed)$('install-hint').hidden=false;
    $('install-dismiss').addEventListener('click',function(){$('install-hint').hidden=true;
      try{localStorage.setItem('hritey.installHintDismissed','1');}catch(e){}});
  }
  window.HRITEY_APP={registration:null};
  function registerServiceWorker(){
    if(!('serviceWorker' in navigator))return;
    window.addEventListener('load',function(){
      navigator.serviceWorker.register('sw.js').then(function(reg){
        window.HRITEY_APP.registration=reg; /* future: daily push subscription goes here */
      }).catch(function(){});
    });
  }

  /* ---- boot ---- */
  var today=new Date();
  try{var q=new URLSearchParams(location.search).get('date');
    if(q&&/^\d{4}-\d{2}-\d{2}$/.test(q)){var f=parseKey(q);
      if(!isNaN(f.getTime())&&isoDate(f)===q)today=f;}
  }catch(e){}
  state.todayKey=isoDate(today);
  renderDates(today); applyChurchRotation(today); renderPom(loadStreak().count);
  var initial=(location.hash||'').replace('#/','');
  showView(views.indexOf(initial)>=0?initial:'home');
  setupInstallHint(); registerServiceWorker();

  Promise.all([
    fetch('../data/days.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error('days');return r.json();}),
    fetch('data/app.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():{};}).catch(function(){return{};})
  ]).then(function(res){
    state.data=res[0]; state.appData=res[1]||{};
    var key=pickDay(state.data.days||{},state.todayKey);
    if(!key)throw new Error('no days');
    renderFamily(); renderDay(key);
  }).catch(function(){
    $('verses').innerHTML='';$('verses').appendChild(el('li','loading',"Today's bread could not be loaded. Please refresh."));
  });
})();
