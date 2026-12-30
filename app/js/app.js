/* HRITEY app — vanilla JS. Data: ../data/days.json (shared with hritey.com). */
(function () {
  'use strict';
  var SITE = 'https://hritey.com';
  var ETH_MONTHS_ET = ['መስከረም','ጥቅምት','ኅዳር','ታኅሣሥ','ጥር','የካቲት','መጋቢት','ሚያዝያ','ግንቦት','ሰኔ','ሐምሌ','ነሐሴ','ጳጉሜን'];
  var GREG_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var WEEKDAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  var CHURCHES = [
    { id:'eritrean',  label:'Eritrean' },
    { id:'ethiopian', label:'Ethiopian' },
    { id:'coptic',    label:'Coptic' },
    { id:'syriac',    label:'Syriac' },
    { id:'armenian',  label:'Armenian' },
    { id:'malankara', label:'Indian (Malankara)' }
  ];
  // Welcome back verse (KJV). One constant so it is easy to change after verification.
  var WELCOME_VERSE={ref:'Matthew 11:28',text:'Come unto me, all ye that labour and are heavy laden, and I will give you rest.'};
  var WELCOME_LINE='Welcome home, your daily bread is ready';
  // Bump with every release, together with app/version.json, so open apps refresh themselves.
  var APP_VERSION='2026-12-30.2';
  function $(id){return document.getElementById(id);}
  function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
  function isStandalone(){
    return window.navigator.standalone===true||window.matchMedia('(display-mode: standalone)').matches;
  }
  // iOS standalone + target=_blank / window.open leaves a blank in-app Safari
  // sheet when you return from the YouTube app. Hand off with the youtube://
  // scheme so the PWA stays put.
  function youtubeAppUrl(url){
    try{
      var u=new URL(url,location.href);
      if(u.hostname.indexOf('youtu')===-1)return url;
      return 'youtube://'+u.host+u.pathname+u.search;
    }catch(e){return url;}
  }
  function openYouTube(url){
    if(!url)return;
    if(isStandalone()){location.href=youtubeAppUrl(url);return;}
    var a=document.createElement('a');
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    document.body.appendChild(a);a.click();a.remove();
  }
  var TT_PROFILE='https://www.tiktok.com/@hriteyofficial';
  function tiktokUrl(raw){
    if(!raw)return TT_PROFILE;
    try{
      var u=new URL(raw,TT_PROFILE);
      if(!/(^|\.)tiktok\.com$/i.test(u.hostname))return TT_PROFILE;
      var m=u.pathname.match(/^\/@([^/]+)\/video\/(\d+)/);
      if(!m||m[1].toLowerCase()!=='hriteyofficial')return TT_PROFILE;
      return 'https://www.tiktok.com/@hriteyofficial/video/'+m[2];
    }catch(e){return TT_PROFILE;}
  }
  function openTikTok(url){
    var safe=tiktokUrl(url);
    if(isStandalone()){location.href=safe;return;}
    var a=document.createElement('a');
    a.href=safe;a.target='_blank';a.rel='noopener noreferrer';
    document.body.appendChild(a);a.click();a.remove();
  }
  function bindYouTubeLink(node){
    if(!node||node.getAttribute('data-yt-bound'))return;
    node.setAttribute('data-yt-bound','1');
    node.addEventListener('click',function(ev){
      if(!isStandalone())return;
      ev.preventDefault();
      openYouTube(node.href);
    });
  }
  function pad(n){return (n<10?'0':'')+n;}
  function isoDate(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  function parseKey(k){var p=k.split('-').map(Number);return new Date(p[0],p[1]-1,p[2]);}
  function addDays(k,n){var d=parseKey(k);d.setDate(d.getDate()+n);return isoDate(d);}

  // Ethiopian calendar — same gregToJdn/jdnToEthiopian logic as the website (assets/js/app.js).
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

  // ---- Tabs ---------------------------------------------------------------
  function showView(id){
    ['view-home','view-bread','view-family'].forEach(function(v){$(v).hidden=v!==id;});
    document.querySelectorAll('.tab').forEach(function(t){
      var on=t.getAttribute('data-view')===id;t.classList.toggle('active',on);
      if(on)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current');});
    window.scrollTo(0,0);
  }
  document.querySelectorAll('.tab').forEach(function(t){
    t.addEventListener('click',function(){showView(t.getAttribute('data-view'));});});
  $('go-quiz').addEventListener('click',function(){showView('view-bread');
    $('quiz').scrollIntoView({behavior:'smooth',block:'center'});});
  var gb=$('go-bread'); if(gb)gb.addEventListener('click',function(){showView('view-bread');});

  // ---- Verse text size (A- / A+): 4 steps, remembered on this device -----
  var VSIZE_KEY='hritey.textSize',vsize=1;
  try{var vsSaved=parseInt(localStorage.getItem(VSIZE_KEY),10);if(vsSaved>=0&&vsSaved<=3)vsize=vsSaved;}catch(e){}
  function applyVSize(){
    document.documentElement.setAttribute('data-vsize',String(vsize));
    document.querySelectorAll('.tsize-btn').forEach(function(b){
      var d=Number(b.getAttribute('data-tsize'));
      var atEnd=(d<0&&vsize===0)||(d>0&&vsize===3);
      b.disabled=atEnd;b.classList.toggle('at-end',atEnd);
    });
  }
  document.querySelectorAll('.tsize-btn').forEach(function(b){
    b.addEventListener('click',function(){
      vsize=Math.min(3,Math.max(0,vsize+Number(b.getAttribute('data-tsize'))));
      try{localStorage.setItem(VSIZE_KEY,String(vsize));}catch(e){}
      applyVSize();
    });
  });
  applyVSize();

  // ---- Share today's verse (Web Share API, clipboard + toast fallback) ---
  var shareVerse=null,toastTimer=null;
  function toast(msg){
    var t=$('app-toast');if(!t)return;
    t.textContent=msg;t.hidden=false;
    if(toastTimer)clearTimeout(toastTimer);
    toastTimer=setTimeout(function(){t.hidden=true;},2600);
  }
  function copyShareText(text){
    function done(){toast('Copied — today\u2019s verse is ready to share.');}
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(text).then(done).catch(function(){toast(text);});}
    else{
      var ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');
      ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();
      var ok=false;try{ok=document.execCommand('copy');}catch(e){}
      ta.remove();if(ok)done();else toast(text);
    }
  }
  function shareToday(){
    var v=shareVerse||{ref:'',text:'Today\u2019s Bread'};
    var url=SITE+'/app/';
    var text=(v.ref?v.ref+' \u2014 ':'')+v.text;
    if(navigator.share){
      try{
        var p=navigator.share({title:'HRITEY \u00B7 Today\u2019s Bread',text:text,url:url});
        if(p&&p.catch)p.catch(function(err){if(err&&err.name!=='AbortError')copyShareText(text+'\n'+url);});
      }catch(e){copyShareText(text+'\n'+url);}
    }else copyShareText(text+'\n'+url);
  }
  document.querySelectorAll('.share-today').forEach(function(b){b.addEventListener('click',shareToday);});

  // ---- Daily style rotation: one of the six churches per day, in turn -----
  var today=new Date();
  var realTodayKey=isoDate(today);
  var requestedDate='';
  try{var q=new URLSearchParams(window.location.search).get('date');
    if(q&&/^\d{4}-\d{2}-\d{2}$/.test(q)){var f=parseKey(q);if(!isNaN(f.getTime())&&isoDate(f)===q){today=f;requestedDate=q;}}
  }catch(e){}
  var todayKey=isoDate(today);
  var dayOrdinal=Math.floor(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())/86400000);
  var church=CHURCHES[((dayOrdinal%6)+6)%6];
  document.documentElement.setAttribute('data-church',church.id);

  // ---- Dates ---------------------------------------------------------------
  (function renderDate(){
    var e=ethiopianFor(today);
    var box=$('date');box.textContent='';
    box.appendChild(document.createTextNode(WEEKDAYS[today.getDay()]+', '+GREG_LONG[today.getMonth()]+' '+today.getDate()+', '+today.getFullYear()));
    var et=el('span','eth eth-line');
    et.appendChild(document.createTextNode(ETH_MONTHS_ET[e.month-1]+' '));
    et.appendChild(el('span','eth-nums',e.day+', '+e.year));
    et.appendChild(document.createTextNode(' ዓ.ም.'));
    et.setAttribute('lang','ti');box.appendChild(et);
  })();

  // ---- Daily Bread date: today's date under the weekly theme ---------------
  // Shown whenever the Daily Bread view is looking at today; renderDay swaps
  // in "Viewing ..." instead for another day. Formatted in the visitor's own
  // local time with Intl (locale-aware, so a later language switch via
  // <html lang>, e.g. Tigrinya, localises it too), and refreshed at local
  // midnight — plus on return to the tab — so it never shows a stale date.
  var breadDateIsToday=!(requestedDate&&requestedDate!==realTodayKey);
  var breadDateTimer=null;
  function formatBreadDate(d){
    try{
      return new Intl.DateTimeFormat(document.documentElement.lang||undefined,
        {weekday:'long',month:'long',day:'numeric'}).format(d);
    }catch(e){
      return WEEKDAYS[d.getDay()]+', '+GREG_LONG[d.getMonth()]+' '+d.getDate();
    }
  }
  // Same day in the Ethiopian/Eritrean (Ge'ez) church calendar, in Ge'ez
  // script with Ge'ez numerals. ethiopianFor() above already handles the
  // four-year leap cycle (Pagume gets a 6th day in a leap year); the
  // numeral converter below is self-contained (ones/tens/hundred/ten-
  // thousand signs, a leading 1 before ፻/፼ is dropped, as customary).
  var ETH_WEEKDAYS_GEEZ=['ሰንበት','ሰኑይ','ሰሉስ','ራብዕ','ሓሙስ','ዓርቢ','ቀዳም'];
  var GEEZ_ONES=['','፩','፪','፫','፬','፭','፮','፯','፰','፱'];
  var GEEZ_TENS=['','፲','፳','፴','፵','፶','፷','፸','፹','፺'];
  function geezNumeral(n){
    if(!(n>0))return '';
    var s=String(Math.floor(n));
    if(s.length%2)s='0'+s;
    var out='';
    for(var i=0;i<s.length;i+=2){
      var pair=+s.slice(i,i+2);
      var power=(s.length-i-2)/2;
      var mult=power===0?'':(power===1?'፻':(power===2?'፼':'፻፼'));
      if(!pair)continue;
      if(pair===1&&power>0){out+=mult;continue;}
      out+=GEEZ_TENS[Math.floor(pair/10)]+GEEZ_ONES[pair%10]+mult;
    }
    return out;
  }
  function renderGeezDate(d){
    var g=$('bread-geez-date');if(!g)return;
    var e=ethiopianFor(d);
    g.textContent=ETH_WEEKDAYS_GEEZ[d.getDay()]+' '+ETH_MONTHS_ET[e.month-1]+' '+
      geezNumeral(e.day)+' '+geezNumeral(e.year)+' ዓ.ም.';
    g.hidden=false;
  }
  function scheduleBreadDate(){
    if(breadDateTimer)clearTimeout(breadDateTimer);
    var now=new Date();
    var next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,1);
    breadDateTimer=setTimeout(renderBreadDate,Math.max(1000,next-now));
  }
  function renderBreadDate(){
    var box=$('viewing-date');if(!box)return;
    if(breadDateIsToday){
      var now=new Date();
      box.textContent=formatBreadDate(now);box.hidden=false;
      renderGeezDate(now);
    }
    scheduleBreadDate();
  }
  renderBreadDate();
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='visible')renderBreadDate();});
  window.addEventListener('pageshow',renderBreadDate);
  window.addEventListener('focus',renderBreadDate);

  // ---- Streak: one pomegranate per theme week (Sun–Sat), 7 seeds bottom-up.
  // A seed fills when that day's quiz is completed. One missed day a week is a
  // gold grace seed (assets/js/pom.js). Seeds are backed up twice (a second
  // localStorage key and Cache Storage) so they are kept more permanently.
  var streak=(function(){
    // v2: a day only counts when its quiz is completed (reaching the share card).
    var KEY='hritey.streak.v2',BACKUP='hritey.streak.backup',UCACHE='hritey-user-backup',store={dates:[]};
    try{localStorage.removeItem('hritey.streak.v1');}catch(e){}
    try{var raw=localStorage.getItem(KEY)||localStorage.getItem(BACKUP);if(raw)store=JSON.parse(raw)||store;}catch(e){}
    if(!store.dates)store.dates=[];
    try{var b2=JSON.parse(localStorage.getItem(BACKUP)||'null');
      if(b2&&b2.dates)b2.dates.forEach(function(d){if(store.dates.indexOf(d)<0)store.dates.push(d);});}catch(e){}
    var daysRef={};
    function toCache(s){try{if(window.caches)caches.open(UCACHE).then(function(c){
      return c.put('./__streak.json',new Response(s,{headers:{'Content-Type':'application/json'}}));}).catch(function(){});}catch(e){}}
    function save(){var s=JSON.stringify(store);try{localStorage.setItem(KEY,s);localStorage.setItem(BACKUP,s);}catch(e){}toCache(s);}
    if(!store.dates.length){
      try{if(window.caches)caches.open(UCACHE).then(function(c){return c.match('./__streak.json');})
        .then(function(r){return r?r.json():null;}).then(function(j){
          if(j&&j.dates&&j.dates.length&&!store.dates.length){store.dates=j.dates;save();render();
            try{refreshWeekSeeds();}catch(e){}}}).catch(function(){});}catch(e){}
    }else save();
    function has(k){return store.dates.indexOf(k)>=0;}
    function recordQuiz(key){
      var isNew=!has(key);if(isNew)store.dates.push(key);
      save();render(isNew?key:null);
      try{if(window.HRITEY_PUSH&&window.HRITEY_PUSH.reportProgress)window.HRITEY_PUSH.reportProgress();}catch(e){}
    }
    function render(freshKey){
      var P=window.HriteyPom,svg=$('streak-pom');if(!P||!svg)return;
      var sunday=P.sundayOf(realTodayKey);
      var st=P.weekState(daysRef,sunday,has,realTodayKey);
      var fresh=(freshKey&&P.sundayOf(freshKey)===sunday)?st.done-1:null;
      P.drawPomegranate(svg,st,{fresh:fresh});
      var n=P.streakCount(daysRef,has,realTodayKey);
      $('streak-count').textContent=n;
      $('streak-label').textContent=n===1?'day in a row':'days in a row';
      var wk=$('streak-week');
      if(wk){wk.textContent=st.full?'Your pomegranate is full this week. Glory to God.':(st.filled+' of 7 seeds this week');
        if(st.grace)wk.appendChild(el('span','streak-grace','including 1 gold grace seed'));}
    }
    function setDays(d){daysRef=d||{};render();}
    return {recordQuiz:recordQuiz,hasRead:has,render:render,setDays:setDays,dates:function(){return store.dates.slice();}};
  })();
  try{var bk0=JSON.parse(localStorage.getItem('hritey.days.backup')||'null');if(bk0&&bk0.days)streak.setDays(bk0.days);}catch(e){}

  // ---- Listen: audio URL from data if provided, else device voice ----------
  var listen=(function(){
    // Two prominent buttons, Home and Daily Bread, driving the same player.
    var btns=[$('listen'),$('listen-bread')].filter(Boolean),audio=null,playing=false,parts=[],src='';
    function label(on){playing=on;btns.forEach(function(btn){
      btn.setAttribute('aria-pressed',on?'true':'false');
      btn.querySelector('.lbl').textContent=on?'Stop':'Listen';btn.classList.toggle('on',on);});}
    function note(msg){var s=$('listen-status');if(s)s.textContent=msg||'';}
    function speak(){
      var synth=window.speechSynthesis;
      if(!synth||!window.SpeechSynthesisUtterance){
        label(false);
        note('No voice is available on this device for reading aloud.');
        setTimeout(function(){note('');},3500);
        return;
      }
      synth.cancel();
      var u=new SpeechSynthesisUtterance(parts.join('. ... '));
      u.lang='en-US';u.rate=0.92;u.onend=u.onerror=function(){label(false);};synth.speak(u);
    }
    function stop(){if(audio){audio.pause();try{audio.currentTime=0;}catch(e){}}
      if(window.speechSynthesis)window.speechSynthesis.cancel();label(false);}
    btns.forEach(function(btn){btn.addEventListener('click',function(){
      if(playing){stop();return;}
      label(true);note('');
      if(src){
        if(!audio){audio=new Audio();audio.addEventListener('ended',function(){label(false);});}
        if(audio.getAttribute('data-src')!==src){audio.src=src;audio.setAttribute('data-src',src);}
        var p=audio.play();if(p&&p.catch)p.catch(function(){speak();});
      }else speak();
    });});
    window.addEventListener('pagehide',stop);
    return {set:function(day,key){
      parts=day.verses.map(function(v){return v.ref+'. '+v.text;});
      if(day.commentary&&day.commentary.text)parts.push(day.commentary.text+'. '+day.commentary.father+', '+day.commentary.work);
      src=day.audio_url||'';
      if(!src){ // fall back to the website's per-day recording if one exists
        var guess='../audio/'+key+'.mp3';
        function probe(){
          return fetch(guess,{method:'HEAD',cache:'no-cache'}).then(function(r){if(r.ok)src=guess;});
        }
        var ready=('serviceWorker' in navigator)?navigator.serviceWorker.ready:Promise.resolve();
        ready.then(probe,probe).catch(function(){
          return new Promise(function(res){setTimeout(res,800);}).then(probe);
        });
      }
    }};
  })();

  // ---- Quiz + share card ----------------------------------------------------
  var quizState={day:null,theme:'',key:'',score:0,total:0};
  // Pomegranate logo for the share card: a dedicated same-origin copy,
  // preloaded so the canvas never depends on the header <img> being ready.
  var cardLogo=new Image();cardLogo.src='../assets/img/logo-pomegranate-512.jpg';
  function drawCardLogo(x,cx,y,size){
    if(!cardLogo.complete||!cardLogo.naturalWidth)return false;
    x.save();x.beginPath();x.arc(cx,y+size/2,size/2,0,Math.PI*2);x.clip();
    x.drawImage(cardLogo,cx-size/2,y,size,size);x.restore();return true;
  }
  // The shareable PNG File is generated when the card is drawn (before any
  // tap), so the tap handler can call navigator.share synchronously.
  var shareFile=null,shareFileURL=null;
  function prepareShareFile(){
    var c=$('share-canvas');if(!c||!c.width||!c.toBlob)return;
    c.toBlob(function(blob){
      if(!blob)return;
      try{shareFile=new File([blob],'hritey-share-card.png',{type:'image/png',lastModified:Date.now()});}catch(e){shareFile=null;}
      if(shareFileURL)URL.revokeObjectURL(shareFileURL);
      shareFileURL=URL.createObjectURL(blob);
    },'image/png');
  }
  function setBlur(on){
    [$('verses'),$('home-verses'),$('saint')].forEach(function(n){if(n)n.classList.toggle('blurred',on);});
  }
  function setupQuiz(day,theme,key){
    quizState={day:day,theme:theme,key:key,score:0,total:(day.quiz||[]).length};
    var body=$('quiz-body');body.textContent='';
    $('quiz-start').onclick=function(){setBlur(true);runQuiz(0,0);};
    if(!quizState.total)$('quiz').hidden=true;
  }
  function exitQuiz(){
    // Cancel: back to the Start state, verses un-blurred, no score recorded.
    setBlur(false);
    $('quiz-body').textContent='';
  }
  function runQuiz(i,score){
    var day=quizState.day,qs=day.quiz||[],body=$('quiz-body');body.textContent='';
    if(i>=qs.length){finishQuiz(score);return;}
    var top=el('div','quiz-top');
    var exitBtn=el('button','exit-quiz','Exit quiz');exitBtn.type='button';
    exitBtn.addEventListener('click',exitQuiz);
    top.appendChild(exitBtn);body.appendChild(top);
    var q=qs[i],v=day.verses[q.verse!=null?q.verse:i];
    body.appendChild(el('p','q-count','Question '+(i+1)+' of '+qs.length));
    body.appendChild(el('p','q-text',q.q));
    var wrap=el('div','choices');
    q.choices.forEach(function(txt,idx){
      var b=el('button','choice');b.type='button';
      b.appendChild(el('span','q-letter','ABCDEFGHIJ'[idx]+'.'));
      b.appendChild(document.createTextNode(txt));
      b.addEventListener('click',function(){
        var right=idx===q.answer;if(right)score++;
        wrap.querySelectorAll('button').forEach(function(x,k){x.disabled=true;
          if(k===q.answer)x.classList.add('correct');else if(k===idx)x.classList.add('wrong');});
        var r=el('div','reveal');
        r.appendChild(el('p',null,(right?"That's right! ":'Not quite. ')+'The answer is: '+q.choices[q.answer]+'.'));
        if(v){r.appendChild(el('p','ref',v.ref));r.appendChild(el('blockquote',null,v.text));}
        body.appendChild(r);
        var next=el('button','btn-start',i===qs.length-1?'See my score':'Next');next.type='button';
        next.addEventListener('click',function(){runQuiz(i+1,score);});
        body.appendChild(next);next.focus({preventScroll:true});
      });
      wrap.appendChild(b);
    });
    body.appendChild(wrap);
  }
  function finishQuiz(score){
    setBlur(false);
    quizState.score=score;
    // The day's seed fills only now — when the quiz is completed and the
    // share card is reached. Opening the app or reading alone never fills it.
    streak.recordQuiz(quizState.key);
    refreshWeekSeeds();
    var body=$('quiz-body');body.textContent='';
    body.appendChild(el('p','score','You got '+score+' of '+quizState.total+'.'));
    body.appendChild(el('p','sub',score===quizState.total?'Well done! Glory to God.':'Read the verses again and return tomorrow.'));
    drawShareCard();
    prepareShareFile();
    if(!cardLogo.complete){cardLogo.addEventListener('load',function(){drawShareCard();prepareShareFile();});}
    if(document.fonts&&document.fonts.load){
      var specs=['400 34px','600 58px','700 72px','700 30px','700 26px','600 36px','600 30px','italic 400 26px','italic 400 30px'];
      Promise.all(specs.map(function(s){return document.fonts.load(s+' "Cormorant Lining"');}))
        .then(function(){drawShareCard();prepareShareFile();})
        .catch(function(){drawShareCard();prepareShareFile();});
    }
    $('share-card').hidden=false;
    $('share-card').scrollIntoView({behavior:'smooth',block:'center'});
  }
  function wrapText(ctx,text,maxW){
    var words=String(text||'').split(' '),lines=[],line='';
    words.forEach(function(w){var t=line?line+' '+w:w;
      if(ctx.measureText(t).width>maxW&&line){lines.push(line);line=w;}else line=t;});
    if(line)lines.push(line);return lines;
  }
  // Lining (even-height) figures on the share card. "Cormorant Lining" is an
  // @font-face alias with lnum/tnum on; fontVariantNumeric covers engines that
  // expose it on the canvas context.
  var CARD_FONT='"Cormorant Lining","Cormorant Garamond",Georgia,serif';
  function cardFont(x,spec){
    x.font=spec+' '+CARD_FONT;
    try{x.fontVariantNumeric='lining-nums tabular-nums';}catch(e){}
    try{x.fontKerning='normal';}catch(e){}
  }
  function lineMetrics(x,sample){
    var m=x.measureText(sample||'Hg');
    var as=m.actualBoundingBoxAscent,ds=m.actualBoundingBoxDescent;
    if(!(as>0)||isNaN(as)||isNaN(ds)||ds<0){
      var sz=parseFloat(x.font)||30;
      return {ascent:sz*0.8,descent:sz*0.25};
    }
    return {ascent:as,descent:Math.max(ds,0)};
  }
  function drawShareCard(){
    var day=quizState.day,c=$('share-canvas'),x=c.getContext('2d');
    if(!day||!c||!x)return;
    var W=1080,P=92,BORDER=52,GOLD=34,minH=1040,maxH=1800;
    var verse=day.verses&&day.verses[0];
    var hasQuote=!!(day.commentary&&day.commentary.text);

    function paint(H,quoteSize){
      c.width=W;c.height=H;
      x.fillStyle='#f5e4c4';x.fillRect(0,0,W,H);
      x.strokeStyle='#c99e46';x.lineWidth=5;x.strokeRect(GOLD,GOLD,W-2*GOLD,H-2*GOLD);
      x.strokeStyle='#881422';x.lineWidth=2;x.strokeRect(BORDER,BORDER,W-2*BORDER,H-2*BORDER);
      x.textAlign='center';x.textBaseline='alphabetic';

      // Footer, measured from the inner border so it never sits on the frame.
      cardFont(x,'italic 400 26px');var tagM=lineMetrics(x,'Return tomorrow.');
      cardFont(x,'600 40px');var siteM=lineMetrics(x,'hritey.com');
      cardFont(x,'400 72px');var crossM=lineMetrics(x,'✙');
      var y=H-BORDER-28-tagM.descent;
      var yTag=y;
      y=yTag-tagM.ascent-18-siteM.descent;
      var ySite=y;
      y=ySite-siteM.ascent-36-crossM.descent;
      var yCross=y;
      var contentLimit=yCross-crossM.ascent-36;

      // Body: every block starts after the measured height of the one above it.
      var cursor=BORDER+16;
      function place(spec,text,color,gapAfter){
        cardFont(x,spec);x.fillStyle=color;
        var met=lineMetrics(x,text);
        cursor+=met.ascent;
        x.fillText(text,W/2,cursor);
        cursor+=met.descent+(gapAfter||0);
        return met;
      }
      function placeLines(spec,lines,color,lineExtra,gapAfter){
        cardFont(x,spec);x.fillStyle=color;
        lines.forEach(function(ln,i){
          var met=lineMetrics(x,ln);
          cursor+=met.ascent;
          x.fillText(ln,W/2,cursor);
          cursor+=met.descent+(i<lines.length-1?(lineExtra||10):0);
        });
        cursor+=gapAfter||0;
      }

      if(drawCardLogo(x,W/2,cursor,110))cursor+=110+28;
      else cursor+=24;
      place('600 58px','HRITEY','#381e14',10);
      place('600 40px',"Today's Bread",'#881422',8);
      place('400 34px','✙  ✙  ✙','#c99e46',16);
      if(quizState.theme){
        cardFont(x,'italic 400 30px');
        placeLines('italic 400 30px',wrapText(x,'This week: '+quizState.theme,W-2*P),'#6e5138',8,36);
      }
      // Score: generous gap under the large numerals so they don't crowd the verse.
      place('700 72px',quizState.score+' of '+quizState.total,'#881422',36);
      if(verse){
        cardFont(x,'600 36px');
        placeLines('600 36px',wrapText(x,'“'+verse.text+'”',W-2*P),'#381e14',12,12);
        place('700 30px',verse.ref,'#881422',32);
      }
      if(hasQuote){
        cardFont(x,'600 '+quoteSize+'px');
        placeLines('600 '+quoteSize+'px',wrapText(x,'“'+day.commentary.text+'”',W-2*P),'#381e14',Math.round(quoteSize*0.28),12);
        cardFont(x,'700 26px');
        var attr='— '+day.commentary.father+', '+day.commentary.work;
        placeLines('700 26px',wrapText(x,attr,W-2*P),'#381e14',8,0);
      }

      var fits=cursor<=contentLimit;
      if(fits){
        x.fillStyle='#c99e46';cardFont(x,'400 72px');x.fillText('✙',W/2,yCross);
        x.fillStyle='#381e14';cardFont(x,'600 40px');x.fillText('hritey.com',W/2,ySite);
        x.fillStyle='#6e5138';cardFont(x,'italic 400 26px');x.fillText('Read. Reflect. Return tomorrow.',W/2,yTag);
      }
      return {fits:fits,needed:Math.ceil(cursor+(H-contentLimit))};
    }

    var quoteSize=30,H=minH,guard=0,result=paint(H,quoteSize);
    while(!result.fits&&guard<24){
      guard++;
      if(quoteSize>22){quoteSize-=2;result=paint(H,quoteSize);}
      else{
        H=Math.min(maxH,Math.max(H+40,result.needed+8));
        result=paint(H,quoteSize);
        if(H>=maxH&&!result.fits)break;
      }
    }
  }
  function copyAppLink(){
    var status=$('share-status'),url=SITE+'/app/';
    function done(){status.textContent='Link copied: '+url;}
    function fallback(){
      var ta=document.createElement('textarea');ta.value=url;ta.setAttribute('readonly','');
      ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);
      ta.select();ta.setSelectionRange(0,ta.value.length);
      var ok=false;try{ok=document.execCommand('copy');}catch(e){}
      ta.remove();status.textContent=ok?('Link copied: '+url):url;
    }
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(done).catch(fallback);
    else fallback();
  }
  function downloadCard(){
    var status=$('share-status');
    var a=document.createElement('a');
    a.href=shareFileURL||$('share-canvas').toDataURL('image/png');
    a.download='hritey-share-card.png';document.body.appendChild(a);a.click();a.remove();
    status.textContent='Share card saved. Your score stays private unless you share it.';
  }
  function shareCardFile(){
    // Share ONLY the pre-generated image file, synchronously inside the tap.
    var canFiles=false;
    try{canFiles=!!(shareFile&&navigator.share&&navigator.canShare&&navigator.canShare({files:[shareFile]}));}catch(e){canFiles=false;}
    if(canFiles){
      try{
        var p=navigator.share({files:[shareFile]});
        if(p&&p.catch)p.catch(function(err){
          if(err&&err.name!=='AbortError'&&err.name!=='InvalidStateError')downloadCard();
        });
      }catch(e){downloadCard();}
    }else if(shareFile||shareFileURL){
      downloadCard();
    }else{
      prepareShareFile();
      setTimeout(downloadCard,60);
    }
  }
  // Share card opens the card full-screen as a real <img> (iOS press-and-
  // hold offers Save/Share with the actual card); Share file is the fallback.
  $('share-btn').addEventListener('click',function(){
    var overlay=$('card-overlay'),oImg=$('co-img');
    if(!overlay||!oImg){shareCardFile();return;}
    oImg.src=shareFileURL||$('share-canvas').toDataURL('image/png');
    overlay.hidden=false;
  });
  $('co-close').addEventListener('click',function(){$('card-overlay').hidden=true;});
  $('card-overlay').addEventListener('click',function(e){if(e.target===$('card-overlay'))$('card-overlay').hidden=true;});
  $('co-share-file').addEventListener('click',shareCardFile);
  // Share link: URL only, no files - iOS heads the sheet with the site's
  // apple-touch-icon (the pomegranate logo). Fallback copies the link.
  $('share-link').addEventListener('click',function(){
    if(!navigator.share){copyAppLink();return;}
    try{
      var p=navigator.share({url:SITE+'/app/',title:'HRITEY · Today’s Bread'});
      if(p&&p.catch)p.catch(function(err){
        if(err&&err.name!=='AbortError'&&err.name!=='InvalidStateError')copyAppLink();
      });
    }catch(e){copyAppLink();}
  });

  // ---- Render a day ----------------------------------------------------------
  var GREG_SHORT=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var WEEKDAYS_SHORT=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  function setDayState(a,k){
    var st=a.querySelector('.wl-state');
    if(!st){st=el('span','wl-state');a.appendChild(st);}
    var planted=streak.hasRead(k),isToday=k===realTodayKey;
    var isGrace=!planted&&!isToday&&graceKeyFor(k)===k;
    a.classList.toggle('today-row',isToday);
    st.className='wl-state'+(isToday?' today':(planted?' planted':(isGrace?' grace':' to-plant')));
    if(isToday){st.textContent='Today';st.setAttribute('aria-label','Today');}
    else if(planted){st.textContent='🌳';st.setAttribute('aria-label','Planted');}
    else if(isGrace){st.textContent='';st.appendChild(el('span','seed grace'));st.setAttribute('aria-label','Grace seed');}
    else{st.textContent='🌱';st.setAttribute('aria-label','To plant');}
  }
  function dayItem(days,k){
    var d=parseKey(k),day=days[k];
    var li=el('li');var a=el('a');a.href='?date='+k+'#bread';
    a.appendChild(el('span','wl-day',WEEKDAYS_SHORT[d.getDay()]+', '+GREG_SHORT[d.getMonth()]+' '+d.getDate()));
    a.appendChild(el('span','wl-side',day?day.side||'':''));
    setDayState(a,k);
    li.appendChild(a);return li;
  }
  var daysCache=null;
  function renderWeek(days,key,theme,data){
    // All weeks live in collapsed folders at the bottom of the Daily Bread
    // page (below the verses, Listen and the quiz): This Week first.
    daysCache=data&&data.days||days;
    var box=$('week-folders');box.textContent='';
    var sunday=sundayOf(key);
    var keys=[];for(var i=0;i<7;i++)keys.push(addDays(sunday,i));
    box.appendChild(makeFolder(data,sunday,keys,'This week'));
    $('theme-line').textContent=theme?('This week: '+theme):'';
    $('header-theme').textContent=theme?('This Week: '+theme):"Today's Bread";
    safe('past-weeks',function(){renderPastWeeks(data,sunday,box);});
  }
  // Past weeks as slim manuscript folders (accordion, one open at a time).
  // Seeds fill from the left by how many quizzes were completed in that
  // week (3 completed days = the first three seeds), not by weekday slot,
  // so missed days do not leave gaps. localStorage dates are unchanged.
  // refreshWeekSeeds updates the already-drawn week rows after a quiz,
  // so the next seed fills immediately without rebuilding the folders.
  function weekStateFor(days,sunday){return window.HriteyPom.weekState(days||{},sunday,streak.hasRead,realTodayKey);}
  function graceKeyFor(k){if(!window.HriteyPom||!daysCache)return null;return weekStateFor(daysCache,sundayOf(k)).graceKey;}
  function seedsFor(days,sunday){
    var wrap=window.HriteyPom.seedRow(weekStateFor(days,sunday));
    wrap.setAttribute('data-sunday',sunday);
    return wrap;
  }
  function refreshWeekSeeds(){
    var days=daysCache||{};
    document.querySelectorAll('#week-folders .seeds[data-sunday]').forEach(function(wrap){
      window.HriteyPom.fillSeedRow(wrap,weekStateFor(days,wrap.getAttribute('data-sunday')));
    });
    document.querySelectorAll('#week-folders .week-list a[href]').forEach(function(a){
      var m=(a.getAttribute('href')||'').match(/date=(\d{4}-\d{2}-\d{2})/);
      if(m)setDayState(a,m[1]);
    });
  }
  function weekRange(sunday){
    var a=parseKey(sunday),b=parseKey(addDays(sunday,6));
    var am=GREG_SHORT[a.getMonth()],bm=GREG_SHORT[b.getMonth()];
    if(a.getMonth()===b.getMonth())return am+' '+a.getDate()+'–'+b.getDate();
    return am+' '+a.getDate()+'–'+bm+' '+b.getDate();
  }
  function makeFolder(data,sunday,daysKeys,label){
    var days=data.days;
    var folder=el('div','folder');
    var theme=themeFor(data.weeks,sunday,data.schedule,days);
    var tab=el('button','folder-tab');tab.type='button';tab.setAttribute('aria-expanded','false');
    var lab=el('span','folder-label');
    lab.appendChild(el('span','folder-theme',label?(label+(theme?' · '+theme:'')):(theme||'Daily Bread')));
    lab.appendChild(el('span','folder-range',weekRange(sunday)));
    tab.appendChild(lab);
    tab.appendChild(seedsFor(days,sunday));
    var body=el('ol','week-list folder-days');body.hidden=true;
    daysKeys.forEach(function(k){body.appendChild(dayItem(days,k));});
    tab.addEventListener('click',function(){window.HriteyPom.toggleFolder(tab,body);});
    folder.appendChild(tab);folder.appendChild(body);
    return folder;
  }
  // Weeks by month (Dec 15): this month's weeks stay as cards; each past month
  // folds into one folder ("November · 2 of 3 full pomegranates") that opens
  // to that month's weeks. A week belongs to the month its Sunday falls in.
  function sevenKeys(s){var a=[];for(var i=0;i<7;i++)a.push(addDays(s,i));return a;}
  function renderPastWeeks(data,currentSunday,box){
    if(!box)return;
    var P=window.HriteyPom,days=data.days||{},seen={};
    Object.keys(days).forEach(function(k){seen[sundayOf(k)]=1;});
    var sundays=Object.keys(seen).filter(function(s){return s<currentSunday;}).sort().reverse();
    var thisMonth=P.monthKey(currentSunday),curYear=+thisMonth.slice(0,4),months={},order=[];
    sundays.forEach(function(s){
      var mk=P.monthKey(s);
      if(mk===thisMonth){box.appendChild(makeFolder(data,s,sevenKeys(s)));return;}
      if(!months[mk]){months[mk]=[];order.push(mk);}
      months[mk].push(s);
    });
    order.forEach(function(mk){box.appendChild(monthFolder(data,mk,months[mk],curYear));});
  }
  function monthFolder(data,mk,sundays,curYear){
    var P=window.HriteyPom,days=data.days||{};
    var full=sundays.filter(function(s){return weekStateFor(days,s).full;}).length;
    var folder=el('div','folder month-folder');folder.setAttribute('data-month',mk);
    var tab=el('button','folder-tab month-tab');tab.type='button';tab.setAttribute('aria-expanded','false');
    var name=P.monthLabel(mk,curYear),summary=P.monthSummary(full,sundays.length);
    tab.setAttribute('aria-label',name+' · '+summary);
    var lab=el('span','folder-label');
    lab.appendChild(el('span','folder-theme',name));
    lab.appendChild(el('span','folder-range',summary));
    tab.appendChild(lab);
    var poms=el('span','month-poms');poms.setAttribute('aria-hidden','true');
    sundays.slice().reverse().forEach(function(s){poms.appendChild(el('span','mini-pom'+(weekStateFor(days,s).full?' full':'')));});
    tab.appendChild(poms);
    var body=el('div','folder-days month-weeks');body.hidden=true;
    sundays.forEach(function(s){body.appendChild(makeFolder(data,s,sevenKeys(s)));});
    tab.addEventListener('click',function(){P.toggleFolder(tab,body);});
    folder.appendChild(tab);folder.appendChild(body);
    return folder;
  }
  // One failing section must never blank the others.
  function safe(label,fn){try{fn();}catch(e){if(window.console)console.warn('HRITEY section failed: '+label,e);}}
  function renderDay(data,key){
    var day=data.days[key],theme=themeFor(data.weeks,key,data.schedule,data.days);
    shareVerse=(day.verses&&day.verses[0])||null;
    safe('week',function(){renderWeek(data.days,key,theme,data);});
    $('notice').hidden=key>=todayKey;
    if(key<todayKey)$('notice').textContent='Showing the bread for '+GREG_LONG[parseKey(key).getMonth()]+' '+parseKey(key).getDate()+'.';
   safe('hero-video',function(){
    // Video: today's own video when the data file has one. When it does not
    // (e.g. early morning, before today's post), show the most recent
    // earlier day's video instead — never an empty placeholder when a
    // recent video exists. The caption stays; no schedule time line.
    var watch=$('watch'),wrap=$('video-wrap'),poster=$('video-poster');
    var own=day.video&&day.video.youtube_id?day.video:null;
    var fallback=null;
    if(!own){
      var earlier=Object.keys(data.days).filter(function(k){return k<key&&data.days[k].video&&data.days[k].video.youtube_id;}).sort();
      if(earlier.length)fallback=data.days[earlier[earlier.length-1]].video;
    }
    var vsrc=own||fallback;
    var vid=vsrc&&vsrc.youtube_id?vsrc.youtube_id:'';
    var orient=(vsrc&&vsrc.orientation)||((vsrc&&vsrc.url&&vsrc.url.indexOf('/shorts/')>=0)?'portrait':'landscape');
    wrap.classList.toggle('portrait',orient==='portrait');
    // Portrait Shorts: use maxres (hq default on error) and CSS object-fit:cover
    // in a true 9:16 frame so the blurred 16:9 letterbox is cropped away.
    var thumb=vid?(orient==='portrait'||!(vsrc&&vsrc.thumbnail_url)?'https://i.ytimg.com/vi/'+vid+'/maxresdefault.jpg':vsrc.thumbnail_url):'';
    var titleEl=$('video-title'),noteEl=$('video-note');
    if(noteEl){noteEl.textContent='';noteEl.hidden=true;}
    if(titleEl){
      var cap=(vsrc&&vsrc.title)||'';
      titleEl.textContent=cap;
      titleEl.hidden=!cap;
    }
    var posterImg=$('video-poster-img');
    if(poster){poster.classList.remove('has-img');poster.style.backgroundImage='';}
    if(posterImg){posterImg.removeAttribute('src');posterImg.onload=posterImg.onerror=null;}
    if(thumb && poster && posterImg){
      poster.classList.add('has-img');
      posterImg.onerror=function(){
        if(vid && posterImg.src.indexOf('hqdefault')===-1){
          posterImg.src='https://i.ytimg.com/vi/'+vid+'/hqdefault.jpg';
        }
      };
      posterImg.src=thumb;
    }
    var breadCard=wrap.closest('.bread-card');
    // Background pre-load: the player iframe is created (paused, no
    // autoplay) as soon as the card is near the viewport, behind the
    // poster. Once it has loaded, the poster cross-fades out and the
    // already-booted player receives the user's tap directly — that
    // direct cross-origin tap is what keeps single-tap, sound-on,
    // inline playback reliable on iOS Safari and Android Chrome. No
    // iframe_api script is loaded, so the CSP is untouched.
    var playerF=null,playerCloser=null,playerReady=false;
    function playerUrl(autoplay){
      return 'https://www.youtube-nocookie.com/embed/'+vid+'?'+(autoplay?'autoplay=1&':'')+'playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin='+encodeURIComponent(location.origin);
    }
    function markEngaged(){
      if(!playerF||!playerReady||playerF._hrAutoplay)return;
      wrap.classList.add('playing');
      if(breadCard)breadCard.classList.add('is-playing');
      if(playerCloser)playerCloser.hidden=false;
    }
    window.addEventListener('blur',function(){
      setTimeout(function(){if(playerF&&document.activeElement===playerF)markEngaged();},0);
    });
    function onPlayerLoad(f){
      if(!wrap.contains(f))return;
      playerReady=true;
      wrap.classList.remove('loading');
      wrap.classList.add('is-ready','player-ready');
      if(f._hrAutoplay){
        wrap.classList.add('playing');
        if(breadCard)breadCard.classList.add('is-playing');
        if(playerCloser)playerCloser.hidden=false;
      }
      setTimeout(function(){
        if(!wrap.contains(f))return;
        if(poster)poster.hidden=true;
        var pb=$('play-overlay');if(pb)pb.hidden=true;
      },300);
      if(f._hrAutoplay)setTimeout(function(){try{f.contentWindow.postMessage(JSON.stringify({event:'command',func:'playVideo',args:[]}),'*');}catch(e){}},400);
    }
    function createPlayer(autoplay){
      var f=document.createElement('iframe');
      f._hrAutoplay=!!autoplay;
      f.src=playerUrl(autoplay);
      f.title=(vsrc&&vsrc.title)||"Today's Daily Bread video";
      f.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
      f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      f.allowFullscreen=true;
      f.addEventListener('load',function(){onPlayerLoad(f);});
      f.addEventListener('focus',markEngaged);
      playerCloser=el('button','video-close','Close');
      playerCloser.type='button';
      playerCloser.hidden=true;
      playerCloser.setAttribute('aria-label','Close video');
      playerCloser.addEventListener('click',showFacade);
      playerF=f;
      // The iframe is sized purely by CSS (position:absolute; inset:0;
      // width/height:100%). Deliberately no pixel width/height is written
      // here: a stale pixel size measured before rotation/layout left the
      // player narrower than its 9:16 frame, and YouTube pillarboxed the
      // Short with a thick black bar.
      wrap.appendChild(f);
      wrap.appendChild(playerCloser);
      return f;
    }
    function showFacade(){
      wrap._hrWarmGen=(wrap._hrWarmGen||0)+1;
      playerF=null;playerCloser=null;playerReady=false;
      wrap.classList.remove('playing','loading','is-ready','player-warming','player-ready');
      if(breadCard)breadCard.classList.remove('is-playing');
      var iframe=wrap.querySelector('iframe');
      var closer=wrap.querySelector('.video-close');
      if(iframe)iframe.remove();
      if(closer)closer.remove();
      if(poster)poster.hidden=false;
      var playBtn=$('play-overlay');
      if(playBtn)playBtn.hidden=false;
    }
    function startPreload(){
      if(!vid||playerF||wrap.querySelector('iframe'))return;
      wrap.classList.add('player-warming');
      createPlayer(false);
    }
    function schedulePreload(){
      if(!vid)return;
      var gen=wrap._hrWarmGen||0;
      function warm(){if((wrap._hrWarmGen||0)===gen)startPreload();}
      if('IntersectionObserver' in window){
        var io=new IntersectionObserver(function(entries){
          if(entries&&entries[0]&&entries[0].isIntersecting){io.disconnect();warm();}
        },{rootMargin:'400px'});
        io.observe(wrap);
      }else if(window.requestIdleCallback){
        window.requestIdleCallback(warm,{timeout:1500});
      }else{
        setTimeout(warm,800);
      }
    }
    function playInline(ev){
      if(ev)ev.preventDefault();
      if(!vid)return;
      if(playerF&&playerReady&&!playerF._hrAutoplay){
        // Player is already booted and revealed: pointer users tap it
        // directly (the poster no longer intercepts). This path only
        // serves keyboard activation of the old Play button — hand
        // focus to the player so the next keypress lands on it.
        markEngaged();
        try{playerF.focus();}catch(e){}
        return;
      }
      var playBtn=$('play-overlay');
      if(playBtn)playBtn.hidden=true;
      wrap.classList.add('playing','loading');
      if(breadCard)breadCard.classList.add('is-playing');
      if(playerF){
        // Tapped before warming finished: reload with autoplay inside
        // this same tap — exactly the pre-preload behaviour, so the
        // tap still starts playback with sound in one go. The poster
        // (and spinner) stays up until the reloaded player fires load.
        playerF._hrAutoplay=true;
        if(playerCloser)playerCloser.hidden=false;
        playerF.src=playerUrl(true);
      }else{
        createPlayer(true);
        if(playerCloser)playerCloser.hidden=false;
      }
      function scrollVideoIntoView(){
        if(!window.matchMedia('(orientation: landscape) and (max-height: 540px)').matches)return;
        var r=wrap.getBoundingClientRect();
        var y=window.scrollY+r.top-8;
        window.scrollTo({top:Math.max(0,y),behavior:'smooth'});
      }
      requestAnimationFrame(function(){requestAnimationFrame(scrollVideoIntoView);});
    }
    showFacade();
    schedulePreload();
    var playBtn=$('play-overlay');
    // Always play the daily verse video (today's or the stand-in) inside
    // the app — never window.open or target=_blank, which left a blank
    // Safari sheet when coming back from YouTube on iOS.
    if(vid){
      if(playBtn)playBtn.onclick=playInline;
      var ytUrl=(vsrc&&vsrc.url)||('https://www.youtube.com/shorts/'+vid);
      if(watch)watch.onclick=function(ev){if(ev)ev.preventDefault();openYouTube(ytUrl);};
    }else{
      if(playBtn)playBtn.onclick=function(){openYouTube('https://www.youtube.com/@hriteyofficial');};
      if(watch)watch.onclick=function(){openYouTube('https://www.youtube.com/@hriteyofficial');};
    }
    var tt=$('tiktok-watch');
    var ttHref=tiktokUrl(vsrc&&vsrc.tiktok);
    if(tt){
      tt.href=ttHref;
      tt.onclick=function(ev){if(ev)ev.preventDefault();openTikTok(ttHref);};
    }
   });
   safe('verses-saint',function(){
    // Verses (with old-word help from the shared glossary), on Home and Daily Bread.
    function fillVerses(list){
      if(!list)return;
      list.textContent='';
      day.verses.forEach(function(v){
        var li=el('li','verse');
        li.appendChild(el('p','ref',v.ref));
        li.appendChild(el('blockquote',null,v.text));
        var words=[];
        (v.text.match(/[A-Za-z]+/g)||[]).forEach(function(w){
          var g=(data.glossary||{})[w.toLowerCase()];
          if(g&&words.indexOf(w)<0)words.push(w.toLowerCase()+': '+(typeof g==='object'?g.means:g));
        });
        if(words.length)li.appendChild(el('p','words',words.join(' · ')));
        list.appendChild(li);
      });
    }
    fillVerses($('verses'));fillVerses($('home-verses'));
    // Saint's saying (the day's commentary, shown in the scroll)
    var saint=$('saint');
    if(day.commentary&&day.commentary.text){
      $('saint-text').textContent='“'+day.commentary.text+'”';
      $('saint-cite').textContent='— '+day.commentary.father+', '+day.commentary.work;
      saint.hidden=false;
    }else saint.hidden=true;
   });
   safe('listen',function(){listen.set(day,key);});
   safe('quiz',function(){setupQuiz(day,theme,key);});
   safe('viewing',function(){
    // Viewing another day (e.g. a Catch up tap): say so, and offer a way back to today.
    var viewing=$('viewing-date'),back=$('back-today');
    if(key!==realTodayKey){
      breadDateIsToday=false;
      var vd=parseKey(key);
      viewing.textContent='Viewing '+WEEKDAYS[vd.getDay()]+', '+GREG_LONG[vd.getMonth()]+' '+vd.getDate();
      viewing.hidden=false;back.hidden=false;
      renderGeezDate(vd);
    }else{
      breadDateIsToday=true;back.hidden=true;
      renderBreadDate();
    }
   });
  }
  function youtubeId(url){
    if(!url)return '';
    var m=url.match(/[?&]v=([\w-]{6,})/)||url.match(/youtu\.be\/([\w-]{6,})/)||url.match(/\/(?:shorts|embed)\/([\w-]{6,})/);
    return m?m[1]:'';
  }
  function renderFamily(data){
    var fam=(data.app&&data.app.family)||{};
    $('family-intro').textContent=fam.intro||'';
    if(fam.channel_url)$('family-channel').href=fam.channel_url;
    // Small channel link for more; the label comes from the data unless it's the long form.
    var box=$('episodes');box.textContent='';
    // ONE card: the latest episode (first entry). One tap plays it here when
    // it is a YouTube episode, otherwise one tap opens it directly.
    var ep=(fam.episodes||[])[0];
    if(!ep){
      // No episode in the data file: never placeholder cards — just the channel button.
      var btn=el('a','btn-watch',fam.channel_label||'Hritey Family on YouTube');
      btn.href=fam.channel_url||'https://www.youtube.com/@hriteyofficial';
      btn.target='_blank';btn.rel='noopener noreferrer';
      bindYouTubeLink(btn);
      box.appendChild(btn);
      var line=document.querySelector('.channel-line');if(line)line.hidden=true;
      return;
    }
    // Tapping the thumbnail, play button, or Watch plays the episode inline
    // inside this card (like the Daily Bread video) on every screen size —
    // the app never forces the user out to YouTube. A separate, explicit
    // "Watch on YouTube" link underneath is kept for anyone who prefers it.
    var card=el('article','ep-card');
    var media=el('div','ep-media');
    var thumb=ep.thumbnail_url||(youtubeId(ep.url)?'https://i.ytimg.com/vi/'+youtubeId(ep.url)+'/hqdefault.jpg':'');
    var thumbImg=null;
    if(thumb){thumbImg=document.createElement('img');thumbImg.src=thumb;thumbImg.alt='';thumbImg.loading='lazy';}
    var playBtn=el('button','ep-play','▶');playBtn.type='button';
    playBtn.setAttribute('aria-label','Play '+(ep.title||'the latest episode')+' in the app');
    // Background pre-load, same as the Daily Bread player: a paused
    // iframe warms behind the thumbnail near the viewport, then the
    // thumbnail fades out so the tap lands directly on the live player.
    var famF=null,famCloser=null,famReady=false;
    function famUrl(vid,autoplay){
      return 'https://www.youtube-nocookie.com/embed/'+vid+'?'+(autoplay?'autoplay=1&':'')+'playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin='+encodeURIComponent(location.origin);
    }
    function markFamEngaged(){
      if(!famF||!famReady||famF._hrAutoplay)return;
      media.classList.add('playing');
      if(famCloser)famCloser.hidden=false;
    }
    window.addEventListener('blur',function(){
      setTimeout(function(){if(famF&&document.activeElement===famF)markFamEngaged();},0);
    });
    function onFamLoad(f){
      if(!media.contains(f))return;
      famReady=true;
      media.classList.remove('loading');
      media.classList.add('is-ready','player-ready');
      if(f._hrAutoplay){
        media.classList.add('playing');
        if(famCloser)famCloser.hidden=false;
      }else if(watchBtn){
        watchBtn.hidden=true;
      }
      setTimeout(function(){
        if(!media.contains(f))return;
        if(thumbImg)thumbImg.hidden=true;
        if(playBtn)playBtn.hidden=true;
      },300);
    }
    function createFamPlayer(vid,autoplay){
      var f=document.createElement('iframe');
      f._hrAutoplay=!!autoplay;
      f.src=famUrl(vid,autoplay);
      f.title=ep.title||'Hritey Family episode';
      f.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
      f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';f.allowFullscreen=true;
      f.addEventListener('load',function(){onFamLoad(f);});
      f.addEventListener('focus',markFamEngaged);
      famCloser=el('button','video-close ep-close','Close');famCloser.type='button';
      famCloser.hidden=true;
      famCloser.setAttribute('aria-label','Close video');
      famCloser.addEventListener('click',function(ev){ev.stopPropagation();showFamilyFacade();});
      famF=f;
      media.appendChild(f);media.appendChild(famCloser);
      return f;
    }
    function showFamilyFacade(){
      media._hrWarmGen=(media._hrWarmGen||0)+1;
      famF=null;famCloser=null;famReady=false;
      media.classList.remove('playing','loading','is-ready','player-warming','player-ready');media.textContent='';
      if(thumbImg){thumbImg.hidden=false;media.appendChild(thumbImg);}
      if(playBtn)playBtn.hidden=false;
      media.appendChild(playBtn);
      if(watchBtn)watchBtn.hidden=false;
    }
    function startFamPreload(){
      var vid=youtubeId(ep.url);
      if(!vid||famF||media.querySelector('iframe'))return;
      media.classList.add('player-warming');
      createFamPlayer(vid,false);
    }
    function scheduleFamPreload(){
      if(!youtubeId(ep.url))return;
      var gen=media._hrWarmGen||0;
      function warm(){if((media._hrWarmGen||0)===gen)startFamPreload();}
      if('IntersectionObserver' in window){
        var io=new IntersectionObserver(function(entries){
          if(entries&&entries[0]&&entries[0].isIntersecting){io.disconnect();warm();}
        },{rootMargin:'400px'});
        io.observe(media);
      }else if(window.requestIdleCallback){
        window.requestIdleCallback(warm,{timeout:1500});
      }else{
        setTimeout(warm,800);
      }
    }
    function playFamilyInline(){
      var vid=youtubeId(ep.url);
      if(!vid){openYouTube(ep.url||'https://www.youtube.com/@hriteyofficial');return;}
      if(famF&&famReady&&!famF._hrAutoplay){
        // Already booted and revealed: pointer users tap it directly;
        // this only hands keyboard focus to the player.
        markFamEngaged();
        try{famF.focus();}catch(e){}
        return;
      }
      if(media.classList.contains('playing'))return;
      // Keep the thumbnail on screen (with a spinner) until the player
      // loads, instead of clearing to a black frame on tap.
      media.classList.add('playing','loading');
      if(playBtn)playBtn.hidden=true;
      if(famF){
        // Tapped before warming finished: reload with autoplay inside
        // this same tap, as before pre-loading existed.
        famF._hrAutoplay=true;
        if(famCloser)famCloser.hidden=false;
        famF.src=famUrl(vid,true);
      }else{
        createFamPlayer(vid,true);
        if(famCloser)famCloser.hidden=false;
      }
    }
    showFamilyFacade();
    scheduleFamPreload();
    media.addEventListener('click',function(){if(!media.classList.contains('playing'))playFamilyInline();});
    card.appendChild(media);
    var bodyTxt=el('div','ep-body');
    bodyTxt.appendChild(el('span','ep-latest','Latest episode'));
    bodyTxt.appendChild(el('span','ep-title',ep.title||''));
    if(ep.note)bodyTxt.appendChild(el('span','ep-note',ep.note));
    var watchBtn=el('button','ep-watch','Watch');watchBtn.type='button';
    watchBtn.setAttribute('aria-label','Watch '+(ep.title||'the latest episode')+' in the app');
    watchBtn.addEventListener('click',playFamilyInline);
    bodyTxt.appendChild(watchBtn);
    if(ep.url){
      var ytLink=el('a','ep-youtube','Watch on YouTube');
      ytLink.href=ep.url;ytLink.target='_blank';ytLink.rel='noopener noreferrer';
      bindYouTubeLink(ytLink);
      bodyTxt.appendChild(ytLink);
    }
    card.appendChild(bodyTxt);
    box.appendChild(card);
  }

  // ---- Daily content with a backup copy -----------------------------------
  // Network first; every good copy is saved (full JSON in Cache Storage, a
  // slim copy of the next weeks in localStorage). If the network fails the app
  // still opens with the saved copy, and the crash screen reads the slim copy.
  var CONTENT_CACHE='hritey-content-backup',BACKUP_KEY='hritey.days.backup';
  function saveBackup(data){
    try{if(window.caches)caches.open(CONTENT_CACHE).then(function(c){
      return c.put('./__days.json',new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}}));}).catch(function(){});}catch(e){}
    try{var from=addDays(realTodayKey,-7),to=addDays(realTodayKey,21),slim={};
      Object.keys(data.days||{}).forEach(function(k){if(k>=from&&k<=to)slim[k]=data.days[k];});
      localStorage.setItem(BACKUP_KEY,JSON.stringify({savedAt:new Date().toISOString(),weeks:data.weeks,schedule:data.schedule,app:data.app,glossary:data.glossary,days:slim}));
    }catch(e){}
  }
  function readBackup(){
    var p=window.caches?caches.open(CONTENT_CACHE).then(function(c){return c.match('./__days.json');})
      .then(function(r){return r?r.json():null;}):Promise.resolve(null);
    return p.catch(function(){return null;}).then(function(d){
      if(d&&d.days)return d;
      var b=null;try{b=JSON.parse(localStorage.getItem(BACKUP_KEY)||'null');}catch(e){}
      if(b&&b.days&&Object.keys(b.days).length)return b;
      throw new Error('no backup');
    });
  }
  function loadDays(){
    return fetch('../data/days.json',{cache:'no-cache'})
      .then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();})
      .then(function(data){if(!data||!data.days)throw new Error('bad data');saveBackup(data);return data;})
      .catch(function(err){return readBackup().catch(function(){throw err;});});
  }
  // ---- Welcome back (2+ missed days in a row): Matthew 11:28, never "lost streak".
  function maybeWelcome(){
    var P=window.HriteyPom,box=$('welcome');if(!P||!box||requestedDate)return;
    if(!P.needsWelcome(streak.dates(),realTodayKey))return;
    try{if(localStorage.getItem('hritey.welcome.shown')===realTodayKey)return;}catch(e){}
    $('welcome-verse').textContent=WELCOME_VERSE.text;
    $('welcome-ref').textContent=WELCOME_VERSE.ref;
    $('welcome-title').textContent=WELCOME_LINE;
    box.hidden=false;document.body.classList.add('welcome-open');
    try{localStorage.setItem('hritey.welcome.shown',realTodayKey);}catch(e){}
    function close(){box.hidden=true;document.body.classList.remove('welcome-open');}
    $('welcome-go').onclick=function(){close();showView('view-bread');};
    box.onclick=function(ev){if(ev.target===box)close();};
    setTimeout(function(){try{$('welcome-go').focus();}catch(e){}},50);
  }

  loadDays()
    .then(function(data){
      streak.setDays(data.days||{});
      var key=pickDay(data.days||{},todayKey);
      if(!key)throw new Error('no days');
      safe('day',function(){renderDay(data,key);});
      safe('family',function(){renderFamily(data);});
      safe('welcome',function(){maybeWelcome();});
      // A tapped day (Catch up / Read, or any explicit ?date= for another day)
      // opens in the Daily Bread view and stays there — not back on Home.
      if(window.location.hash==='#bread'||(requestedDate&&key!==realTodayKey))showView('view-bread');
    })
    .catch(function(){
      // Never leave the lists blank: say what happened, in place, with a retry.
      var hv=$('home-verses');if(hv){hv.innerHTML='';hv.appendChild(el('li','loading',"Today's bread could not be loaded. Please check your connection and refresh."));}
      $('header-theme').textContent="Today's Bread";
      var retry=el('p','loading','Could not load. ');
      var link=el('a',null,'Tap to retry');link.href='./';retry.appendChild(link);
      var wl=$('week-folders');if(wl){wl.textContent='';wl.appendChild(retry);}
      var vs=$('verses');vs.textContent='';var li2=el('li','verse');li2.appendChild(el('p',null,'Verses could not be loaded.'));vs.appendChild(li2);
      var ep=$('episodes');ep.textContent='';var li3=el('li');li3.appendChild(el('p',null,'Episodes could not be loaded.'));ep.appendChild(li3);
    });

  bindYouTubeLink($('family-channel'));
  var footerYt=document.querySelector('.social-row a[href*="youtube"]');
  bindYouTubeLink(footerYt);

  // ---- Auto-update ----------------------------------------------------------
  // On open and whenever the app comes back on screen: ask the service worker
  // to update and compare version.json with APP_VERSION. A new version reloads
  // the app by itself (with ?v= so no cached page is reused), but never in the
  // middle of the quiz, a video, Listen, or the share card; then it waits for
  // the next return to the screen. One automatic try per version, so no loops.
  // A new calendar day also refreshes so Today's Bread is never yesterday's.
  (function autoUpdate(){
    var lastCheck=0,pending=null;
    function busy(){
      var qb=$('quiz-body'),sc=$('share-card'),wl=$('welcome');
      return !!((qb&&qb.childNodes.length)||(sc&&!sc.hidden)||document.querySelector('.video-wrap.playing,.ep-media.playing')||
        document.querySelector('.listen.on')||(wl&&!wl.hidden)||document.querySelector('.safe-mode'));
    }
    function go(ver){
      if(busy()){pending=ver;return;}
      try{localStorage.setItem('hritey.update.tried',ver);}catch(e){}
      try{var u=new URL(location.href);u.searchParams.set('v',ver);location.replace(u.toString());}catch(e){location.reload();}
    }
    function check(force){
      var now=Date.now();if(!force&&now-lastCheck<60000)return;lastCheck=now;
      try{if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration)navigator.serviceWorker.getRegistration()
        .then(function(r){if(r&&r.update)return r.update();}).catch(function(){});}catch(e){}
      fetch('version.json?t='+now,{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(v){
        if(!v||!v.version||v.version===APP_VERSION)return;
        var tried=null;try{tried=localStorage.getItem('hritey.update.tried');}catch(e){}
        if(tried===v.version)return;
        go(v.version);
      }).catch(function(){});
    }
    document.addEventListener('visibilitychange',function(){
      if(document.visibilityState!=='visible')return;
      if(!requestedDate&&isoDate(new Date())!==realTodayKey&&!busy()){location.reload();return;}
      if(pending&&!busy()){go(pending);return;}
      check();
    });
    window.addEventListener('pageshow',function(e){if(e&&e.persisted)check(true);});
    setTimeout(function(){check(true);},1200);
    window.HRITEY_UPDATE={check:check,version:APP_VERSION};
  })();

  // ---- PWA: service worker (offline shell) + iOS hint -----------------------
  if('serviceWorker' in navigator){
    window.addEventListener('load',function(){
      navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(function(){});
    });
  }
  // Reached the end without throwing: tell the crash guard the app started.
  if(window.HriteyGuard)window.HriteyGuard.ready();
})();
