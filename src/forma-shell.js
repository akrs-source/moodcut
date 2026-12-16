import './forma-shell.css';

const app = document.querySelector('#app');
const main = app?.querySelector('main');
if (app && main) {
  const initialHome = main.innerHTML;
  const tg = window.Telegram?.WebApp;
  const profileAvatar = app.querySelector('.avatar');
  const telegramUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
  const avatarLetter = String(telegramUser?.username || telegramUser?.first_name || 'F').trim().charAt(0).toLocaleUpperCase('ru-RU');
  if (profileAvatar) profileAvatar.textContent = avatarLetter || 'F';
  tg?.ready?.();
  tg?.expand?.();
  const initData = tg?.initData || '';
  // Telegram ID is used only to separate browser storage; server authorization still verifies initData.
  const storageUserId = String(tg?.initDataUnsafe?.user?.id || 'guest').replace(/[^0-9a-z_-]/gi, '');
  const storagePrefix = 'forma:v2:' + (storageUserId || 'guest') + ':';
  const storage = {
    getItem(key) { try { return localStorage.getItem(storagePrefix + key); } catch { return null; } },
    setItem(key, value) { try { localStorage.setItem(storagePrefix + key, value); } catch { /* storage unavailable */ } },
    removeItem(key) { try { localStorage.removeItem(storagePrefix + key); } catch { /* storage unavailable */ } }
  };
  const readJSON = (key, fallback) => {
    try { const value = storage.getItem(key); return value == null ? fallback : JSON.parse(value); }
    catch { return fallback; }
  };
  const api = async (action, payload = {}) => {
    if (!initData) return null;
    const response = await fetch('https://tidrkegmipucdcoqdxvd.supabase.co/functions/v1/forma-api', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'apikey': 'sb_publishable_j5lH2msrU2kpLBLk0mg4OA_9hXr-l_t' },
      body: JSON.stringify({ initData, action, payload })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Ошибка синхронизации');
    return result;
  };
  const mealTypeToDb = value => ({'Завтрак':'breakfast','Обед':'lunch','Перекус':'snack','Ужин':'dinner','Десерт':'other'}[value] || 'other');
  const mealTypeFromDb = value => ({breakfast:'Завтрак',lunch:'Обед',snack:'Перекус',dinner:'Ужин',other:'Десерт'}[value] || 'Десерт');
  const state = { tab: 'home', meals: readJSON('forma-meals', []).map((m,i)=>({...m,id:m.id||'local-existing-'+i})), weight: storage.getItem('forma-weight') || '', chat: [], supportMessages: [], profile: null, subscription: null, isAdmin: false, goals: readJSON('forma-goals', null), preferences: readJSON('forma-preferences', null), weights: readJSON('forma-weights', []), measurements: readJSON('forma-measurements', []), editingWeightId: null, editingMeasurementId: null, plans: readJSON('forma-plans', []), shopping: readJSON('forma-shopping', []), recipes: readJSON('forma-recipes', []), foodSearchResults: [], planDate: '', diaryDate: localDate(new Date()), planMonth: localDate(new Date()).slice(0,7) };
  let supportPoll = null;
  let targets = { kcal: 1850, protein: 120, fat: 65, carbs: 205 };
  const applyGoals = g => { if(g?.daily_kcal) targets = { kcal:Number(g.daily_kcal), protein:Number(g.protein_g||0), fat:Number(g.fat_g||0), carbs:Number(g.carbs_g||0) }; };
  const calculateTargets = g => {
    const age=Number(g.age), height=Number(g.height_cm), weight=Number(g.current_weight_kg);
    const activity={sedentary:1.2,light:1.375,moderate:1.55,high:1.725,athlete:1.9}[g.activity_level]||1.2;
    const sexAdj=g.sex==='male'?5:g.sex==='female'?-161:-78;
    const bmr=10*weight+6.25*height-5*age+sexAdj;
    const factor={lose:.85,gain:1.1,maintain:1,recomposition:.95,healthier:1}[g.goal_type]||1;
    const kcal=Math.round(Math.max(1200,Math.min(6000,bmr*activity*factor))/50)*50;
    // Распределяем калории между всеми макронутриентами, а не отдаём
    // весь прирост калорий углеводам. Для белка сохраняем минимум 1.4 г/кг
    // (при снижении веса ориентируемся на реалистичный целевой вес).
    const targetWeight=Number(g.target_weight_kg);
    const proteinWeight=(g.goal_type==='lose'&&targetWeight>0&&targetWeight<weight)?targetWeight:weight;
    const protein=Math.round(Math.max(proteinWeight*1.4,kcal*0.25/4));
    const fat=Math.round(kcal*0.30/9);
    const carbs=Math.max(0,Math.round((kcal-protein*4-fat*9)/4));
    return {daily_kcal:kcal,protein_g:protein,fat_g:fat,carbs_g:carbs};
  };
  applyGoals(state.goals);
  const fmt = n => Math.round(n).toLocaleString('ru-RU');
  const hasPro = () => state.isAdmin || (state.subscription?.active === true && ['pro','pro_support'].includes(state.subscription?.plan_code));
  const hasSupportPlan = () => state.isAdmin || (hasPro() && state.subscription?.plan_code === 'pro_support');
  const entryDate = m => m.eaten_at ? localDate(m.eaten_at) : (m.date || localDate(new Date()));
  const diaryMeals = () => state.meals.filter(m => entryDate(m) === state.diaryDate);
  const todayMeals = () => state.meals.filter(m => entryDate(m) === localDate(new Date()));
  const totals = (items=state.meals) => items.reduce((a,m) => ({kcal:a.kcal+Number(m.kcal||0),p:a.p+Number(m.p||0),f:a.f+Number(m.f||0),c:a.c+Number(m.c||0)}),{kcal:0,p:0,f:0,c:0});
  const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nav = [...app.querySelectorAll('.nav-item')];
  const navIcons = {
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.5 12 3.8l8.5 6.7"/><path d="M5.5 9.5v10h13v-10M9.5 19.5v-6h5v6"/></svg>',
    diary: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v15H4z"/><path d="M8 3.5v4M16 3.5v4M8 11h8M8 15h5"/></svg>',
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    body: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5V14M10 19.5V9M16 19.5V4.5M22 19.5H2"/></svg>',
    profile: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20c.8-3.5 3.4-5.5 7.5-5.5s6.7 2 7.5 5.5"/></svg>'
  };
  const navLabels = {home:'Дневник',diary:'Питание',menu:'План',recipes:'Рецепты',body:'Прогресс',profile:'Профиль'};
  nav.forEach(b=>{const key=b.dataset.tab;if(navIcons[key])b.innerHTML='<span class="nav-icon">'+navIcons[key]+'</span><small>'+navLabels[key]+'</small>';});
  const mealsHTML = () => diaryMeals().length ? diaryMeals().map(m=>`<article class="forma-food-row">${m.image_url?`<div class="forma-food-icon forma-food-photo"><img src="${esc(m.image_url)}" alt="${esc(m.name)}" style="width:100%;height:100%;object-fit:cover;border-radius:inherit"></div>` :'<div class="forma-food-icon" aria-label="Фото не добавлено">🍽</div>'}<div class="forma-food-main"><b>${esc(m.name)}</b><span>${esc(m.type)} · ${m.grams} г · ${fmt(m.kcal)} ккал</span><small>Б ${m.p} г · Ж ${m.f} г · У ${m.c} г</small></div><button class="forma-remove" data-remove="${esc(String(m.id || ''))}" aria-label="Удалить">×</button></article>`).join('') : '<div class="forma-empty"><span>＋</span><b>Дневник пока пуст</b><p>Добавь первый продукт или блюдо — показатели обновятся автоматически.</p></div>';
  const timeGreeting = () => { const hour = new Date().getHours(); return hour >= 5 && hour < 12 ? 'Доброе утро' : hour >= 12 && hour < 17 ? 'Добрый день' : hour >= 17 && hour < 23 ? 'Добрый вечер' : 'Доброй ночи'; };
  function home() {
    const t=totals(todayMeals()), pct=Math.min(100,targets.kcal?t.kcal/targets.kcal*100:0);
    const rawName=(tg?.initDataUnsafe?.user?.first_name || state.profile?.first_name || '').trim();
    const firstName=rawName ? ',<br>'+esc(rawName) : '';
    const today=todayMeals(), mealOrder=['Завтрак','Обед','Перекус','Ужин','Десерт'];
    const todayKey=localDate(new Date());
    const todayPlan=(state.plans||[]).filter(p=>String(p.plan_date||p.date||'').slice(0,10)===todayKey);
    const mealCards=today.length?mealOrder.map(type=>{const item=today.find(m=>m.type===type);if(!item)return '';return '<article class="forma-meal-glass"><div class="forma-meal-thumb" role="img" aria-label="Приём пищи" '+(item.image_url?'style="background-image:url(\''+esc(item.image_url)+'\')"':'')+'></div><div class="forma-meal-copy"><span>'+type+'</span><b>'+esc(item.name)+'</b><small>'+fmt(item.kcal)+' ккал · '+fmt(item.grams)+' г</small></div><span class="forma-meal-check">✓</span></article>';}).join(''):'<div class="forma-meal-empty">Здесь будут собираться твои записи за день. Начни с любого приёма пищи.</div>';
    const focusTitle=today.length?'Продолжай в своём темпе':'Добавь первый приём пищи';
    const focusText=today.length?'Записывай то, что ешь, чтобы видеть общую картину дня.':'Не нужно заполнять всё сразу. Выбери продукт или готовое блюдо.';
    const focusAction=today.length?'Открыть дневник':'Добавить еду';
    const focusTarget=today.length?'diary':'add-product';
    const planTitle=todayPlan.length?'План на сегодня готов':'Планируешь заранее?';
    const planText=todayPlan.length?todayPlan.length+' '+(todayPlan.length===1?'блюдо добавлено':todayPlan.length<5?'блюда добавлено':'блюд добавлено')+' в твой план':'Собери удобный план питания на день — без спешки.';
    const weekDays=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const key=localDate(d);const count=state.meals.filter(m=>entryDate(m)===key).length;return {key,label:['ВС','ПН','ВТ','СР','ЧТ','ПТ','СБ'][d.getDay()],day:d.getDate(),count,isToday:i===6};});
    const activeDays=weekDays.filter(d=>d.count>0).length;
    const plannedPreview=todayPlan.slice(0,3).map(p=>'<div class="forma-home-plan-row"><span>'+esc(mealLabel(p.meal_type))+'</span><b>'+esc(p.title)+'</b><small>'+fmt(p.kcal||0)+' ккал</small></div>').join('');
    const dayProgress=Math.min(100,Math.round(pct));
    return '<section class="forma-greeting forma-editorial-hero"><div class="forma-greeting-copy"><p class="forma-brand-kicker">FORMA · ТВОЁ ПРОСТРАНСТВО</p><h1>'+timeGreeting()+firstName+'</h1><p class="forma-home-subtitle">Питание, которое подстраивается под твою жизнь.</p></div><span class="forma-date">'+new Date().toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'})+'</span></section>' +
    '<section class="forma-card forma-glass-energy"><div class="forma-energy-ring" style="--pct:'+pct+'%"><div><b>'+fmt(t.kcal)+'</b><span>'+(targets.kcal?'из '+fmt(targets.kcal)+' ккал':'ккал сегодня')+'</span></div></div><div class="forma-glass-macros"><div><b>'+fmt(t.p)+(targets.protein?' / '+fmt(targets.protein):'')+' г</b><span>Белки</span></div><div><b>'+fmt(t.f)+(targets.fat?' / '+fmt(targets.fat):'')+' г</b><span>Жиры</span></div><div><b>'+fmt(t.c)+(targets.carbs?' / '+fmt(targets.carbs):'')+' г</b><span>Углеводы</span></div></div><button class="forma-energy-open" data-action="diary" aria-label="Открыть дневник">→</button></section>' +
    '<section class="forma-home-focus"><div><p class="eyebrow">ТВОЙ СЛЕДУЮЩИЙ ШАГ</p><h2>'+focusTitle+'</h2><p>'+focusText+'</p></div><button data-action="'+focusTarget+'">'+focusAction+' <span>→</span></button></section>' +
    '<section class="forma-editorial-meals"><div class="forma-section-head"><div><p class="eyebrow">ТВОЙ ДЕНЬ</p><h2>Приёмы пищи</h2></div><button class="forma-link" data-action="diary">Все ›</button></div><div class="forma-meal-stack">'+mealCards+'</div></section>' +
    '<section class="forma-home-week"><div class="forma-section-head"><div><p class="eyebrow">ТВОЙ РИТМ</p><h2>Эта неделя</h2></div><span class="forma-week-count">'+activeDays+'/7 дней</span></div><div class="forma-week-dots">'+weekDays.map(d=>'<div class="forma-week-day '+(d.count?'is-active ':'')+(d.isToday?'is-today':'')+'"><span>'+d.label+'</span><i>'+(d.count?'✓':d.day)+'</i></div>').join('')+'</div><p>'+ (activeDays?('Ты уже вёл дневник '+activeDays+' '+(activeDays===1?'день':'дня')+' за последние 7 дней. Каждый день — просто новая возможность.'): 'Начни с одной записи. Регулярность складывается постепенно.')+'</p></section>' +
    '<section class="forma-home-plan"><div class="forma-section-head"><div><p class="eyebrow">БЕЗ СУЕТЫ</p><h2>План на сегодня</h2></div><button class="forma-link" data-action="weekly-plan">Открыть ›</button></div>'+(plannedPreview||'<div class="forma-home-plan-empty">Пока ничего не запланировано. Можно добавить блюда заранее — или просто решить по ходу дня.</div>')+'</section>' +
    '<button class="forma-weekly-link" data-action="weekly-plan"><span><b>'+planTitle+'</b><small>'+planText+'</small></span><span>↗</span></button>';
  }
  function diary() {
    const dayMeals=diaryMeals(),t=totals(dayMeals),selectedDate=new Date(state.diaryDate+'T12:00:00'),today=localDate(new Date()),dayTitle=state.diaryDate===today?'Сегодня':selectedDate.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
    const shiftDate=delta=>{const d=new Date(state.diaryDate+'T12:00:00');d.setDate(d.getDate()+delta);return localDate(d);};
    return `<section class="forma-page-intro"><p class="eyebrow">ТВОЁ ПИТАНИЕ</p><h1>Дневник</h1><p class="muted">Подробно, но без лишней сложности.</p></section>
    <section class="forma-card forma-diary-date"><button type="button" data-diary-shift="-1" aria-label="Предыдущий день">‹</button><label><span>ВЫБРАННЫЙ ДЕНЬ</span><input id="forma-diary-date" type="date" value="${state.diaryDate}" max="${today}"></label><button type="button" data-diary-shift="1" ${state.diaryDate>=today?'disabled':''} aria-label="Следующий день">›</button></section>
    <section class="forma-card forma-diary-summary"><div><span>Съедено · ${dayTitle}</span><b>${fmt(t.kcal)} <small>из ${fmt(targets.kcal)} ккал</small></b><span class="forma-diary-remaining">Осталось ${fmt(Math.max(0,targets.kcal-t.kcal))} ккал</span></div><div class="forma-summary-macros"><span>Б <b>${fmt(t.p)} / ${fmt(targets.protein)} г</b></span><span>Ж <b>${fmt(t.f)} / ${fmt(targets.fat)} г</b></span><span>У <b>${fmt(t.c)} / ${fmt(targets.carbs)} г</b></span></div></section>
    <div class="forma-section-head"><div><p class="eyebrow">ЗАПИСИ</p><h2>${dayTitle}</h2></div><span class="forma-tag">${dayMeals.length} записей</span></div>
    <section class="forma-card forma-food-list">${mealsHTML()}</section>
    <div class="forma-add-methods"><button data-action="add-product"><span>＋</span><b>Добавить продукт</b><small>Найти и указать граммовку</small></button><button data-action="add-product"><span>▧</span><b>Добавить блюдо</b><small>Состав и ингредиенты</small></button><button data-action="photo"><span>◎</span><b>По фото</b><small>Распознавание — позже</small></button><button data-action="barcode"><span>▥</span><b>По штрихкоду</b><small>Сканирование — позже</small></button></div>`;
  }
  function localDate(d) { const x=new Date(d); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); }
  const mealLabel = v => ({breakfast:'Завтрак',lunch:'Обед',snack:'Перекус',dinner:'Ужин',other:'Десерт'}[v]||'Приём пищи');
  function plan() {
    const today=localDate(new Date());
    if(!state.planDate)state.planDate=today;
    if(!state.planMonth)state.planMonth=state.planDate.slice(0,7);
    const [year,month]=state.planMonth.split('-').map(Number);
    const first=new Date(year,month-1,1),offset=(first.getDay()+6)%7,daysInMonth=new Date(year,month,0).getDate();
    const monthTitle=first.toLocaleDateString('ru-RU',{month:'long',year:'numeric'});
    const monthDays=Array.from({length:Math.ceil((offset+daysInMonth)/7)*7},(_,i)=>{
      const n=i-offset+1;
      if(n<1||n>daysInMonth)return null;
      const d=new Date(year,month-1,n),date=localDate(d),count=state.plans.filter(p=>p.plan_date===date).length;
      return {date,day:n,count,isToday:date===today,isSelected:date===state.planDate};
    });
    const chosen=state.plans.filter(p=>p.plan_date===state.planDate);
    const selected=new Date(state.planDate+'T12:00:00');
    const selectedLabel=selected.toLocaleDateString('ru-RU',{day:'numeric',month:'long',weekday:'long'});
    const mealOrder=['breakfast','lunch','snack','dinner','other'];
    const mealTitle={breakfast:'Завтрак',lunch:'Обед',snack:'Перекус',dinner:'Ужин',other:'Другое'};
    const grouped=mealOrder.map(type=>({type,items:chosen.filter(p=>p.meal_type===type)})).filter(g=>g.items.length);
    const total=chosen.reduce((a,p)=>a+Number(p.kcal||0),0);
    const shiftMonth=delta=>{
      const d=new Date(year,month-1+delta,1);
      state.planMonth=localDate(d).slice(0,7);
      const targetDay=Math.min(Number(state.planDate.slice(8,10))||1,new Date(d.getFullYear(),d.getMonth()+1,0).getDate());
      state.planDate=localDate(new Date(d.getFullYear(),d.getMonth(),targetDay));
    };
    return `<section class="forma-page-intro"><p class="eyebrow">ТВОЯ СИСТЕМА ПИТАНИЯ</p><h1>План питания</h1><p class="muted">Планируй меню на каждый день и держи всё под рукой.</p></section>
    <section class="forma-card forma-calendar-card">
      <div class="forma-calendar-top"><div><p class="eyebrow">КАЛЕНДАРЬ ПИТАНИЯ</p><h2>${monthTitle.charAt(0).toUpperCase()+monthTitle.slice(1)}</h2></div><div class="forma-calendar-arrows"><button type="button" data-plan-month="-1" aria-label="Предыдущий месяц">‹</button><button type="button" data-plan-month="1" aria-label="Следующий месяц">›</button></div></div>
      <div class="forma-calendar-weekdays">${['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'].map(d=>'<span>'+d+'</span>').join('')}</div>
      <div class="forma-month-grid">${monthDays.map(d=>d?`<button type="button" class="forma-calendar-day ${d.isSelected?'is-selected':''} ${d.isToday?'is-today':''} ${d.count?'has-plan':''}" data-plan-date="${d.date}"><span>${d.day}</span>${d.count?'<i aria-label="Есть запланированные приёмы"></i>':'<i class="is-empty"></i>'}</button>`:'<span class="forma-calendar-blank"></span>').join('')}</div>
      <div class="forma-calendar-legend"><span><i></i> Есть план</span><span><i class="today-dot"></i> Сегодня</span></div>
    </section>
    <section class="forma-card forma-selected-day">
      <div class="forma-selected-heading"><div><p class="eyebrow">ВЫБРАННЫЙ ДЕНЬ</p><h2>${selectedLabel}</h2><p>${chosen.length?chosen.length+' '+(chosen.length===1?'приём пищи':chosen.length<5?'приёма пищи':'приёмов пищи')+' запланировано':'Пока нет запланированных блюд'}</p></div><button class="forma-primary" data-action="add-plan">＋ Добавить</button></div>
      ${chosen.length?'<div class="forma-day-total"><span>Всего запланировано</span><b>'+fmt(total)+' ккал</b></div>'+grouped.map(g=>'<div class="forma-plan-group"><div class="forma-plan-group-title">'+mealTitle[g.type]+'</div>'+g.items.map(p=>'<article class="forma-plan-entry"><div><b>'+esc(p.title)+'</b>'+(p.description?'<p>'+esc(p.description)+'</p>':'')+'<span>'+fmt(p.kcal||0)+' ккал · Б '+fmt(p.protein_g||0)+' · Ж '+fmt(p.fat_g||0)+' · У '+fmt(p.carbs_g||0)+'</span></div><button data-plan-remove="'+esc(p.id)+'" aria-label="Удалить блюдо">×</button></article>').join('')+'</div>').join(''):'<div class="forma-calendar-empty"><span>＋</span><b>День пока свободен</b><p>Добавь завтрак, обед, перекус или ужин — и они появятся здесь.</p><button class="forma-secondary" data-action="add-plan">Добавить первый приём пищи</button></div>'}
    </section>
    <section class="forma-card forma-plan-tools"><button data-action="recipes">Книга рецептов <span>↗</span></button><button data-action="shopping">Список покупок <span>↗</span></button></section>`;
  }
  // Встроенные демо-рецепты отключены: каталог наполняется только рецептами администратора.
  const defaultRecipeCatalog = [];
  let recipeCatalog = [];
  let recipeFilter = 'Все', recipeSearch = '', activeRecipeId = null, recipeListReturnState = null;
  const favoriteRecipes = new Set(readJSON('forma-recipe-favorites', []));
  function recipeCardHTML(r) {
    const p=Number(r.p??r.protein_g??0),f=Number(r.f??r.fat_g??0),c=Number(r.c??r.carbs_g??0);
    return `<article class="forma-cook-card" data-recipe-open="${r.id}" role="button" tabindex="0" aria-label="Открыть рецепт ${esc(r.title)}">
      <div class="forma-cook-photo" style="background-image:linear-gradient(180deg,rgba(0,0,0,.02),rgba(0,0,0,.12)),url('${String(r.image||r.image_url||'').replace(/'/g,'%27')}')">
        <button class="forma-cook-fav ${favoriteRecipes.has(r.id)?'is-favorite':''}" data-recipe-fav="${r.id}" aria-label="В избранное">${favoriteRecipes.has(r.id)?'♥':'♡'}</button>
      </div>
      <div class="forma-cook-info"><span>${esc(r.category||'РЕЦЕПТ')} · ${esc(r.time||r.prep_time||'')}</span><h2>${esc(r.title||r.name||r.recipe_name||"Без названия")}</h2><b>${r.kcal||0} ккал</b><small>Б ${p} · Ж ${f} · У ${c}</small>${r.is_premium?'<em class="forma-tag">PREMIUM</em>':''}</div>
    </article>`;
  }
  function recipesPage(restore=false) {
    app.classList.add('is-recipes');
    if(!restore){recipeFilter='Все';recipeSearch='';}
    main.innerHTML=`<section class="forma-recipes-hero"><div class="forma-recipes-brand"><span>FORMA</span><button type="button" aria-label="Избранное" data-recipe-favorites-top>♡</button></div><p class="eyebrow">ТВОЯ КОЛЛЕКЦИЯ ВКУСА</p><h1>Рецепты</h1><p>Вкусно. Полезно. Для твоей цели.</p></section>
    ${state.isAdmin?`<button class="forma-primary" id="forma-catalog-manage" style="margin:12px 0">Управлять каталогом <span>→</span></button>`:''}
    <label class="forma-recipe-search"><span>⌕</span><input id="forma-recipe-search" type="search" placeholder="Найти блюдо или ингредиент..." autocomplete="off"><button type="button" id="forma-recipe-clear" aria-label="Очистить поиск">×</button></label>
    <div class="forma-recipe-filters" role="tablist" aria-label="Категории рецептов">${['Все','Завтраки','Обеды','Ужины','Десерты','Перекусы','Соусы и заправки'].map((x,i)=>`<button type="button" role="tab" aria-selected="${i===0}" class="${i===0?'active':''}" data-recipe-filter="${x}">${x}</button>`).join('')}</div>
    <div class="forma-recipe-results-head"><span id="forma-recipe-count">${recipeCatalog.length} рецептов</span><span>ПОДБРАНО ДЛЯ ТЕБЯ</span></div>
    <div class="forma-cook-grid" id="forma-cook-grid">${recipeCatalog.map(recipeCardHTML).join('')}</div>
    <button type="button" class="forma-recipes-favorites" data-recipe-favorites><span class="forma-favorites-mark">♡</span><span><b>Избранное</b><small>Все рецепты, которые хочется сохранить</small></span><i>→</i></button>
    <p class="forma-footnote forma-recipe-note">КБЖУ указано ориентировочно на одну порцию.</p>`;;
    bindPage();
    const search=main.querySelector('#forma-recipe-search');
    if(restore&&recipeListReturnState){search.value=recipeListReturnState.search||'';recipeSearch=recipeListReturnState.search||'';recipeFilter=recipeListReturnState.filter||'Все';main.querySelectorAll('[data-recipe-filter]').forEach(x=>{const on=x.dataset.recipeFilter===recipeFilter;x.classList.toggle('active',on);x.setAttribute('aria-selected',String(on));});updateRecipeGrid();const restoreY=recipeListReturnState.scrollY||0;requestAnimationFrame(()=>window.scrollTo(0,restoreY));recipeListReturnState=null;}
    const manage=main.querySelector('#forma-catalog-manage');if(manage)manage.onclick=()=>catalogAdminPage();
    const favorites=()=>{recipeFilter=recipeFilter==='Избранное'?'Все':'Избранное';main.querySelectorAll('[data-recipe-filter]').forEach(x=>{const on=x.dataset.recipeFilter===recipeFilter;x.classList.toggle('active',on);x.setAttribute('aria-selected',String(on));});updateRecipeGrid();};
    main.querySelectorAll('[data-recipe-favorites],[data-recipe-favorites-top]').forEach(x=>x.addEventListener('click',favorites));
    search.addEventListener('input',()=>{recipeSearch=search.value.trim().toLocaleLowerCase('ru');updateRecipeGrid();});
    main.querySelector('#forma-recipe-clear').addEventListener('click',()=>{search.value='';recipeSearch='';updateRecipeGrid();search.focus();});
    main.querySelectorAll('[data-recipe-filter]').forEach(b=>b.addEventListener('click',()=>{recipeFilter=b.dataset.recipeFilter;main.querySelectorAll('[data-recipe-filter]').forEach(x=>{const on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-selected',String(on));});updateRecipeGrid();}));
    main.querySelector('#forma-cook-grid').addEventListener('click',e=>{
      const fav=e.target.closest('[data-recipe-fav]'); if(fav){e.stopPropagation();const id=fav.dataset.recipeFav;favoriteRecipes.has(id)?favoriteRecipes.delete(id):favoriteRecipes.add(id);storage.setItem('forma-recipe-favorites',JSON.stringify([...favoriteRecipes]));fav.classList.toggle('is-favorite',favoriteRecipes.has(id));fav.textContent=favoriteRecipes.has(id)?'♥':'♡';return;}
      const card=e.target.closest('[data-recipe-open]');if(card)recipeDetail(card.dataset.recipeOpen);
    });
    main.querySelector('#forma-cook-grid').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-recipe-open]')){e.preventDefault();recipeDetail(e.target.dataset.recipeOpen);}});
  }
  function updateRecipeGrid() {
    const grid=main.querySelector('#forma-cook-grid');if(!grid)return;
    const list=recipeCatalog.filter(r=>(recipeFilter==='Все'||(recipeFilter==='Избранное'?favoriteRecipes.has(r.id):r.category===recipeFilter))&&( !recipeSearch||[r.title,r.category,...r.ingredients.map(x=>Array.isArray(x)?x.join(' '):(x.name+' '+(x.amount||''))),...(r.flavors||[]).flatMap(v=>[v.name,...(v.ingredients||[]).map(x=>(x.name||'')+' '+(x.amount||''))])].join(' ').toLocaleLowerCase('ru').includes(recipeSearch)));
    grid.innerHTML=list.map(recipeCardHTML).join('')||'<div class="forma-recipe-no-results"><span>⌕</span><b>Ничего не нашлось</b><p>Попробуй другое название или ингредиент.</p></div>';
    const count=main.querySelector('#forma-recipe-count');if(count)count.textContent=list.length+' '+(list.length===1?'рецепт':list.length<5?'рецепта':'рецептов');
  }
  function recipeDetail(id) {
    const r=recipeCatalog.find(x=>String(x.id)===String(id));if(!r)return;activeRecipeId=id;
    if(!recipeListReturnState)recipeListReturnState={scrollY:window.scrollY||document.documentElement.scrollTop||0,search:recipeSearch,filter:recipeFilter};
    main.innerHTML=`<section class="forma-recipe-detail">
      <div class="forma-recipe-detail-hero" style="--recipe-image:url('${r.image}')"><button class="forma-recipe-back" id="forma-recipe-back" aria-label="Назад к рецептам">←</button><button class="forma-cook-fav detail-fav ${favoriteRecipes.has(r.id)?'is-favorite':''}" id="forma-detail-fav" aria-label="В избранное">${favoriteRecipes.has(r.id)?'♥':'♡'}</button></div>
      <div class="forma-recipe-detail-body"><p class="eyebrow">${r.category.toUpperCase()} · <span id="forma-recipe-time">${String(r.time||r.prep_time||'').toUpperCase()}</span></p><h1>${esc(r.title)}</h1>${Array.isArray(r.flavors)&&r.flavors.length?'<section class="forma-sauce-portion forma-flavor-switch"><label>Выбери вкус</label><div class="forma-flavor-options" id="forma-flavor-options"></div></section>':''}${r.light_version?'<section class="forma-sauce-portion"><label for="forma-recipe-variant">Вариант рецепта</label><select id="forma-recipe-variant" style="width:100%;padding:12px;border-radius:12px"><option value="original">Оригинал</option><option value="light">Лайт</option></select></section>':''}${r.category==='Соусы и заправки'?'<p class="forma-sauce-base-label">Пищевая ценность на 100 г</p>':''}<div class="forma-recipe-macros" id="forma-recipe-variant-macros"><div><b>${r.kcal}</b><span>Ккал</span></div><div><b>${r.p ?? r.protein_g ?? 0} г</b><span>Белки</span></div><div><b>${r.f ?? r.fat_g ?? 0} г</b><span>Жиры</span></div><div><b>${r.c ?? r.carbs_g ?? 0} г</b><span>Углеводы</span></div></div>${r.category==='Соусы и заправки'?'<section class="forma-sauce-portion"><label for="forma-sauce-grams">Сколько соуса добавили?</label><div class="forma-sauce-portion-input"><input id="forma-sauce-grams" type="number" min="0" max="500" step="1" value="30"><span>г</span></div><p class="forma-sauce-portion-hint">Укажи точный вес — КБЖУ пересчитается автоматически.</p><div id="forma-sauce-portion-macros" class="forma-sauce-portion-result"></div></section>':''}
      <section class="forma-recipe-section"><div class="forma-section-head"><div><p class="eyebrow">ПОДГОТОВЬ ЗАРАНЕЕ</p><h2>Ингредиенты</h2></div><span class="forma-tag" id="forma-recipe-ingredient-count">${r.ingredients.length} позиций</span></div><div class="forma-recipe-ingredients" id="forma-recipe-ingredients-list">${r.ingredients.map((x,i)=>{const name=Array.isArray(x)?x[0]:x.name,amount=Array.isArray(x)?x[1]:x.amount;return `<label><input type="checkbox" data-recipe-ingredient="${i}"><span>${esc(name)}</span><small>${esc(amount||'')}</small></label>`}).join('')}</div></section>
      <section class="forma-recipe-section"><p class="eyebrow">ПРОСТО И ПОШАГОВО</p><h2>Приготовление</h2><ol class="forma-recipe-steps" id="forma-recipe-steps">${(r.steps||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ol></section>
      ${r.category!=='Соусы и заправки'&&r.secret?'<aside class="forma-recipe-secret"><span class="eyebrow">СЕКРЕТ РЕЦЕПТА</span><p>'+esc(r.secret)+'</p></aside>':''}
      ${r.category!=='Соусы и заправки'&&r.error?'<aside class="forma-recipe-error"><span class="eyebrow">ОШИБКА</span><p>'+esc(r.error)+'</p></aside>':''}
      <aside class="forma-recipe-storage" id="forma-recipe-storage-box" style="display:${r.storage||r.light_version?.storage?'block':'none'}"><span class="eyebrow">ХРАНЕНИЕ</span><p id="forma-recipe-storage-text">${esc(r.storage||'')}</p></aside>
      <p class="forma-recipe-serving">Пищевая ценность рассчитана на одну порцию.</p></div>
      <div class="forma-recipe-bottom"><button class="forma-primary" id="forma-add-recipe-diary">Добавить в дневник за сегодня <span>→</span></button></div>
    </section>`;
    main.querySelector('#forma-recipe-back').onclick=()=>recipesPage(true);
    requestAnimationFrame(()=>window.scrollTo(0,0));
    main.querySelector('#forma-detail-fav').onclick=()=>{favoriteRecipes.has(r.id)?favoriteRecipes.delete(r.id):favoriteRecipes.add(r.id);storage.setItem('forma-recipe-favorites',JSON.stringify([...favoriteRecipes]));recipeDetail(r.id);};
    const recipeHero=main.querySelector('.forma-recipe-detail-hero');
    const isSauce=r.category==='Соусы и заправки';
    const flavors=!isSauce&&Array.isArray(r.flavors)?r.flavors.filter(x=>x&&x.name):[];
    let selectedFlavorIndex=0;
    const flavorData=()=>flavors[selectedFlavorIndex]||null;
    const flavorOptions=main.querySelector('#forma-flavor-options');
    const variantSelect=main.querySelector('#forma-recipe-variant');
    let selectedVariant='original';
    const variantData=()=>selectedVariant==='light'&&r.light_version?r.light_version:(flavorData()||r);
    const variantIngredients=()=>{
      const source=variantData().ingredients||r.ingredients||[];
      return source.flatMap(item=>{
        const name=Array.isArray(item)?String(item[0]||''):String(item?.name||'');
        const amount=Array.isArray(item)?String(item[1]||''):String(item?.amount||'');
        const lines=name.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
        if(lines.length>1)return lines.map(line=>{const p=line.split('|');if(p.length>1)return {name:p[0].trim(),amount:p.slice(1).join('|').trim()};const m=line.match(/^(.+?)\s*\(([^()]*)\)$/);return m?{name:m[1].trim(),amount:m[2].trim()}:{name:line,amount:''};});
        const parsed=[...name.matchAll(/([^()]+?)\s*\(([^()]*)\)/g)].map(m=>({name:m[1].trim(),amount:m[2].trim()})).filter(x=>x.name);
        return parsed.length>1?parsed:[{name,amount}];
      }).filter(x=>x.name);
    };
    const macrosBox=main.querySelector('#forma-recipe-variant-macros');
    const ingredientList=main.querySelector('#forma-recipe-ingredients-list');
    const renderVariant=()=>{
      const v=variantData();
      if(recipeHero){const variantImage=String(selectedVariant==='light'?(v.image_url||r.light_version?.image_url||r.image_url||r.image||''):(flavorData()?.image_url||r.image_url||r.image||'')).trim();if(variantImage){const safeImage=variantImage.replace(/\\/g,'%5C').replace(/"/g,'%22').replace(/'/g,'%27');recipeHero.style.backgroundImage=`linear-gradient(180deg,rgba(0,0,0,.08),rgba(243,235,228,0) 68%,#f3ebe4 100%),url("${safeImage}")`;}else{recipeHero.style.backgroundImage='';}}
      if(macrosBox)macrosBox.innerHTML=`<div><b>${Number(v.kcal||0)}</b><span>Ккал</span></div><div><b>${Number(v.protein_g??v.p??0)} г</b><span>Белки</span></div><div><b>${Number(v.fat_g??v.f??0)} г</b><span>Жиры</span></div><div><b>${Number(v.carbs_g??v.c??0)} г</b><span>Углеводы</span></div>`;
      const storageText=String(selectedVariant==='light'?(v.storage||''):(r.storage||''));const storageBox=main.querySelector('#forma-recipe-storage-box');const storageContent=main.querySelector('#forma-recipe-storage-text');if(storageBox){storageBox.style.display=storageText?'block':'none';if(storageContent)storageContent.textContent=storageText;}
      const timeText=String(selectedVariant==='light'?(v.prep_time||''):(v.prep_time||r.prep_time||r.time||'')).toUpperCase();const timeNode=main.querySelector('#forma-recipe-time');if(timeNode)timeNode.textContent=timeText;
      const steps=(selectedVariant==='light'||flavorData())?(Array.isArray(v.steps)?v.steps:(r.steps||[])):(r.steps||[]);const stepsNode=main.querySelector('#forma-recipe-steps');if(stepsNode)stepsNode.innerHTML=steps.map(x=>`<li>${esc(x)}</li>`).join('');
      const items=variantIngredients();
      if(ingredientList)ingredientList.innerHTML=items.map((x,i)=>{const name=Array.isArray(x)?x[0]:x.name,amount=Array.isArray(x)?x[1]:x.amount;return `<label><input type="checkbox" data-recipe-ingredient="${i}"><span>${esc(name)}</span><small>${esc(amount||'')}</small></label>`;}).join('');
      const count=main.querySelector('#forma-recipe-ingredient-count');if(count)count.textContent=items.length+' позиций';
      if(flavorOptions)flavorOptions.querySelectorAll('[data-flavor-index]').forEach(btn=>{const active=Number(btn.dataset.flavorIndex)===selectedFlavorIndex;btn.classList.toggle('is-active',active);btn.setAttribute('aria-pressed',String(active));});
      updateSaucePortion();
    };
    if(flavorOptions){flavorOptions.innerHTML=flavors.map((v,i)=>`<button type="button" class="forma-flavor-option ${i===0?'is-active':''}" data-flavor-index="${i}" aria-pressed="${i===0}">${esc(v.name)}</button>`).join('');flavorOptions.addEventListener('click',e=>{const btn=e.target.closest('[data-flavor-index]');if(!btn)return;selectedFlavorIndex=Number(btn.dataset.flavorIndex)||0;renderVariant();});}
    variantSelect?.addEventListener('change',()=>{selectedVariant=variantSelect.value;renderVariant();});
    const sauceGramsInput=main.querySelector('#forma-sauce-grams');
    const saucePortionMacros=main.querySelector('#forma-sauce-portion-macros');
    const getSauceGrams=()=>Math.min(500,Math.max(0,Number(sauceGramsInput?.value)||0));
    const updateSaucePortion=()=>{if(!isSauce||!saucePortionMacros)return;const v=variantData(),factor=getSauceGrams()/100;const kcal=(Number(v.kcal)||0)*factor,p=(Number(v.p??v.protein_g)||0)*factor,f=(Number(v.f??v.fat_g)||0)*factor,c=(Number(v.c??v.carbs_g)||0)*factor;saucePortionMacros.innerHTML=`<span>Для ${getSauceGrams()} г:</span><strong>${kcal.toFixed(1)} ккал</strong><small>Б ${p.toFixed(1)} г · Ж ${f.toFixed(1)} г · У ${c.toFixed(1)} г</small>`;};
    if(sauceGramsInput){sauceGramsInput.addEventListener('input',updateSaucePortion);updateSaucePortion();}
    main.querySelector('#forma-add-recipe-diary').onclick=async()=>{
      const isSauce=r.category==='Соусы и заправки';const type=isSauce?'Перекус':r.category==='Завтраки'?'Завтрак':r.category==='Ужины'?'Ужин':r.category==='Перекусы'?'Перекус':r.category==='Десерты'?'Десерт':'Обед';
      const photo=String((selectedVariant==='light'?r.light_version?.image_url:flavorData()?.image_url)||r.image_url||r.image||r.photo_url||'').trim();
      const v=variantData();const grams=isSauce?getSauceGrams():250;const factor=isSauce?grams/100:1;const item={name:r.title+(selectedVariant==='light'?' · Лайт':flavorData()?.name?' · '+flavorData().name:''),type,grams,kcal:Number(v.kcal||0)*factor,p:Number(v.p??v.protein_g??0)*factor,f:Number(v.f??v.fat_g??0)*factor,c:Number(v.c??v.carbs_g??0)*factor,image_url:photo.startsWith('https://')?photo:null,eaten_at:new Date().toISOString(),date:localDate(new Date())};
      const button=main.querySelector('#forma-add-recipe-diary');if(button)button.disabled=true;
      try{
        const saved=await api('save_entry',{food_name:item.name,meal_type:mealTypeToDb(type),grams:item.grams,kcal:item.kcal,protein_g:item.p,fat_g:item.f,carbs_g:item.c,weight_state:'cooked',source:'recipe',image_url:item.image_url,eaten_at:item.eaten_at});
        if(saved?.entry){item.id=saved.entry.id;item.image_url=saved.entry.image_url||item.image_url;}
        else item.id='local-'+Date.now();
      }catch(e){item.id='local-'+Date.now();toast('Не удалось синхронизировать запись. Она сохранится на этом устройстве.');}
      state.meals.push(item);storage.setItem('forma-meals',JSON.stringify(state.meals));
      toast('Добавлено в дневник');render('diary');
    };
  }

  function catalogAdminPage(){
    const list=Array.isArray(state.catalogRecipes)?state.catalogRecipes:[];
    const ordered=[...list].sort((a,b)=>new Date(b.updated_at||b.created_at||0)-new Date(a.updated_at||a.created_at||0));
    let expanded=false, query='';
    main.innerHTML=`<section class="forma-page-intro"><button class="forma-back" id="forma-catalog-back">← Рецепты</button><p class="eyebrow">FORMA · ADMIN</p><h1>Каталог рецептов</h1><p class="muted">Управление общими рецептами.</p></section>
    <button class="forma-primary" id="forma-catalog-new">＋ Добавить рецепт</button>
    <label class="forma-catalog-search"><span>БЫСТРЫЙ ПОИСК</span><input id="forma-catalog-search" type="search" placeholder="Название или категория…"></label>
    <div id="forma-catalog-list"></div>`;
    const listHost=main.querySelector('#forma-catalog-list');
    const renderList=()=>{
      const q=query.trim().toLocaleLowerCase('ru-RU');
      const filtered=ordered.filter(r=>!q||String(r.title||'').toLocaleLowerCase('ru-RU').includes(q)||String(r.category||'').toLocaleLowerCase('ru-RU').includes(q));
      const visible=(expanded||q)?filtered:filtered.slice(0,6);
      listHost.innerHTML=filtered.length?'<div class="forma-admin-recipe-grid">'+visible.map(r=>`<article class="forma-admin-recipe-tile"><div class="forma-admin-recipe-info"><h2>${esc(r.title)}</h2><div class="forma-admin-recipe-line"><span class="forma-admin-recipe-visibility ${r.is_published?'is-live':'is-hidden'}">${r.is_published?'В каталоге':'Скрыт'}</span></div><small>${esc(r.category)} · ${r.is_premium?'Premium':'Бесплатный'} · ${r.kcal} ккал${Array.isArray(r.flavors)&&r.flavors.length>1?' · '+r.flavors.length+' вкуса':''}</small></div><div class="forma-recipe-actions"><button data-catalog-edit="${r.id}">Изменить</button><button data-catalog-delete="${r.id}" aria-label="Удалить рецепт">×</button></div></article>`).join('')+'</div>':'<div class="forma-card"><p class="muted">'+(q?'Ничего не найдено. Попробуй другое название.':'Пока нет добавленных рецептов.')+'</p></div>';
      const toggle=listHost.querySelector('[data-catalog-expand]');
      if(filtered.length>6&&!q)listHost.insertAdjacentHTML('beforeend',`<button class="forma-catalog-expand" data-catalog-expand>${expanded?'Свернуть список':'Показать все рецепты · '+filtered.length}</button>`);
      listHost.querySelectorAll('[data-catalog-edit]').forEach(btn=>btn.onclick=()=>catalogEditor(ordered.find(x=>x.id===btn.dataset.catalogEdit)));
      listHost.querySelectorAll('[data-catalog-delete]').forEach(btn=>btn.onclick=async()=>{if(!confirm('Удалить рецепт из общего каталога?'))return;try{await api('delete_catalog_recipe',{id:btn.dataset.catalogDelete});state.catalogRecipes=state.catalogRecipes.filter(x=>x.id!==btn.dataset.catalogDelete);catalogAdminPage();toast('Рецепт удалён');}catch(e){toast('Не удалось удалить рецепт');}});
      listHost.querySelector('[data-catalog-expand]')?.addEventListener('click',()=>{expanded=!expanded;renderList();});
    };
    main.querySelector('#forma-catalog-back').onclick=()=>recipesPage();
    main.querySelector('#forma-catalog-new').onclick=()=>catalogEditor();
    main.querySelector('#forma-catalog-search').addEventListener('input',e=>{query=e.target.value;renderList();});
    renderList();
  }
  function catalogEditor(r={}){
    const savedFlavors=Array.isArray(r.flavors)?r.flavors:[];
    if(savedFlavors.length)r={...r,...savedFlavors[0]};
    const ing=(r.ingredients||[]).map(x=>Array.isArray(x)?x[0]+' | '+x[1]:x.name+' | '+(x.amount||'')).join('\n');
    const steps=(r.steps||[]).join('\n');
    let flavorRows=savedFlavors.slice(1).map(v=>({...v}));
    const flavorEditorHTML=(v,i)=>`<article data-flavor-card="${i}" class="forma-card" style="margin:10px 0;padding:14px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong>Вариант ${i+1}</strong><button type="button" data-remove-flavor="${i}" class="forma-secondary">Удалить</button></div>
      <label>Название вкуса<input data-flavor-field="name" maxlength="80" required value="${esc(v.name||'')}" placeholder="Например, Шоколадный"></label>
      <label>Фото вкуса<input data-flavor-photo type="file" accept="image/jpeg,image/png,image/webp"><small class="muted">JPG, PNG или WEBP, до 4 МБ</small><input data-flavor-field="image_url" type="url" value="${esc(v.image_url||'')}" placeholder="Ссылка появится после загрузки"><img data-flavor-preview src="${esc(v.image_url||'')}" alt="Фото вкуса" style="display:${v.image_url?'block':'none'};width:100%;max-height:160px;object-fit:cover;border-radius:12px;margin-top:8px"></label>
      <label>Время приготовления<input data-flavor-field="prep_time" maxlength="40" value="${esc(v.prep_time||r.prep_time||'20 минут')}"></label>
      <div class="forma-form-divider">КБЖУ на порцию</div><div class="forma-nutrient-grid">
        <label>Ккал<input data-flavor-field="kcal" type="number" min="0" step="0.1" value="${v.kcal??r.kcal??0}"></label>
        <label>Белки<input data-flavor-field="protein_g" type="number" min="0" step="0.1" value="${v.protein_g??r.protein_g??0}"></label>
        <label>Жиры<input data-flavor-field="fat_g" type="number" min="0" step="0.1" value="${v.fat_g??r.fat_g??0}"></label>
        <label>Углеводы<input data-flavor-field="carbs_g" type="number" min="0" step="0.1" value="${v.carbs_g??r.carbs_g??0}"></label></div>
      <label>Ингредиенты — каждый с новой строки, формат: продукт | количество<textarea data-flavor-field="ingredients" rows="5" required>${esc((v.ingredients||r.ingredients||[]).map(x=>x.name+' | '+(x.amount||'')).join('\n'))}</textarea></label>
      <label>Приготовление — каждый шаг с новой строки<textarea data-flavor-field="steps" rows="4" required>${esc((v.steps||r.steps||[]).join('\n'))}</textarea></label>
    </article>`;
    main.innerHTML=`<section class="forma-page-intro"><button class="forma-back" id="forma-editor-back">← Каталог</button><p class="eyebrow">FORMA · CONTENT</p><h1>${r.id?'Изменить рецепт':'Новый рецепт'}</h1><p class="muted">Заполни данные блюда. Для блюд указывай КБЖУ на порцию, для соусов — на 100 г.</p></section>
    <form id="forma-catalog-form" class="forma-card forma-product-form">
      <label>Название<input name="title" maxlength="160" required value="${esc(r.title||'')}"></label>
      <label>Категория<select name="category">${['Завтраки','Обеды','Ужины','Перекусы','Десерты','Соусы и заправки'].map(x=>`<option ${(r.category||'Обеды')===x?'selected':''}>${x}</option>`).join('')}</select></label>
      <label id="forma-pairs-with-wrap" style="display:${r.category==='Соусы и заправки'?'block':'none'}">С чем сочетается<textarea name="pairs_with" rows="2" maxlength="500" placeholder="Например: курица, рыба, картофель, паста, овощи, салаты">${esc(r.pairs_with||'')}</textarea><small class="muted">Перечисли продукты и блюда, к которым подходит этот соус.</small></label>
      <label>Фотография блюда
        <input id="forma-recipe-photo-file" type="file" accept="image/jpeg,image/png,image/webp">
        <small class="muted">Выбери фото из галереи или сделай снимок. JPG, PNG или WEBP, до 4 МБ.</small>
        <span id="forma-recipe-photo-status" class="muted">${r.image_url?'Фото уже добавлено. Можно заменить.':'Фото пока не выбрано.'}</span>
        <img id="forma-recipe-photo-preview" src="${esc(r.image_url||'')}" alt="Предпросмотр фото" style="display:${r.image_url?'block':'none'};width:100%;max-height:220px;object-fit:cover;border-radius:14px;margin-top:8px">
        <input name="image_url" type="url" placeholder="Ссылка появится после загрузки фото" value="${esc(r.image_url||'')}">
      </label>
      <section id="forma-original-version-fields" style="display:grid;gap:12px;padding:14px;border:1px solid var(--forma-border,rgba(128,128,128,.25));border-radius:16px">
        <div class="forma-form-divider">Основной вариант</div>
      <label id="forma-base-flavor-name-wrap" style="display:${r.category==='Соусы и заправки'?'none':'block'}">Название основного вкуса<input name="base_flavor_name" maxlength="80" value="${esc(savedFlavors[0]?.name||'Классические')}" placeholder="Например, Классические"></label>
      <label>Время приготовления<input name="prep_time" value="${esc(r.prep_time||'20 минут')}"></label>
      <label id="forma-storage-wrap" style="display:${r.category==='Соусы и заправки'?'block':'none'}">Хранение<textarea name="storage" rows="2" maxlength="500" placeholder="Например: хранить в закрытой банке в холодильнике до 3 дней">${esc(r.storage||'')}</textarea><small class="muted">Укажи условия и срок хранения оригинального соуса.</small></label>
      <label id="forma-secret-wrap" style="display:${r.category==='Соусы и заправки'?'none':'block'}">Секрет рецепта<textarea name="secret" rows="3" maxlength="700" placeholder="Например: добавь щепотку копчёной паприки в конце — она раскроет вкус блюда">${esc(r.secret||'')}</textarea><small class="muted">Авторская хитрость, необычный ингредиент или маленький приём, который делает рецепт особенным.</small></label>
      <label id="forma-error-wrap" style="display:${r.category==='Соусы и заправки'?'none':'block'}">Ошибка<textarea name="error" rows="3" maxlength="700" placeholder="Например: не передерживай в духовке — иначе текстура станет плотной">${esc(r.error||'')}</textarea><small class="muted">Что нельзя делать при приготовлении, чтобы не испортить блюдо.</small></label>
      <label>Количество порций<input name="servings" type="number" min="1" max="50" value="${r.servings||1}"></label>
      <div class="forma-form-divider">КБЖУ на одну порцию</div><div class="forma-nutrient-grid">
      <label>Ккал<input name="kcal" type="number" min="0" step="0.1" value="${r.kcal||0}"></label><label>Белки<input name="protein_g" type="number" min="0" step="0.1" value="${r.protein_g||0}"></label><label>Жиры<input name="fat_g" type="number" min="0" step="0.1" value="${r.fat_g||0}"></label><label>Углеводы<input name="carbs_g" type="number" min="0" step="0.1" value="${r.carbs_g||0}"></label></div>
      <label>Ингредиенты — каждый с новой строки, формат: продукт | количество<textarea name="ingredients" rows="6" required placeholder="Куриное филе | 150 г&#10;Рис | 50 г">${esc(ing)}</textarea></label>
      <label>Приготовление — каждый шаг с новой строки<textarea name="steps" rows="5" required>${esc(steps)}</textarea></label>
      </section>

      <section id="forma-flavors-editor" style="display:${r.category==='Соусы и заправки'?'none':'grid'};gap:12px;padding:14px;border:1px solid var(--forma-border,rgba(128,128,128,.25));border-radius:16px">
        <div class="forma-form-divider">Вкусы и варианты</div>
        <p class="muted" style="margin:0">Добавляй разные вкусы в одну карточку. У каждого варианта свои ингредиенты, КБЖУ, фото и приготовление.</p>
        <div id="forma-flavors-list"></div>
        <button type="button" class="forma-secondary" id="forma-add-flavor">＋ Добавить вкус</button>
      </section>

      <label id="forma-light-version-toggle-wrap" style="display:${r.category==='Соусы и заправки'?'block':'none'}"><input type="checkbox" name="has_light_version" ${r.light_version && r.category==='Соусы и заправки'?'checked':''}> Добавить лайт-версию этого соуса</label>
      <div id="forma-light-version-fields" style="display:${r.light_version?'grid':'none'};gap:12px;padding:14px;border:1px solid var(--forma-border,rgba(128,128,128,.25));border-radius:16px">
        <div class="forma-form-divider">Лайт-версия</div>
        <p class="muted" style="margin:0">Все поля ниже относятся только к лайт-соусу. Пищевая ценность указывается на 100 г.</p>
        <div class="forma-form-divider">Ингредиенты лайт-версии</div>
        <label>Ингредиенты можно вводить с новой строки или в формате «Орехи (40 г) Пармезан (50 г)»<textarea name="light_ingredients" rows="5" placeholder="Греческий йогурт | 50 г&#10;Соевый соус | 25 г">${esc((r.light_version?.ingredients||[]).map(x=>x.name+' | '+(x.amount||'')).join('\n'))}</textarea></label>
        <label>Фотография лайт-версии
          <input id="forma-light-photo-file" type="file" accept="image/jpeg,image/png,image/webp">
          <small class="muted">Можно загрузить отдельное фото. Если оставить пустым, будет использоваться фото оригинала.</small>
          <span id="forma-light-photo-status" class="muted">${r.light_version?.image_url?'Фото лайт-версии уже добавлено.':'Отдельное фото не выбрано.'}</span>
          <img id="forma-light-photo-preview" src="${esc(r.light_version?.image_url||'')}" alt="Предпросмотр фото лайт-версии" style="display:${r.light_version?.image_url?'block':'none'};width:100%;max-height:180px;object-fit:cover;border-radius:14px;margin-top:8px">
          <input name="light_image_url" type="url" placeholder="Ссылка на фото лайт-версии" value="${esc(r.light_version?.image_url||'')}">
        </label>
        <label>Хранение лайт-версии<textarea name="light_storage" rows="2" maxlength="500" placeholder="Например: хранить в холодильнике до 2 дней">${esc(r.light_version?.storage||'')}</textarea><small class="muted">Если срок такой же, как у оригинала, оставь поле пустым.</small></label>
        <label>Время приготовления лайт-версии<input name="light_prep_time" maxlength="40" placeholder="Например: 15 минут" value="${esc(r.light_version?.prep_time||'')}"><small class="muted">Оставь пустым, если время такое же, как у оригинала.</small></label>
        <label>Приготовление лайт-версии — каждый шаг с новой строки<textarea name="light_steps" rows="5" placeholder="Оставь пустым, если шаги такие же, как в оригинале">${esc((r.light_version?.steps||[]).join('\n'))}</textarea><small class="muted">Можно указать отдельные шаги или полностью свою инструкцию.</small></label>
         <div class="forma-form-divider">КБЖУ лайт-версии</div>
        <div class="forma-nutrient-grid">
          <label>Ккал<input name="light_kcal" type="number" min="0" step="0.1" value="${r.light_version?.kcal??''}"></label>
          <label>Белки<input name="light_protein_g" type="number" min="0" step="0.1" value="${r.light_version?.protein_g??''}"></label>
          <label>Жиры<input name="light_fat_g" type="number" min="0" step="0.1" value="${r.light_version?.fat_g??''}"></label>
          <label>Углеводы<input name="light_carbs_g" type="number" min="0" step="0.1" value="${r.light_version?.carbs_g??''}"></label>
        </div>
      </div>
      <label><input type="checkbox" name="is_premium" ${r.is_premium?'checked':''}> Premium-рецепт (пока без ограничения доступа)</label>
      <label><input type="checkbox" name="is_published" ${r.is_published!==false?'checked':''}> Опубликован в каталоге</label>
      <button class="forma-primary">Сохранить рецепт <span>→</span></button>
    </form>`;
    main.querySelector('#forma-editor-back').onclick=()=>catalogAdminPage();
    const categorySelect=main.querySelector('[name="category"]');
    const pairsWithWrap=main.querySelector('#forma-pairs-with-wrap');
    const storageWrap=main.querySelector('#forma-storage-wrap');
    const lightToggleWrap=main.querySelector('#forma-light-version-toggle-wrap');
    const secretWrap=main.querySelector('#forma-secret-wrap');
    const errorWrap=main.querySelector('#forma-error-wrap');
    const lightToggle=main.querySelector('[name="has_light_version"]');
    const lightFields=main.querySelector('#forma-light-version-fields');
    const flavorEditor=main.querySelector('#forma-flavors-editor');
    const baseFlavorNameWrap=main.querySelector('#forma-base-flavor-name-wrap');
    const flavorList=main.querySelector('#forma-flavors-list');
    const renderFlavorEditor=()=>{if(flavorList)flavorList.innerHTML=flavorRows.map(flavorEditorHTML).join('');};
    renderFlavorEditor();
    main.querySelector('#forma-add-flavor')?.addEventListener('click',()=>{flavorRows.push({name:'',prep_time:r.prep_time||'20 минут',kcal:0,protein_g:0,fat_g:0,carbs_g:0,ingredients:[],steps:[]});renderFlavorEditor();});
    flavorList?.addEventListener('change',async e=>{const input=e.target.closest('[data-flavor-photo]');if(!input)return;const card=input.closest('[data-flavor-card]'),file=input.files?.[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)){toast('Выбери JPG, PNG или WEBP');input.value='';return;}if(file.size>4*1024*1024){toast('Фото должно быть не больше 4 МБ');input.value='';return;}input.disabled=true;try{const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Не удалось прочитать фото'));reader.readAsDataURL(file);});const uploaded=await api('upload_catalog_image',{mime_type:file.type,base64:String(dataUrl).split(',')[1]||''});if(!uploaded?.image_url)throw new Error('Не получена ссылка на фото');const url=card.querySelector('[data-flavor-field="image_url"]'),preview=card.querySelector('[data-flavor-preview]');if(url)url.value=uploaded.image_url;if(preview){preview.src=uploaded.image_url;preview.style.display='block';}toast('Фото вкуса загружено');}catch(err){toast(err?.message||'Не удалось загрузить фото');}finally{input.disabled=false;}});
    flavorList?.addEventListener('click',e=>{const b=e.target.closest('[data-remove-flavor]');if(!b)return;flavorRows.splice(Number(b.dataset.removeFlavor),1);renderFlavorEditor();});
    const syncCategoryFields=()=>{const isSauce=categorySelect.value==='Соусы и заправки';pairsWithWrap.style.display=isSauce?'block':'none';storageWrap.style.display=isSauce?'block':'none';lightToggleWrap.style.display=isSauce?'block':'none';if(secretWrap)secretWrap.style.display=isSauce?'none':'block';if(errorWrap)errorWrap.style.display=isSauce?'none':'block';if(!isSauce){lightToggle.checked=false;lightFields.style.display='none';}if(flavorEditor)flavorEditor.style.display=isSauce?'none':'grid';if(baseFlavorNameWrap)baseFlavorNameWrap.style.display=isSauce?'none':'block';};
    categorySelect.addEventListener('change',syncCategoryFields);
    syncCategoryFields();
    lightToggle?.addEventListener('change',()=>{lightFields.style.display=lightToggle.checked?'grid':'none';});
    const lightPhotoInput=main.querySelector('#forma-light-photo-file');
    const lightPhotoUrlInput=main.querySelector('[name="light_image_url"]');
    const lightPhotoStatus=main.querySelector('#forma-light-photo-status');
    const lightPhotoPreview=main.querySelector('#forma-light-photo-preview');
    if(lightPhotoInput)lightPhotoInput.onchange=async()=>{
      const file=lightPhotoInput.files?.[0];if(!file)return;
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)){toast('Выбери JPG, PNG или WEBP');lightPhotoInput.value='';return;}
      if(file.size>4*1024*1024){toast('Фото должно быть не больше 4 МБ');lightPhotoInput.value='';return;}
      lightPhotoStatus.textContent='Загружаю фото лайт-версии…';lightPhotoInput.disabled=true;
      try{
        const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Не удалось прочитать фото'));reader.readAsDataURL(file);});
        const uploaded=await api('upload_catalog_image',{mime_type:file.type,base64:String(dataUrl).split(',')[1]||''});
        if(!uploaded?.image_url)throw new Error('Не получена ссылка на фото');
        lightPhotoUrlInput.value=uploaded.image_url;lightPhotoPreview.src=uploaded.image_url;lightPhotoPreview.style.display='block';
        lightPhotoStatus.textContent='Фото лайт-версии загружено. Сохрани рецепт.';toast('Фото лайт-версии загружено');
      }catch(err){lightPhotoStatus.textContent='Не удалось загрузить фото. Попробуй ещё раз.';toast(err?.message||'Ошибка загрузки фото');}
      finally{lightPhotoInput.disabled=false;}
    };
    const photoInput=main.querySelector('#forma-recipe-photo-file');
    const photoUrlInput=main.querySelector('[name="image_url"]');
    const photoStatus=main.querySelector('#forma-recipe-photo-status');
    const photoPreview=main.querySelector('#forma-recipe-photo-preview');
    photoInput.onchange=async()=>{
      const file=photoInput.files?.[0];
      if(!file)return;
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)){toast('Выбери JPG, PNG или WEBP');photoInput.value='';return;}
      if(file.size>4*1024*1024){toast('Фото должно быть не больше 4 МБ');photoInput.value='';return;}
      photoStatus.textContent='Загружаю фотографию…';
      photoInput.disabled=true;
      try{
        const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Не удалось прочитать фото'));reader.readAsDataURL(file);});
        const base64=String(dataUrl).split(',')[1]||'';
        const uploaded=await api('upload_catalog_image',{mime_type:file.type,base64});
        if(!uploaded?.image_url)throw new Error('Не получена ссылка на фото');
        photoUrlInput.value=uploaded.image_url;
        photoPreview.src=uploaded.image_url;
        photoPreview.style.display='block';
        photoStatus.textContent='Фото загружено. Оно будет добавлено к рецепту после сохранения.';
        toast('Фотография загружена');
      }catch(err){
        photoStatus.textContent='Не удалось загрузить фото. Попробуй ещё раз.';
        toast(err?.message||'Ошибка загрузки фотографии');
      }finally{photoInput.disabled=false;}
    };
    main.querySelector('#forma-catalog-form').onsubmit=async e=>{
      e.preventDefault();const d=new FormData(e.currentTarget);
      const ingredients=String(d.get('ingredients')).split('\n').map(x=>x.trim()).filter(Boolean).map(x=>{const p=x.split('|');return {name:p[0].trim(),amount:(p.slice(1).join('|')||'').trim()}});
      const lightRawText=String(d.get('light_ingredients')||'').trim();
      const lightLines=lightRawText.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      let lightIngredients=lightLines.map(x=>{const p=x.split('|');return {name:p[0].trim(),amount:(p.slice(1).join('|')||'').trim()};});
      if(lightLines.length===1&&!lightRawText.includes('|')){const parsed=[...lightRawText.matchAll(/([^()]+?)\s*\(([^()]*)\)/g)].map(m=>({name:m[1].trim(),amount:m[2].trim()})).filter(x=>x.name);if(parsed.length>1)lightIngredients=parsed;}
      const lightVersion=d.get('category')==='Соусы и заправки'&&d.has('has_light_version')?{ingredients:lightIngredients,storage:String(d.get('light_storage')||'').trim(),prep_time:String(d.get('light_prep_time')||'').trim(),steps:String(d.get('light_steps')||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),image_url:String(d.get('light_image_url')||'').trim(),kcal:Number(d.get('light_kcal')||0),protein_g:Number(d.get('light_protein_g')||0),fat_g:Number(d.get('light_fat_g')||0),carbs_g:Number(d.get('light_carbs_g')||0)}:null;
      if(lightVersion&&!lightIngredients.length){toast('Добавь ингредиенты лайт-версии');return;}
      const extraFlavors=[...main.querySelectorAll('[data-flavor-card]')].map(card=>{const get=n=>card.querySelector('[data-flavor-field="'+n+'"]')?.value??'';const parseLines=n=>String(get(n)).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const ingredients=parseLines('ingredients').map(line=>{const p=line.split('|');return {name:p[0].trim(),amount:(p.slice(1).join('|')||'').trim()};});return {name:String(get('name')).trim(),image_url:String(get('image_url')).trim(),prep_time:String(get('prep_time')).trim(),kcal:Number(get('kcal')||0),protein_g:Number(get('protein_g')||0),fat_g:Number(get('fat_g')||0),carbs_g:Number(get('carbs_g')||0),ingredients,steps:parseLines('steps')};});
       const baseFlavor={name:String(d.get('base_flavor_name')||'Классические').trim()||'Классические',image_url:String(d.get('image_url')||'').trim(),prep_time:String(d.get('prep_time')||'').trim(),kcal:Number(d.get('kcal')||0),protein_g:Number(d.get('protein_g')||0),fat_g:Number(d.get('fat_g')||0),carbs_g:Number(d.get('carbs_g')||0),ingredients,steps:String(d.get('steps')).split(/\r?\n/).map(x=>x.trim()).filter(Boolean)};
       const flavors=d.get('category')==='Соусы и заправки'?[]:(extraFlavors.length||savedFlavors.length?[baseFlavor,...extraFlavors]:[]);
       if(d.get('category')!=='Соусы и заправки'&&extraFlavors.some(v=>!v.name||!v.ingredients.length||!v.steps.length)){toast('Заполни название, ингредиенты и приготовление каждого вкуса');return;}
       const payload={id:r.id||undefined,title:String(d.get('title')).trim(),category:d.get('category'),flavors,pairs_with:String(d.get('pairs_with')||'').trim(),storage:String(d.get('storage')||'').trim(),secret:String(d.get('secret')||'').trim(),error:String(d.get('error')||'').trim(),image_url:d.get('image_url'),prep_time:d.get('prep_time'),servings:Number(d.get('servings')||1),kcal:Number(d.get('kcal')||0),protein_g:Number(d.get('protein_g')||0),fat_g:Number(d.get('fat_g')||0),carbs_g:Number(d.get('carbs_g')||0),ingredients,light_version:lightVersion,steps:String(d.get('steps')).split('\n').map(x=>x.trim()).filter(Boolean),is_premium:d.has('is_premium'),is_published:d.has('is_published')};
      try{const saved=await api('save_catalog_recipe',payload);if(saved?.recipe){const i=state.catalogRecipes.findIndex(x=>x.id===saved.recipe.id);if(i>=0)state.catalogRecipes[i]=saved.recipe;else state.catalogRecipes.unshift(saved.recipe);refreshRecipeCatalog();catalogAdminPage();toast('Рецепт сохранён в каталоге');}}catch(err){toast('Не удалось сохранить. Проверь обязательные поля.');}
    };
  }
  function refreshRecipeCatalog(){
    const extra=(state.catalogRecipes||[]).map(r=>({...r,id:String(r.id),time:r.prep_time,p:r.protein_g,f:r.fat_g,c:r.carbs_g,image:r.image_url||'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=900&q=85'}));
    recipeCatalog=extra;
  }

  function recipeForm() {
    main.innerHTML=`<section class="forma-page-intro"><button class="forma-back" id="forma-back">← Рецепты</button><p class="eyebrow">ЛИЧНАЯ КОЛЛЕКЦИЯ</p><h1>Новый рецепт</h1><p class="muted">Сохрани ингредиенты и пищевую ценность одной порции.</p></section>
    <form id="forma-recipe-form" class="forma-card forma-product-form"><label>Название блюда<input name="title" maxlength="140" placeholder="Например, сырники с ягодами" required></label><label>Ингредиенты<input name="ingredients" maxlength="500" placeholder="Творог, яйцо, мука, ягоды"></label><label>Как готовить<textarea name="instructions" rows="3" placeholder="Коротко опиши приготовление"></textarea></label><div class="forma-form-divider">Пищевая ценность порции</div><div class="forma-nutrient-grid"><label>Ккал<input name="kcal" type="number" min="0" value="0"></label><label>Белки, г<input name="protein_g" type="number" min="0" step="0.1" value="0"></label><label>Жиры, г<input name="fat_g" type="number" min="0" step="0.1" value="0"></label><label>Углеводы, г<input name="carbs_g" type="number" min="0" step="0.1" value="0"></label></div><button class="forma-primary">Сохранить рецепт <span>→</span></button></form>`;
    main.querySelector('#forma-back').onclick=()=>recipesPage();bindPage();
  }
  function shoppingList() {
    const active=state.shopping.filter(x=>!x.done),done=state.shopping.filter(x=>x.done);
    main.innerHTML=`<section class="forma-page-intro"><button class="forma-back" id="forma-back">← План</button><p class="eyebrow">ПОКУПКИ БЕЗ ХАОСА</p><h1>Список покупок</h1><p class="muted">Собирай всё необходимое в одном месте и отмечай по ходу покупок.</p></section>
    <form id="forma-shopping-form" class="forma-card forma-shopping-form"><input name="item" placeholder="Например, яйца, молоко, овощи..." maxlength="100" required><button class="forma-primary">Добавить <span>＋</span></button></form>
    <section class="forma-card forma-shopping-list"><div class="forma-section-head"><div><p class="eyebrow">НУЖНО КУПИТЬ</p><h2>Список</h2></div><span class="forma-tag">${active.length} осталось</span></div>
    ${active.length?active.map(x=>`<div class="forma-shopping-row"><label><input type="checkbox" data-shopping-toggle="${x.id}"><span>${esc(x.name)}</span></label><button data-shopping-remove="${x.id}" aria-label="Удалить">×</button></div>`).join(''):'<div class="forma-empty"><span>✓</span><b>Пока всё куплено</b><p>Добавь продукты, которые понадобятся.</p></div>'}
    ${done.length?`<div class="forma-shopping-done-head"><span>УЖЕ КУПЛЕНО · ${done.length}</span><button data-action="shopping-clear">Очистить</button></div>${done.map(x=>`<div class="forma-shopping-row is-done"><label><input type="checkbox" checked data-shopping-toggle="${x.id}"><span>${esc(x.name)}</span></label><button data-shopping-remove="${x.id}" aria-label="Удалить">×</button></div>`).join('')}`:''}
    </section><p class="forma-footnote">Список покупок синхронизируется с твоим аккаунтом.</p>`;
    main.querySelector('#forma-back').onclick=()=>render('menu');bindPage();
  }
  function progressRecommendation(history) {
    const goal=state.goals?.goal_type||'maintain';
    const recent=history.filter(x=>Number.isFinite(Number(x.weight_kg))).slice(-6);
    if(recent.length<3)return 'Добавь минимум три измерения веса за период от двух недель. Тогда FORMA сможет оценить тенденцию и предложить, стоит ли менять текущие ориентиры.';
    const first=recent[0],last=recent[recent.length-1];
    const days=(new Date(last.measured_at+'T12:00:00')-new Date(first.measured_at+'T12:00:00'))/86400000;
    if(days<14)return 'Для надёжной оценки нужно не менее двух недель наблюдений. Продолжай записывать вес в одинаковых условиях.';
    const start=Number(first.weight_kg),end=Number(last.weight_kg),weekly=((end-start)/Math.max(start,1))*100/(days/7);
    if(goal==='lose'){
      if(weekly>-0.15)return 'За последние недели вес почти не снижается. Если питание соблюдается последовательно и самочувствие хорошее, можно рассмотреть небольшую корректировку на 100–150 ккал или добавить умеренную активность. Не меняй всё сразу.';
      if(weekly<-1)return 'Вес снижается быстро. Чтобы не создавать излишний дефицит, стоит проверить самочувствие и рассмотреть повышение калорийности на 100–150 ккал.';
      return 'Темп снижения выглядит умеренным. Пока разумнее сохранить текущие ориентиры КБЖУ и продолжить наблюдение.';
    }
    if(goal==='gain'){
      if(weekly<0.1)return 'Набор веса пока почти не заметен. Если цель остаётся актуальной, можно рассмотреть увеличение калорийности на 100–150 ккал и оценить динамику ещё через пару недель.';
      if(weekly>1)return 'Вес растёт быстро. Можно рассмотреть небольшое снижение калорийности на 100–150 ккал и повторно оценить тенденцию.';
      return 'Динамика соответствует умеренному набору. Сохрани текущие ориентиры и продолжай наблюдение.';
    }
    if(Math.abs(weekly)<=0.2)return 'Вес в целом стабилен. Если цель — поддержание, можно оставить текущие ориентиры КБЖУ.';
    return 'Вес меняется заметнее, чем обычно для поддержания. Проверь регулярность записей и рацион; при необходимости можно скорректировать калорийность на 100–150 ккал в нужную сторону.';
  }
  function progress() {
    const history=[...state.weights].filter(x=>Number.isFinite(Number(x.weight_kg))).sort((a,b)=>String(a.measured_at).localeCompare(String(b.measured_at)));
    const measurements=[...state.measurements].sort((a,b)=>String(a.measured_at).localeCompare(String(b.measured_at)));
    const fields=[['waist_cm','Талия'],['abdomen_cm','Живот'],['hips_cm','Бёдра'],['chest_cm','Грудь'],['under_bust_cm','Под грудью'],['thigh_cm','Бедро'],['arm_cm','Плечо']];
    const today=localDate(new Date());
    const dateLabel=v=>v?new Date(v+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric'}):'';
    const fmtValue=v=>Number(v).toFixed(1).replace('.',',');
    const lastWeight=history[history.length-1];
    const prevWeight=history.length>1?history[history.length-2]:null;
    const lastMeasure=measurements[measurements.length-1];
    const prevMeasure=measurements.length>1?measurements[measurements.length-2]:null;
    const editWeight=history.find(x=>String(x.id)===String(state.editingWeightId));
    const editMeasure=measurements.find(x=>String(x.id)===String(state.editingMeasurementId));
    const chart=(rows,key,label,unit)=>{
      const recent=rows.slice(-10),values=recent.map(x=>Number(x[key])).filter(Number.isFinite);
      if(recent.length<2||values.length<2)return '<div class="forma-chart-empty"><b>Пока недостаточно данных</b><small>Добавь минимум два измерения, чтобы увидеть изменения.</small></div>';
      const min=Math.min(...values)-Math.max((Math.max(...values)-Math.min(...values))*.18,.5),max=Math.max(...values)+Math.max((Math.max(...values)-Math.min(...values))*.18,.5);
      const pts=recent.map((r,i)=>{const v=Number(r[key]);const x=12+i*276/Math.max(1,recent.length-1);const y=91-(v-min)/(max-min||1)*70;return {x,y,v};});
      const delta=Number(recent[recent.length-1][key])-Number(recent[0][key]);
      return '<svg viewBox="0 0 300 108" role="img" aria-label="'+label+'" preserveAspectRatio="none"><line x1="0" y1="91" x2="300" y2="91" stroke="#eee5da"/><line x1="0" y1="56" x2="300" y2="56" stroke="#eee5da"/><line x1="0" y1="21" x2="300" y2="21" stroke="#eee5da"/><polyline points="'+pts.map(p=>p.x+','+p.y).join(' ')+'" fill="none" stroke="#a47b55" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'+pts.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="3.5" fill="#a47b55"/>').join('')+'</svg><div class="forma-chart-labels"><span>'+dateLabel(recent[0].measured_at)+'</span><span>'+dateLabel(recent[recent.length-1].measured_at)+'</span></div><p class="forma-chart-change">'+(delta===0?'Без изменений за период':(delta>0?'+':'')+fmtValue(delta)+' '+unit+' за период')+'</p>';
    };
    const weightForm='<form id="forma-weight-form" class="forma-product-form"><p class="eyebrow">'+(editWeight?'ИЗМЕНИТЬ ЗАПИСЬ':'НОВОЕ ИЗМЕРЕНИЕ')+'</p><div class="forma-nutrient-grid"><label>Вес, кг<input name="weight_kg" type="number" min="20" max="400" step="0.1" required placeholder="Например, 72.5" value="'+(editWeight?esc(editWeight.weight_kg):'')+'"></label><label>Дата<input name="measured_at" type="date" max="'+today+'" required value="'+(editWeight?editWeight.measured_at:today)+'"></label></div><div class="forma-measure-actions"><button class="forma-primary" type="submit">'+(editWeight?'Сохранить изменения':'Добавить вес')+'</button>'+(editWeight?'<button type="button" class="forma-secondary" data-weight-cancel>Отмена</button>':'')+'</div></form>';
    const measureForm='<form id="forma-measure-form" class="forma-product-form"><p class="eyebrow">'+(editMeasure?'ИЗМЕНИТЬ ЗАМЕРЫ':'НОВЫЕ ЗАМЕРЫ')+'</p><label>Дата измерения<input name="measured_at" type="date" max="'+today+'" required value="'+(editMeasure?editMeasure.measured_at:today)+'"></label><div class="forma-nutrient-grid">'+fields.map(([key,label])=>'<label>'+label+', см<input name="'+key+'" type="number" min="'+(key==='thigh_cm'||key==='arm_cm'?10:20)+'" max="'+(key==='arm_cm'?100:key==='thigh_cm'?150:250)+'" step="0.1" placeholder="—" value="'+(editMeasure&&editMeasure[key]!=null?esc(editMeasure[key]):'')+'"></label>').join('')+'</div><p class="forma-footnote">Заполни только те параметры, которые хочешь отслеживать. Остальные можно оставить пустыми.</p><div class="forma-measure-actions"><button class="forma-primary" type="submit">'+(editMeasure?'Сохранить изменения':'Сохранить замеры')+'</button>'+(editMeasure?'<button type="button" class="forma-secondary" data-measure-cancel>Отмена</button>':'')+'</div></form>';
    const weightRows=history.length?history.slice().reverse().map(x=>'<div class="forma-history-row forma-editable-row"><span>'+dateLabel(x.measured_at)+'</span><b>'+fmtValue(x.weight_kg)+' кг</b><div><button type="button" data-weight-edit="'+esc(x.id)+'">Изменить</button><button type="button" data-weight-delete="'+esc(x.id)+'">Удалить</button></div></div>').join(''):'<p class="muted">Пока нет сохранённых измерений.</p>';
    const measureRows=measurements.length?measurements.slice().reverse().map(x=>'<article class="forma-measure-history"><div class="forma-measure-history-head"><b>'+dateLabel(x.measured_at)+'</b><div><button type="button" data-measure-edit="'+esc(x.id)+'">Изменить</button><button type="button" data-measure-delete="'+esc(x.id)+'">Удалить</button></div></div><div class="forma-measure-values">'+fields.filter(([key])=>x[key]!=null).map(([key,label])=>'<span>'+label+' <b>'+fmtValue(x[key])+' см</b></span>').join('')+'</div></article>').join(''):'<p class="muted">Пока нет замеров. Добавь первые значения.</p>';
    const view=state.progressView||'overview';
    if(view==='weight')return '<section class="forma-page-intro"><button class="forma-back" data-progress-back>← Прогресс</button><p class="eyebrow">ИЗМЕНЕНИЯ ВО ВРЕМЕНИ</p><h1>Вес</h1><p class="muted">Записывай измерения и отслеживай тенденцию.</p></section><section class="forma-card forma-progress-detail">'+weightForm+'</section>'+(hasPro()?'<section class="forma-card forma-progress-chart"><div class="forma-card-head"><div><p class="eyebrow">ДИНАМИКА</p><h2>Изменения веса</h2></div><span class="forma-tag">'+history.length+' записей</span></div>'+chart(history,'weight_kg','График изменения веса','кг')+'</section>':'<section class="forma-card forma-pro-lock"><b>Динамика веса — в PRO</b><p>График изменений и рекомендации по корректировке КБЖУ появятся после подключения подписки.</p><button class="forma-primary" data-action="setting-subscription">Открыть PRO <span>→</span></button></section>')+'<section class="forma-card forma-history"><div class="forma-section-head"><div><p class="eyebrow">ИСТОРИЯ</p><h2>Все измерения</h2></div></div>'+weightRows+'</section>';
    if(view==='measurements')return '<section class="forma-page-intro"><button class="forma-back" data-progress-back>← Прогресс</button><p class="eyebrow">ИЗМЕНЕНИЯ ВО ВРЕМЕНИ</p><h1>Обхваты</h1><p class="muted">Записывай параметры тела в одинаковых условиях.</p></section><section class="forma-card forma-measure-guide"><b>Лучше измерять утром натощак</b><p>После посещения туалета, до завтрака и напитков. Лента без натяжения, живот не втягивать. Повторяй замеры примерно раз в 2–4 недели.</p></section><section class="forma-card forma-progress-detail">'+measureForm+'</section>'+(hasPro()?'<section class="forma-card forma-progress-chart"><div class="forma-card-head"><div><p class="eyebrow">ДИНАМИКА ОБХВАТОВ</p><h2>Сравнение замеров</h2></div><span class="forma-tag">'+measurements.length+' записей</span></div>'+(prevMeasure&&lastMeasure?fields.filter(([key])=>prevMeasure[key]!=null&&lastMeasure[key]!=null).map(([key,label])=>'<div class="forma-measure-delta"><span>'+label+'</span><b>'+fmtValue(prevMeasure[key])+' → '+fmtValue(lastMeasure[key])+' см</b><small>'+((Number(lastMeasure[key])-Number(prevMeasure[key]))>0?'+':'')+fmtValue(Number(lastMeasure[key])-Number(prevMeasure[key]))+' см</small></div>').join(''):'<div class="forma-chart-empty"><b>Пока недостаточно данных</b><small>Сравнение появится после двух записей.</small></div>')+'</section>':'<section class="forma-card forma-pro-lock"><b>Сравнение обхватов — в PRO</b><p>История измерений остаётся доступной бесплатно. Сравнение динамики входит в подписку.</p><button class="forma-primary" data-action="setting-subscription">Открыть PRO <span>→</span></button></section>')+'<section class="forma-card forma-history forma-measure-history-list"><div class="forma-section-head"><div><p class="eyebrow">ИСТОРИЯ</p><h2>Все замеры</h2></div></div>'+measureRows+'</section>';
    const weightSummary=lastWeight?fmtValue(lastWeight.weight_kg)+' кг':'Добавить первое измерение';
    const measureSummary=lastMeasure?fields.filter(([key])=>lastMeasure[key]!=null).slice(0,3).map(([key,label])=>label.toLowerCase()+' '+fmtValue(lastMeasure[key])+' см').join(' · ')||'Записать обхваты':'Добавить первые замеры';
    const firstWeight=history[0];
    const weightDelta=firstWeight&&lastWeight?Number(lastWeight.weight_kg)-Number(firstWeight.weight_kg):null;
    const activeDays=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const key=localDate(d);return {key,label:['ВС','ПН','ВТ','СР','ЧТ','ПТ','СБ'][d.getDay()],day:d.getDate(),active:state.meals.some(m=>entryDate(m)===key)};});
    const loggedDays=activeDays.filter(d=>d.active).length;
    const changeLabel=weightDelta==null?'Пока нет динамики':(weightDelta<0?'−':weightDelta>0?'+':'')+fmtValue(Math.abs(weightDelta))+' кг с первого измерения';
    const weightHeadline=lastWeight?fmtValue(lastWeight.weight_kg):'—';
    const measureCount=measurements.length;
    return '<section class="forma-progress-hero"><div class="forma-progress-hero-top"><div><p class="eyebrow">ТВОЙ ПУТЬ С FORMA</p><h1>Мой прогресс</h1><p>Маленькие шаги складываются в большие изменения.</p></div><span class="forma-progress-hero-mark">F</span></div><div class="forma-progress-weight"><div><span>ТЕКУЩИЙ ВЕС</span><strong>'+(lastWeight?weightHeadline+' <i>кг</i>':'Пока нет записей')+'</strong><small>'+changeLabel+'</small></div><div class="forma-progress-weight-icon">↘</div></div><div class="forma-progress-startline"><span>Начало · '+(firstWeight?fmtValue(firstWeight.weight_kg)+' кг':'—')+'</span><span>Сейчас · '+(lastWeight?fmtValue(lastWeight.weight_kg)+' кг':'—')+'</span></div></section>'+
    '<section class="forma-progress-section"><div class="forma-progress-section-head"><div><p class="eyebrow">ИЗМЕНЕНИЯ ТЕЛА</p><h2>Твои показатели</h2></div><span>Обновляй в своём темпе</span></div><div class="forma-progress-overview-grid"><button type="button" class="forma-progress-overview-card forma-progress-weight-card" data-progress-open="weight"><span class="forma-progress-card-icon">↘</span><small>ВЕС</small><strong>'+(lastWeight?weightHeadline+' кг':'Добавить')+'</strong><em>'+(lastWeight?'Последняя запись · '+dateLabel(lastWeight.measured_at):'Внести первое измерение')+'</em><i>Открыть историю →</i></button><button type="button" class="forma-progress-overview-card forma-progress-measure-card" data-progress-open="measurements"><span class="forma-progress-card-icon">⌁</span><small>ОБХВАТЫ</small><strong>'+(measureCount?measureCount+' '+(measureCount===1?'замер':'замера'):'Добавить')+'</strong><em>'+(lastMeasure?measureSummary:'Талия, бёдра, грудь')+'</em><i>Сравнить замеры →</i></button></div></section>'+
    '<section class="forma-progress-week"><div class="forma-progress-section-head"><div><p class="eyebrow">ТВОЙ РИТМ</p><h2>Регулярность</h2></div><strong>'+loggedDays+' / 7 <small>дней</small></strong></div><div class="forma-progress-week-days">'+activeDays.map(d=>'<div class="'+(d.active?'is-active':'')+'"><span>'+d.label+'</span><i>'+(d.active?'✓':d.day)+'</i></div>').join('')+'</div><p>'+(loggedDays?'Ты уже отмечал(а) питание '+loggedDays+' '+(loggedDays===1?'день':'дня')+' за последние семь дней. Это тоже часть прогресса.':'Начни с одной записи в дневнике. Регулярность не требует идеальности.')+'</p><button type="button" data-action="diary">Открыть дневник <span>→</span></button></section>'+
    '<section class="forma-progress-note"><span>✳</span><div><b>Смотри на общую картину</b><p>Вес может меняться изо дня в день. Сравнивай измерения в одинаковых условиях и обращай внимание не только на цифры, но и на самочувствие.</p></div></section>'+
    (hasPro()?'<section class="forma-card forma-progress-chart"><div class="forma-card-head"><div><p class="eyebrow">ДИНАМИКА ВЕСА</p><h2>Как меняется вес</h2></div><span class="forma-tag">'+history.length+' записей</span></div>'+chart(history,'weight_kg','График изменения веса','кг')+'</section><section class="forma-card forma-progress-chart"><div class="forma-card-head"><div><p class="eyebrow">ДИНАМИКА ОБХВАТОВ</p><h2>Как меняются параметры</h2></div><span class="forma-tag">'+measurements.length+' записей</span></div>'+(prevMeasure&&lastMeasure?fields.filter(([key])=>prevMeasure[key]!=null&&lastMeasure[key]!=null).map(([key,label])=>'<div class="forma-measure-delta"><span>'+label+'</span><b>'+fmtValue(prevMeasure[key])+' → '+fmtValue(lastMeasure[key])+' см</b><small>'+((Number(lastMeasure[key])-Number(prevMeasure[key]))>0?'+':'')+fmtValue(Number(lastMeasure[key])-Number(prevMeasure[key]))+' см</small></div>').join(''):'<div class="forma-chart-empty"><b>Пока недостаточно данных</b><small>Сравнение обхватов появится после двух записей.</small></div>')+'</section><section class="forma-card forma-pro-insight"><p class="eyebrow">FORMA PRO · АНАЛИЗ</p><h2>Персональные рекомендации по КБЖУ</h2><p>'+progressRecommendation(history)+'</p></section>':'<section class="forma-card forma-pro-lock"><p class="eyebrow">FORMA PRO</p><h2>Подробная динамика</h2><p>Графики изменений и персональные рекомендации по КБЖУ доступны в FORMA PRO.</p><button class="forma-primary" data-action="setting-subscription">Посмотреть тарифы <span>→</span></button></section>');

  }
  function profile() {
    const g=state.goals||{},name=state.profile?.first_name||tg?.initDataUnsafe?.user?.first_name||'Твой профиль';
    const planCount=(state.plans||[]).length, reminders=readJSON('forma-meal-reminders',{enabled:false,times:{breakfast:'08:00',lunch:'13:00',snack:'16:00',dinner:'19:00'}});
    const kcal=fmt(g.daily_kcal||targets.kcal), protein=fmt(g.protein_g||targets.protein), fat=fmt(g.fat_g||targets.fat), carbs=fmt(g.carbs_g||targets.carbs);
    const goal=g.goal_type==='lose'?'Снижение веса':g.goal_type==='gain'?'Набор веса':g.goal_type==='maintain'?'Поддержание веса':g.goal_type==='recomposition'?'Изменение состава тела':g.goal_type==='healthier'?'Баланс и здоровье':'Цель ещё не выбрана';
    return '<section class="forma-profile-hero"><div class="forma-profile-brand"><span>FORMA</span><button type="button" aria-label="Настройки" data-action="settings-goals">⚙</button></div><div class="forma-profile-identity"><div class="forma-profile-avatar">'+esc(String(name).trim().charAt(0).toLocaleUpperCase('ru-RU')||'F')+'</div><div class="forma-profile-main-copy"><b>'+esc(name)+'</b><span>'+esc(goal)+'</span><small>'+(g.daily_kcal?esc(kcal+' ккал · Б '+protein+' / Ж '+fat+' / У '+carbs):'Твой путь начинается здесь')+'</small><button type="button" class="forma-profile-edit" data-action="settings-goals">Изменить профиль <i>↗</i></button></div></div><div class="forma-profile-hero-note">ТВОЁ ПРОСТРАНСТВО · ТВОЙ РИТМ · ТВОЯ FORMA</div></section>'+
    '<section class="forma-profile-plan-card"><div class="forma-profile-plan-art"><span>F</span><small>ПИТАНИЕ<br>С ЗАБОТОЙ</small></div><div class="forma-profile-plan-copy"><span class="eyebrow">ТВОЙ ПЛАН ПИТАНИЯ</span><b>План на каждый день</b><small>'+(planCount?planCount+' блюд в твоём плане':'Меню и блюда по дням')+'</small><button type="button" data-action="weekly-plan">Открыть меню <i>→</i></button></div></section>'+
    '<section class="forma-profile-tiles"><button class="forma-profile-tile" data-action="settings-goals"><span class="forma-profile-tile-icon">◎</span><i>›</i><b>Настройки цели</b><small>'+esc(goal)+'</small></button><button class="forma-profile-tile" data-action="profile-macros"><span class="forma-profile-tile-icon">▥</span><i>›</i><b>КБЖУ</b><small>'+kcal+' ккал<br>Б '+protein+' / Ж '+fat+' / У '+carbs+'</small></button><button class="forma-profile-tile" data-action="profile-reminders"><span class="forma-profile-tile-icon">♧</span><i>›</i><b>Напоминания</b><small>'+(reminders.enabled?'Расписание настроено':'Время приёмов пищи')+'</small></button><button class="forma-profile-tile" data-action="profile-favorites"><span class="forma-profile-tile-icon">♡</span><i>›</i><b>Избранные рецепты</b><small>'+favoriteRecipes.size+' сохранённых рецептов</small></button><button class="forma-profile-tile" data-action="chat"><span class="forma-profile-tile-icon">▱</span><i>›</i><b>Чат со специалистом</b><small>Личная связь с FORMA</small></button><button class="forma-profile-tile" data-action="setting-subscription"><span class="forma-profile-tile-icon">▤</span><i>›</i><b>Подписка</b><small>'+(hasPro()?'FORMA PRO · активна':'Тариф и возможности')+'</small></button></section>'+
    (state.isAdmin?'<button class="forma-profile-admin" data-action="admin"><span>♛</span><div><b>Пульт администратора</b><small>Контент, пользователи и управление</small></div><i>›</i></button>':'')+'<p class="forma-footnote forma-profile-disclaimer">Твои данные и ориентиры всегда доступны в личном кабинете.</p>';
  }
  function profileMacros() {
    const g=state.goals||{};
    main.innerHTML='<section class="forma-page-intro"><button class="forma-back" id="forma-profile-back">← Профиль</button><p class="eyebrow">ТВОИ ОРИЕНТИРЫ</p><h1>КБЖУ</h1><p class="muted">Текущая дневная норма питания.</p></section><section class="forma-card forma-profile-macros"><div><b>'+fmt(g.daily_kcal||targets.kcal)+'</b><span>ккал в день</span></div><div><b>'+fmt(g.protein_g||targets.protein)+' г</b><span>Белки</span></div><div><b>'+fmt(g.fat_g||targets.fat)+' г</b><span>Жиры</span></div><div><b>'+fmt(g.carbs_g||targets.carbs)+' г</b><span>Углеводы</span></div></section><section class="forma-card forma-settings"><button data-action="settings-goals"><span><b>Изменить параметры и пересчитать КБЖУ</b><small>Цель, рост, вес и активность</small></span><i>›</i></button></section>';
    main.querySelector('#forma-profile-back').onclick=()=>render('profile');bindPage();
  }
  function profileReminders() {
    const saved=readJSON('forma-meal-reminders',{enabled:false,times:{breakfast:'08:00',lunch:'13:00',snack:'16:00',dinner:'19:00'}});
    const rows=[['breakfast','Завтрак'],['lunch','Обед'],['snack','Перекус'],['dinner','Ужин']];
    main.innerHTML='<section class="forma-page-intro"><button class="forma-back" id="forma-profile-back">← Профиль</button><p class="eyebrow">ТВОЙ РИТМ</p><h1>Напоминания</h1><p class="muted">Выбери удобное время для каждого приёма пищи.</p></section><form id="forma-reminders-form" class="forma-card forma-product-form"><label class="forma-reminder-toggle"><span><b>Напоминания включены</b><small>Сохраняет выбранное расписание на этом устройстве.</small></span><input type="checkbox" name="enabled" '+(saved.enabled?'checked':'')+'></label>'+rows.map(([key,label])=>'<label class="forma-reminder-time">'+label+'<input type="time" name="'+key+'" value="'+esc(saved.times?.[key]||'08:00')+'"></label>').join('')+'<button class="forma-primary">Сохранить расписание</button><p class="forma-footnote">Пока это расписание внутри приложения. Автоматические push-уведомления, когда FORMA закрыта, потребуют отдельного подключения Telegram-бота/сервиса отправки.</p></form>';
    const form=main.querySelector('#forma-reminders-form');form.addEventListener('submit',e=>{e.preventDefault();const d=new FormData(form);const value={enabled:form.elements.enabled.checked,times:Object.fromEntries(rows.map(([key])=>[key,String(d.get(key)||'')]))};storage.setItem('forma-meal-reminders',JSON.stringify(value));toast('Расписание сохранено');render('profile');});
    main.querySelector('#forma-profile-back').onclick=()=>render('profile');
  }
  function profileFavorites() {
    const items=recipeCatalog.filter(r=>favoriteRecipes.has(String(r.id)));
    main.innerHTML='<section class="forma-page-intro"><button class="forma-back" id="forma-profile-back">← Профиль</button><p class="eyebrow">ТВОЯ КОЛЛЕКЦИЯ</p><h1>Избранное</h1><p class="muted">Рецепты, которые ты сохранила.</p></section>'+(items.length?'<div class="forma-cook-grid">'+items.map(recipeCardHTML).join('')+'</div>':'<section class="forma-card forma-chart-empty"><b>Пока здесь пусто</b><small>Нажимай на сердечко в карточке рецепта, чтобы сохранить его здесь.</small><button class="forma-primary" data-action="recipes">Открыть рецепты</button></section>');
    main.querySelector('#forma-profile-back').onclick=()=>render('profile');bindPage();
    main.querySelectorAll('[data-recipe-open]').forEach(card=>card.addEventListener('click',()=>recipeDetail(card.dataset.recipeOpen)));
    main.querySelectorAll('[data-recipe-fav]').forEach(btn=>btn.addEventListener('click',e=>{e.stopPropagation();const rid=String(btn.dataset.recipeFav);favoriteRecipes.delete(rid);storage.setItem('forma-recipe-favorites',JSON.stringify([...favoriteRecipes]));profileFavorites();}));
  }
  function subscriptionPage() {
    const sub=state.subscription||{}, active=hasPro(), support=hasSupportPlan();
    const expires=sub.expires_at?new Date(sub.expires_at).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'}):'—';
    main.innerHTML='<section class="forma-page-intro"><button class="forma-back" id="forma-subscription-back">← Профиль</button><p class="eyebrow">FORMA · ПОДПИСКА</p><h1>Больше возможностей</h1><p class="muted">Выбери формат, который подходит тебе.</p></section>'+(active?'<section class="forma-card forma-subscription-active"><p class="eyebrow">ТВОЙ ТАРИФ</p><h2>'+(support?'FORMA PRO + личная поддержка':'FORMA PRO')+'</h2><p>Подписка активна до '+expires+'.</p>'+(support?'<div class="forma-subscription-info-date"><span>'+(state.isAdmin?'Доступ к обращениям':'Личных обращений осталось')+'</span><b>'+(state.isAdmin?'Безлимит':Number(sub.support_questions_remaining||0))+'</b></div>':'')+'</section>':'')+(active&&sub.is_recurring?'<section class="forma-card forma-subscription-active"><p>Автопродление включено.</p><button class="forma-secondary" data-cancel-pro>Отключить автопродление</button></section>':'')+'<section class="forma-card forma-pro-plan"><p class="eyebrow">ОСНОВНЫЕ ВОЗМОЖНОСТИ</p><h2>FORMA PRO</h2><div class="forma-pro-price">450 ⭐ <small>/ 30 дней</small></div><ul><li>Анализ динамики веса и обхватов</li><li>Рекомендации по корректировке КБЖУ</li><li>Полный каталог рецептов</li><li>Подробный анализ изменений за период</li></ul><button class="forma-primary" data-buy-plan="pro" '+(active?'disabled':'')+'>'+(active?'Уже подключено':'Подключить за 450 ⭐')+' <span>→</span></button></section>'+'<section class="forma-card forma-pro-plan"><p class="eyebrow">БОЛЬШЕ ПОДДЕРЖКИ</p><h2>FORMA PRO + личные обращения</h2><div class="forma-pro-price">700 ⭐ <small>/ 30 дней</small></div><ul><li>Все возможности FORMA PRO</li><li>4 личных обращения специалисту каждый месяц</li><li>История переписки в приложении</li></ul><button class="forma-primary" data-buy-plan="pro_support" '+(active?'disabled':'')+'>'+(active?(support?'Уже подключено':'Доступно после окончания текущей подписки'):'Подключить за 700 ⭐')+' <span>→</span></button></section>'+(support?'<section class="forma-card forma-pro-plan"><p class="eyebrow">ДОПОЛНИТЕЛЬНО</p><h2>Ещё одно обращение</h2><div class="forma-pro-price">150 ⭐</div><p>Добавляет один вопрос к твоему лимиту личных обращений.</p><button class="forma-secondary" data-buy-plan="extra_question">Купить одно обращение</button></section>':'')+'<p class="forma-footnote">Оплата проходит через Telegram Stars. Подписка продлевается автоматически каждые 30 дней.</p>';
    const back=main.querySelector('#forma-subscription-back');if(back)back.onclick=()=>render('profile');bindPage();
  }
  async function cancelProRenewal(button) {
    if(!confirm('Отключить автоматическое продление? Подписка останется активной до оплаченной даты.'))return;
    if(button)button.disabled=true;
    try {
      await api('cancel_pro_subscription');
      toast('Автопродление отключено. Доступ сохранится до конца оплаченного периода.');
      await hydrate();
    } catch(error) {
      toast('Не удалось отключить автопродление. Попробуй позже.');
      if(button)button.disabled=false;
    }
  }
  async function buyPlan(planCode, button) {
    if(!initData || !tg?.openInvoice){toast('Оплата доступна при открытии FORMA через Telegram.');return;}
    if(button)button.disabled=true;
    try {
      const invoice=await api('create_pro_invoice',{plan_code:planCode});
      if(!invoice?.invoice_url)throw new Error('invoice_missing');
      tg.openInvoice(invoice.invoice_url, async status=>{
        if(status==='paid'){toast('Оплата прошла. Обновляем доступ…');await hydrate();}
        else if(status==='failed')toast('Не удалось провести оплату. Попробуй ещё раз.');
        else if(status==='cancelled')toast('Оплата отменена.');
        if(button)button.disabled=false;
      });
    } catch(error) {
      const msg=String(error?.message||'');
      toast(msg.includes('pro_already_active')?'Подписка уже активна.':msg.includes('payment_webhook_not_configured')?'Оплата пока не настроена.':msg?'Ошибка оплаты: '+msg.slice(0,110):'Не удалось создать счёт. Попробуй позже.');
      if(button)button.disabled=false;
    }
  }
  async function adminPage() {
    main.innerHTML = '<section class="forma-page-intro"><button class="forma-back" id="forma-admin-back">← Профиль</button><p class="eyebrow">FORMA · УПРАВЛЕНИЕ</p><h1>Администрирование</h1><p class="muted">Загружаем статистику и пользователей…</p></section>';
    main.querySelector('#forma-admin-back').onclick=()=>render('profile');
    try {
      const result = await api('admin_overview');
      if (!result || !Array.isArray(result.users)) throw new Error('admin_data_unavailable');
      const stats = result.stats || {};
      const metric = (value) => value == null ? '—' : fmt(Number(value));
      const statItems = [
        ['Пользователи', stats.total_users ?? result.total_returned ?? result.users.length],
        ['Заполнили цели', stats.users_with_goals],
        ['Записи в дневниках', stats.diary_entries],
        ['Записи веса', stats.weight_logs],
        ['Блюда в планах', stats.meal_plans],
      ];
      const availableStats = statItems.filter(([label,value]) => value != null);
      const statsHtml = '<section class="forma-admin-stats">'+availableStats.map(([label,value])=>'<article class="forma-admin-stat"><span>'+esc(label)+'</span><b>'+metric(value)+'</b></article>').join('')+'</section>';
      const usersHtml = result.users.length
        ? result.users.map(u=>{
          const fullName=[u.first_name,u.last_name].filter(Boolean).join(' ')||'Без имени';
          const searchText=[fullName,u.username,u.telegram_id].filter(Boolean).join(' ').toLowerCase();
          return '<article class="forma-history-row" data-admin-user data-search="'+esc(searchText)+'"><span><b>'+esc(fullName)+'</b>'+(u.username?' <small>@'+esc(u.username)+'</small>':'')+'<small style="display:block">ID: '+esc(u.telegram_id)+'</small></span><span class="forma-admin-user-date">'+esc((u.updated_at||'').slice(0,10)||'—')+'</span></article>';
        }).join('')
        : '<p class="muted">Пока нет пользователей.</p>';
      main.innerHTML = '<section class="forma-page-intro"><button class="forma-back" id="forma-admin-back">← Профиль</button><p class="eyebrow">FORMA · УПРАВЛЕНИЕ</p><h1>Администрирование</h1><p class="muted">Общая статистика приложения</p></section>'+statsHtml+'<section class="forma-card forma-settings forma-admin-pro-card"><button data-action="admin-subscriptions"><span><b>Подписки PRO</b><small>Выдача, продление и отключение доступа</small></span><i>›</i></button></section><section class="forma-card forma-admin-users-card"><div class="forma-card-head"><div><p class="eyebrow">АККАУНТЫ</p><h2>Пользователи</h2><p class="muted" id="forma-admin-user-count">Показаны '+fmt(result.users.length)+' аккаунтов</p></div></div><label class="forma-admin-search-label">Поиск по имени, username или Telegram ID<input id="forma-admin-search" type="search" placeholder="Начни вводить для поиска…" autocomplete="off"></label><div id="forma-admin-user-list">'+usersHtml+'</div></section><p class="forma-footnote">Список показывает последние аккаунты, загруженные из базы данных. Административный доступ проверяется сервером.</p>';
      main.querySelector('#forma-admin-back').onclick=()=>render('profile');
      main.querySelector('[data-action="admin-subscriptions"]').onclick=()=>adminSubscriptionsPage();
      const search=main.querySelector('#forma-admin-search');
      search?.addEventListener('input',()=>{
        const query=search.value.trim().toLowerCase();
        let visible=0;
        main.querySelectorAll('[data-admin-user]').forEach(row=>{
          const match=!query||row.dataset.search.includes(query);
          row.hidden=!match;
          if(match)visible++;
        });
        const count=main.querySelector('#forma-admin-user-count');
        if(count)count.textContent='Найдено '+fmt(visible)+' из '+fmt(result.users.length);
      });
    } catch (e) {
      main.innerHTML='<section class="forma-page-intro"><button class="forma-back" id="forma-admin-back">← Профиль</button><p class="eyebrow">FORMA · УПРАВЛЕНИЕ</p><h1>Не удалось загрузить</h1><p class="muted">Проверь подключение или права администратора.</p></section>';
      main.querySelector('#forma-admin-back').onclick=()=>render('profile');
    }
  }
  async function adminSubscriptionsPage() {
    main.innerHTML = '<section class="forma-page-intro forma-admin-subscriptions-intro"><button class="forma-back" id="forma-subscriptions-back">← Администрирование</button><p class="eyebrow">FORMA · PRO</p><h1>Подписки</h1><p class="muted">Загружаем аккаунты и статусы…</p></section>';
    main.querySelector('#forma-subscriptions-back').onclick=()=>adminPage();
    try {
      const result = await api('admin_subscriptions');
      if (!result || !Array.isArray(result.users) || !Array.isArray(result.subscriptions)) throw new Error('subscriptions_unavailable');
      const subs = new Map(result.subscriptions.map(s=>[String(s.telegram_id),s]));
      const statusLabel = s => {
        if(!s) return 'Нет PRO';
        if(s.status==='cancelled') return 'Отключена';
        if(new Date(s.expires_at).getTime()<=Date.now()) return 'Истекла';
        return 'Активна';
      };
      const expiryLabel = s => s?.expires_at ? new Date(s.expires_at).toLocaleDateString('ru-RU') : '—';
      const rows = result.users.map(u=>{
        const id=String(u.telegram_id);
        const s=subs.get(id);
        const fullName=[u.first_name,u.last_name].filter(Boolean).join(' ')||'Без имени';
        const search=[fullName,u.username,id,statusLabel(s)].filter(Boolean).join(' ').toLowerCase();
        const active=s&&s.status==='active'&&new Date(s.expires_at).getTime()>Date.now();
        return '<article class="forma-subscription-row" data-subscription-user data-search="'+esc(search)+'"><div class="forma-subscription-user"><b>'+esc(fullName)+'</b>'+(u.username?' <small>@'+esc(u.username)+'</small>':'')+'<small>ID: '+esc(id)+'</small></div><div class="forma-subscription-meta"><span class="forma-subscription-status '+(active?'is-active':'')+'">'+esc(statusLabel(s))+'</span><small>До: '+esc(expiryLabel(s))+'</small></div><div class="forma-subscription-actions"><button type="button" data-sub-grant="'+esc(id)+'">+30 дней</button>'+(s?'<button type="button" class="is-muted" data-sub-revoke="'+esc(id)+'">Отключить</button>':'')+'</div></article>';
      }).join('');
      main.innerHTML = '<section class="forma-page-intro forma-admin-subscriptions-intro"><button class="forma-back" id="forma-subscriptions-back">← Администрирование</button><p class="eyebrow">FORMA · PRO</p><h1>Подписки</h1><p class="muted">Ручное управление доступом PRO</p></section><section class="forma-card forma-admin-form-card"><p class="eyebrow">ВЫДАТЬ ДОСТУП</p><form id="forma-subscription-grant-form" class="forma-product-form forma-subscription-form"><label>Telegram ID пользователя<input name="telegram_id" inputmode="numeric" pattern="[0-9]{1,24}" required placeholder="Например, 123456789"></label><div class="forma-nutrient-grid forma-subscription-fields"><label>Срок, дней<input name="days" type="number" min="1" max="3650" value="30" required></label><label>Комментарий<input name="note" maxlength="300" placeholder="Необязательно"></label></div><button class="forma-primary">Выдать / продлить PRO <span>→</span></button></form></section><section class="forma-card forma-admin-users-card"><div class="forma-card-head"><div><p class="eyebrow">АККАУНТЫ</p><h2>Статусы подписок</h2><p class="muted" id="forma-subscription-count">Пользователей: '+fmt(result.users.length)+'</p></div></div><label class="forma-admin-search-label">Поиск по имени или Telegram ID<input id="forma-subscription-search" type="search" placeholder="Найти пользователя…" autocomplete="off"></label><div id="forma-subscription-list">'+(rows||'<p class="muted">Пока нет пользователей.</p>')+'</div></section><p class="forma-footnote">Подписки сейчас выдаются вручную администратором. Автоматическая оплата и проверка доступа к PRO-функциям подключаются отдельно.</p>';
      main.querySelector('#forma-subscriptions-back').onclick=()=>adminPage();
      const form=main.querySelector('#forma-subscription-grant-form');
      form.addEventListener('submit',async e=>{
        e.preventDefault();
        const data=new FormData(form);
        const button=form.querySelector('button');
        if(button)button.disabled=true;
        try {
          await api('admin_set_subscription',{operation:'grant',telegram_id:String(data.get('telegram_id')||'').trim(),days:Number(data.get('days')),note:String(data.get('note')||'')});
          toast('Подписка PRO выдана');
          await adminSubscriptionsPage();
        } catch(err) {
          toast('Ошибка: '+String(err?.message||'неизвестная ошибка').slice(0,110));
          if(button)button.disabled=false;
        }
      });
      main.querySelectorAll('[data-sub-grant]').forEach(button=>button.addEventListener('click',async()=>{
        try { await api('admin_set_subscription',{operation:'grant',telegram_id:button.dataset.subGrant,days:30}); toast('Добавлено 30 дней PRO'); await adminSubscriptionsPage(); }
        catch(e){toast('Ошибка: '+String(e?.message||'неизвестная ошибка').slice(0,110));}
      }));
      main.querySelectorAll('[data-sub-revoke]').forEach(button=>button.addEventListener('click',async()=>{
        if(!confirm('Отключить подписку PRO для этого пользователя?'))return;
        try { await api('admin_set_subscription',{operation:'revoke',telegram_id:button.dataset.subRevoke}); toast('Подписка отключена'); await adminSubscriptionsPage(); }
        catch(e){toast('Не удалось отключить подписку');}
      }));
      const search=main.querySelector('#forma-subscription-search');
      search?.addEventListener('input',()=>{
        const q=search.value.trim().toLowerCase();let count=0;
        main.querySelectorAll('[data-subscription-user]').forEach(row=>{const match=!q||row.dataset.search.includes(q);row.hidden=!match;if(match)count++;});
        const label=main.querySelector('#forma-subscription-count');if(label)label.textContent='Найдено '+fmt(count)+' из '+fmt(result.users.length);
      });
    } catch(e) {
      main.innerHTML='<section class="forma-page-intro forma-admin-subscriptions-intro"><button class="forma-back" id="forma-subscriptions-back">← Администрирование</button><p class="eyebrow">FORMA · PRO</p><h1>Не удалось загрузить</h1><p class="muted">Проверь подключение или права администратора.</p></section>';
      main.querySelector('#forma-subscriptions-back').onclick=()=>adminPage();
    }
  }
  const supportTime = value => value ? new Date(value).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}) : '';
  function supportChatMessages() {
    if (!state.supportMessages.length) return '<div class="forma-chat-message assistant"><small>FORMA · ЛИЧНАЯ ПОДДЕРЖКА</small>Напиши свой вопрос. Он придёт в закрытый рабочий чат, а ответ специалиста появится здесь.</div>';
    return state.supportMessages.map(m => {
      const own = '<div class="forma-chat-message user"><small>Вы · '+esc(supportTime(m.created_at))+'</small>'+esc(m.message)+'</div>';
      if (m.admin_reply) return own+'<div class="forma-chat-message assistant"><small>Ответ · '+esc(supportTime(m.replied_at))+'</small>'+esc(m.admin_reply)+'</div>';
      if (m.status === 'failed') return own+'<div class="forma-chat-message assistant"><small>FORMA</small>Не удалось доставить сообщение. Попробуй отправить его ещё раз.</div>';
      return own+'<div class="forma-chat-message assistant"><small>FORMA</small>Вопрос отправлен. Как только специалист ответит, сообщение появится здесь.</div>';
    }).join('');
  }
  async function refreshSupportMessages(silent = false) {
    try {
      const result = await api('get_support_messages');
      if (Array.isArray(result?.messages)) {
        state.supportMessages = result.messages;
        const box = main.querySelector('#forma-chat-messages');
        if (box) {
          const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 70;
          box.innerHTML = supportChatMessages();
          if (nearBottom) box.scrollTop = box.scrollHeight;
        }
      }
    } catch (e) { if (!silent) toast('Не удалось обновить переписку'); }
  }
  function chat() {
    if(!hasSupportPlan()) return '<section class="forma-page-intro"><p class="eyebrow">ЛИЧНАЯ ПОДДЕРЖКА</p><h1>Разберём вместе.</h1><p class="muted">Личные обращения доступны в тарифе FORMA PRO + поддержка.</p></section><section class="forma-card forma-pro-lock"><h2>Личная поддержка специалиста</h2><p>В тариф входят 4 личных обращения к специалисту в месяц.</p><button class="forma-primary" data-action="setting-subscription">Подключить за 700 ⭐ <span>→</span></button></section>';
    const remaining=Number(state.subscription?.support_questions_remaining||0);
    return '<section class="forma-page-intro"><p class="eyebrow">ЛИЧНАЯ ПОДДЕРЖКА</p><h1>Давай разберёмся.</h1><p class="muted">Задай вопрос о питании, меню или своих результатах. Я отвечу лично.</p></section><section class="forma-card forma-support-quota"><span>'+(state.isAdmin?'ДОСТУП К ОБРАЩЕНИЯМ':'ОСТАЛОСЬ ОБРАЩЕНИЙ')+'</span><b>'+(state.isAdmin?'Безлимит':remaining)+'</b>'+(state.isAdmin?'':'<small>Лимит обновляется с продлением подписки.</small>')+(remaining===0&&!state.isAdmin?'<button class="forma-secondary" data-buy-plan="extra_question">Добавить обращение · 150 ⭐</button>':'')+'</section><section class="forma-chat-window" id="forma-chat-messages" aria-live="polite">'+supportChatMessages()+'</section><form id="forma-chat-form" class="forma-chat-form"><input name="message" maxlength="3500" placeholder="'+(remaining>0?'Напиши свой вопрос...':'Лимит обращений исчерпан')+'" autocomplete="off" required '+(remaining===0?'disabled':'')+'><button aria-label="Отправить" '+(remaining===0?'disabled':'')+'>↑</button></form><p class="forma-footnote">Переписка приватная: её видишь ты и специалист FORMA.</p>';
  }
  function render(tab) {
    app.classList.toggle('is-recipes', tab==='recipes');
    if (supportPoll) { clearInterval(supportPoll); supportPoll = null; }
    state.tab=tab; nav.forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
    if(tab==='home' && !state.goals) { onboarding(); return; }
    if(tab==='recipes'){recipesPage();return;}
    main.innerHTML=tab==='home'?home():tab==='diary'?diary():tab==='menu'?plan():tab==='body'?progress():tab==='profile'?profile():chat();
    bindPage();
    if(tab==='chat' && initData) {
      refreshSupportMessages(true).then(()=>{
        if(state.tab==='chat') {
          const form=main.querySelector('#forma-chat-form');
          if(form) form.scrollIntoView({behavior:'smooth',block:'end'});
        }
      });
      supportPoll = setInterval(()=>{ if(state.tab==='chat') refreshSupportMessages(true); },12000);
    }
  }
  function onboarding() {
    main.innerHTML=`<section class="forma-page-intro"><p class="eyebrow">НАЧНЁМ С ТЕБЯ</p><h1>Настроим FORMA.</h1><p class="muted">Несколько деталей — и мы рассчитаем ориентиры, от которых можно отталкиваться.</p></section>
    <form id="forma-onboarding-form" class="forma-card forma-product-form">
      <p class="eyebrow">ТВОЯ ЦЕЛЬ</p><label>Что хочешь изменить?<select name="goal_type"><option value="lose">Снизить вес</option><option value="gain">Набрать вес</option><option value="recomposition">Изменить состав тела</option><option value="maintain">Поддерживать вес</option><option value="healthier">Наладить питание</option></select></label>
      <div class="forma-nutrient-grid"><label>Возраст<input name="age" type="number" min="18" max="100" required placeholder="25"></label><label>Пол для расчёта<select name="sex"><option value="female">Женский</option><option value="male">Мужской</option><option value="other">Другое / не указывать</option></select></label>
      <label>Рост, см<input name="height_cm" type="number" min="100" max="250" step="0.1" required placeholder="170"></label><label>Текущий вес, кг<input name="current_weight_kg" type="number" min="20" max="400" step="0.1" required placeholder="75"></label>
      <label>Желаемый вес, кг<input name="target_weight_kg" type="number" min="20" max="400" step="0.1" placeholder="70"></label><label>Активность<select name="activity_level"><option value="sedentary">Преимущественно сижу</option><option value="light">Немного хожу, лёгкая активность</option><option value="moderate">Тренировки 3–5 раз в неделю</option><option value="high">Активно двигаюсь почти каждый день</option><option value="athlete">Высокая спортивная нагрузка</option></select></label></div>
      <button class="forma-primary">Рассчитать мои ориентиры <span>→</span></button><p class="forma-footnote">Это предварительная оценка, а не медицинское назначение. При беременности, заболеваниях или расстройствах пищевого поведения цели нужно согласовать со специалистом.</p>
    </form>`; bindPage();
  }
  function preferencesEditor() {
    const p=state.preferences||{};
    main.innerHTML=`<section class="forma-page-intro"><button class="forma-back" id="forma-back">← Профиль</button><p class="eyebrow">ТВОЙ ОБРАЗ ЖИЗНИ</p><h1>Питание и привычки</h1><p class="muted">Чтобы рекомендации учитывали твои вкусы, ограничения и время.</p></section>
    <form id="forma-preferences-form" class="forma-card forma-product-form">
      <label>Что предпочитаешь?<input name="dietary_preferences" value="${esc((p.dietary_preferences||[]).join(', '))}" placeholder="Например: обычное питание, больше овощей"></label>
      <label>Какие продукты исключить?<input name="excluded_foods" value="${esc((p.excluded_foods||[]).join(', '))}" placeholder="Например: грибы, свинина"></label>
      <label>Аллергии<input name="allergies" value="${esc((p.allergies||[]).join(', '))}" placeholder="Укажи через запятую"></label>
      <label>Сколько приёмов пищи удобно?<select name="meals_per_day"><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label>
      <label>Бюджет на продукты<select name="budget_level"><option value="low">Экономный</option><option value="medium">Средний</option><option value="flexible">Гибкий</option></select></label>
      <label>Сколько времени готовить?<select name="cooking_time"><option value="quick">До 20 минут</option><option value="medium">Около 30–45 минут</option><option value="flexible">Время не принципиально</option></select></label>
      <button class="forma-primary">Сохранить предпочтения <span>→</span></button>
    </form>`;
    const f=main.querySelector('#forma-preferences-form'); f.elements.meals_per_day.value=String(p.meals_per_day||3); f.elements.budget_level.value=p.budget_level||'medium'; f.elements.cooking_time.value=p.cooking_time||'quick';
    main.querySelector('#forma-back').onclick=()=>render('profile'); bindPage();
  }
  function goalsEditor() {
    const g=state.goals||{};
    main.innerHTML=`<section class="forma-page-intro"><button class="forma-back" id="forma-back">← Профиль</button><p class="eyebrow">ЛИЧНЫЕ ДАННЫЕ И ЦЕЛИ</p><h1>Мои ориентиры</h1><p class="muted">Измени параметры — мы пересчитаем дневные ориентиры.</p></section>
    <form id="forma-goals-form" class="forma-card forma-product-form">
      <label>Цель<select name="goal_type"><option value="lose">Снижение веса</option><option value="gain">Набор веса</option><option value="recomposition">Изменение состава тела</option><option value="maintain">Поддержание</option><option value="healthier">Наладить питание</option></select></label>
      <div class="forma-nutrient-grid"><label>Возраст<input name="age" type="number" min="18" max="100" required></label><label>Пол<select name="sex"><option value="female">Женский</option><option value="male">Мужской</option><option value="other">Другое / не указывать</option></select></label><label>Рост, см<input name="height_cm" type="number" min="100" max="250" step="0.1" required></label><label>Текущий вес, кг<input name="current_weight_kg" type="number" min="20" max="400" step="0.1" required></label><label>Желаемый вес, кг<input name="target_weight_kg" type="number" min="20" max="400" step="0.1"></label><label>Активность<select name="activity_level"><option value="sedentary">Низкая</option><option value="light">Лёгкая</option><option value="moderate">Средняя</option><option value="high">Высокая</option><option value="athlete">Спортивная</option></select></label></div>
      <button class="forma-primary">Пересчитать и сохранить</button>
    </form>`;
    const f=main.querySelector('#forma-goals-form'); if(g.goal_type)f.elements.goal_type.value=g.goal_type;
    ['age','sex','height_cm','current_weight_kg','target_weight_kg','activity_level'].forEach(k=>{if(g[k]!=null)f.elements[k].value=g[k];});
    main.querySelector('#forma-back').onclick=()=>render('profile'); bindPage();
  }
  function toast(message) { let el=app.querySelector('.toast'); if(!el){el=document.createElement('div');el.className='toast';app.append(el);} el.textContent=message;el.classList.add('visible');setTimeout(()=>el.classList.remove('visible'),2200); }
  function bindPage() {
    main.querySelectorAll('[data-action],[data-go]').forEach(b=>b.addEventListener('click',()=>action(b.dataset.action||b.dataset.go)));
    main.querySelectorAll('[data-buy-plan]').forEach(b=>b.addEventListener('click',()=>buyPlan(b.dataset.buyPlan,b)));
    main.querySelectorAll('[data-cancel-pro]').forEach(b=>b.addEventListener('click',()=>cancelProRenewal(b)));
    main.querySelectorAll('[data-plan-date]').forEach(b=>b.addEventListener('click',()=>{state.planDate=b.dataset.planDate;state.planMonth=state.planDate.slice(0,7);render('menu');}));
    main.querySelectorAll('[data-plan-month]').forEach(b=>b.addEventListener('click',()=>{const d=new Date((state.planMonth||localDate(new Date()).slice(0,7))+'-01T12:00:00');d.setMonth(d.getMonth()+Number(b.dataset.planMonth));state.planMonth=localDate(d).slice(0,7);const day=Math.min(Number(state.planDate.slice(8,10))||1,new Date(d.getFullYear(),d.getMonth()+1,0).getDate());state.planDate=localDate(new Date(d.getFullYear(),d.getMonth(),day));render('menu');}));
    main.querySelectorAll('[data-plan-remove]').forEach(b=>b.addEventListener('click',async()=>{const id=b.dataset.planRemove;state.plans=state.plans.filter(p=>String(p.id)!==String(id));storage.setItem('forma-plans',JSON.stringify(state.plans));render('menu');if(/^[0-9a-f-]{36}$/i.test(id)){try{await api('delete_plan',{id});}catch(e){toast('Не удалось синхронизировать удаление');}}}));
    main.querySelectorAll('[data-remove]').forEach(b=>b.addEventListener('click',async e=>{e.preventDefault();e.stopPropagation();const id=String(b.dataset.remove||'');const item=state.meals.find(m=>String(m.id||'')===id);if(!item)return;b.disabled=true;try{if(/^[0-9a-f-]{36}$/i.test(id))await api('delete_entry',{id});state.meals=state.meals.filter(m=>m!==item);storage.setItem('forma-meals',JSON.stringify(state.meals));render(state.tab);toast('Запись удалена');}catch(err){b.disabled=false;toast('Не удалось удалить запись. Попробуй ещё раз.');}}));
    main.querySelectorAll('[data-diary-shift]').forEach(b=>b.addEventListener('click',()=>{const d=new Date(state.diaryDate+'T12:00:00');d.setDate(d.getDate()+Number(b.dataset.diaryShift));const next=localDate(d);if(next<=localDate(new Date())){state.diaryDate=next;render('diary');}}));
    const diaryDateInput=main.querySelector('#forma-diary-date');if(diaryDateInput)diaryDateInput.addEventListener('change',()=>{if(diaryDateInput.value&&diaryDateInput.value<=localDate(new Date())){state.diaryDate=diaryDateInput.value;render('diary');}});
    const rf=main.querySelector('#forma-recipe-form');if(rf)rf.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(rf),recipe={title:String(d.get('title')).trim(),ingredients:String(d.get('ingredients')||''),instructions:String(d.get('instructions')||''),kcal:Number(d.get('kcal')||0),protein_g:Number(d.get('protein_g')||0),fat_g:Number(d.get('fat_g')||0),carbs_g:Number(d.get('carbs_g')||0)};try{const saved=await api('save_recipe',recipe);if(saved?.recipe){state.recipes.unshift(saved.recipe);toast('Рецепт сохранён в аккаунте');}else{recipe.id='recipe-'+Date.now();state.recipes.unshift(recipe);toast('Рецепт сохранён на устройстве');}}catch(e){recipe.id='recipe-'+Date.now();state.recipes.unshift(recipe);toast('Сохранено на устройстве; синхронизация не удалась');}storage.setItem('forma-recipes',JSON.stringify(state.recipes));recipesPage();});
    main.querySelectorAll('[data-recipe-remove]').forEach(b=>b.addEventListener('click',async()=>{const id=b.dataset.recipeRemove;state.recipes=state.recipes.filter(x=>String(x.id)!==String(id));storage.setItem('forma-recipes',JSON.stringify(state.recipes));recipesPage();if(/^[0-9a-f-]{36}$/i.test(String(id))){try{await api('delete_recipe',{id});}catch(e){toast('Не удалось синхронизировать удаление');}}}));
    main.querySelectorAll('[data-recipe-plan]').forEach(b=>b.addEventListener('click',async()=>{const r=state.recipes.find(x=>x.id===b.dataset.recipePlan);if(!r)return;const payload={plan_date:state.planDate||localDate(new Date()),meal_type:'lunch',title:r.title,description:r.ingredients+(r.instructions?' · '+r.instructions:''),kcal:r.kcal,protein_g:r.protein_g,fat_g:r.fat_g,carbs_g:r.carbs_g};try{const saved=await api('save_plan',payload);state.plans.push(saved?.plan||{...payload,id:'local-'+Date.now()});toast(saved?'Добавлено в план':'Добавлено в план на устройстве');}catch(e){state.plans.push({...payload,id:'local-'+Date.now()});toast('Добавлено в план на устройстве');}storage.setItem('forma-plans',JSON.stringify(state.plans));render('menu');}));
    const sf=main.querySelector('#forma-shopping-form');if(sf)sf.addEventListener('submit',async e=>{e.preventDefault();const name=String(new FormData(sf).get('item')||'').trim();if(name){const item={name,done:false};try{const saved=await api('save_shopping_item',item);if(saved?.item){state.shopping.push(saved.item);toast('Добавлено в список аккаунта');}else{item.id='shop-'+Date.now();state.shopping.push(item);}}catch(err){item.id='shop-'+Date.now();state.shopping.push(item);toast('Сохранено на устройстве; синхронизация не удалась');}storage.setItem('forma-shopping',JSON.stringify(state.shopping));shoppingList();}});
    main.querySelectorAll('[data-shopping-toggle]').forEach(b=>b.addEventListener('change',async()=>{const item=state.shopping.find(x=>String(x.id)===String(b.dataset.shoppingToggle));if(item){item.done=b.checked;storage.setItem('forma-shopping',JSON.stringify(state.shopping));try{await api('save_shopping_item',item);}catch(e){toast('Изменение сохранено локально; синхронизация не удалась');}}shoppingList();}));
    main.querySelectorAll('[data-shopping-remove]').forEach(b=>b.addEventListener('click',async()=>{const id=b.dataset.shoppingRemove;state.shopping=state.shopping.filter(x=>String(x.id)!==String(id));storage.setItem('forma-shopping',JSON.stringify(state.shopping));shoppingList();if(/^[0-9a-f-]{36}$/i.test(String(id))){try{await api('delete_shopping_item',{id});}catch(e){toast('Не удалось синхронизировать удаление');}}}));
    const saveGoalForm=async form=>{const d=new FormData(form),g=Object.fromEntries(d.entries());['age','height_cm','current_weight_kg','target_weight_kg'].forEach(k=>g[k]=g[k]===''?null:Number(g[k]));Object.assign(g,calculateTargets(g));state.goals=g;applyGoals(g);storage.setItem('forma-goals',JSON.stringify(g));try{const saved=await api('save_goals',g);toast(saved?'Цели сохранены в аккаунте':'Цели сохранены на устройстве');}catch(e){toast('Сохранено на устройстве; синхронизация не удалась');}render('home');};
    const of=main.querySelector('#forma-onboarding-form');if(of)of.addEventListener('submit',e=>{e.preventDefault();saveGoalForm(of);});
    const gf=main.querySelector('#forma-goals-form');if(gf)gf.addEventListener('submit',e=>{e.preventDefault();saveGoalForm(gf);});
    const pf=main.querySelector('#forma-preferences-form');if(pf)pf.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(pf),split=k=>String(d.get(k)||'').split(',').map(x=>x.trim()).filter(Boolean);state.preferences={dietary_preferences:split('dietary_preferences'),excluded_foods:split('excluded_foods'),allergies:split('allergies'),meals_per_day:Number(d.get('meals_per_day')),budget_level:d.get('budget_level'),cooking_time:d.get('cooking_time')};storage.setItem('forma-preferences',JSON.stringify(state.preferences));try{const saved=await api('save_preferences',state.preferences);toast(saved?'Предпочтения сохранены':'Сохранено на устройстве');}catch(e){toast('Сохранено на устройстве; синхронизация не удалась');}render('profile');});
    const plf=main.querySelector('#forma-plan-form');if(plf)plf.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(plf),payload={plan_date:d.get('plan_date'),meal_type:d.get('meal_type'),title:String(d.get('title')).trim(),description:d.get('description'),kcal:Number(d.get('kcal')||0),protein_g:Number(d.get('protein_g')||0),fat_g:Number(d.get('fat_g')||0),carbs_g:Number(d.get('carbs_g')||0)};try{const saved=await api('save_plan',payload);if(saved?.plan)state.plans.push(saved.plan);else state.plans.push({...payload,id:'local-'+Date.now()});toast(saved?'Блюдо сохранено в аккаунте':'Блюдо сохранено на устройстве');}catch(e){state.plans.push({...payload,id:'local-'+Date.now()});toast('Сохранено на устройстве; синхронизация не удалась');}storage.setItem('forma-plans',JSON.stringify(state.plans));state.planDate=payload.plan_date;render('menu');});
    main.querySelectorAll('[data-progress-open]').forEach(b=>b.addEventListener('click',()=>{state.progressView=b.dataset.progressOpen;state.editingWeightId=null;state.editingMeasurementId=null;render('body');}));
    main.querySelectorAll('[data-progress-back]').forEach(b=>b.addEventListener('click',()=>{state.progressView='overview';state.editingWeightId=null;state.editingMeasurementId=null;render('body');}));
    const wf=main.querySelector('#forma-weight-form');if(wf)wf.addEventListener('submit',async e=>{
      e.preventDefault();const d=new FormData(wf),weight=Number(d.get('weight_kg')),measured_at=String(d.get('measured_at')||localDate(new Date())),id=String(state.editingWeightId||'');
      if(!Number.isFinite(weight)||weight<20||weight>400)return toast('Проверь значение веса');
      try{
        let saved=null;
        if(id&&/^[0-9a-f-]{36}$/i.test(id))saved=await api('update_weight',{id,weight_kg:weight,measured_at});
        else if(!id)saved=await api('save_weight',{weight_kg:weight,measured_at});
        const row={...(state.weights.find(x=>String(x.id)===id)||{}),...(saved?.id? saved:{}),id:saved?.id||id||('local-'+Date.now()),measured_at,weight_kg:weight};
        state.weights=state.weights.filter(x=>String(x.id)!==id&&x.measured_at!==measured_at);state.weights.push(row);state.weights.sort((a,b)=>String(b.measured_at).localeCompare(String(a.measured_at)));
        state.weight=String(state.weights[0]?.weight_kg??weight);storage.setItem('forma-weights',JSON.stringify(state.weights));storage.setItem('forma-weight',state.weight);state.editingWeightId=null;
        toast(initData?'Измерение сохранено в аккаунте':'Измерение сохранено на устройстве');render('body');
      }catch(err){toast('Не удалось сохранить. Попробуй ещё раз.');}
    });
    const mf=main.querySelector('#forma-measure-form');if(mf)mf.addEventListener('submit',async e=>{
      e.preventDefault();const d=new FormData(mf),measured_at=String(d.get('measured_at')||localDate(new Date())),id=String(state.editingMeasurementId||''),payload={measured_at};
      for(const key of ['waist_cm','abdomen_cm','hips_cm','chest_cm','under_bust_cm','thigh_cm','arm_cm'])payload[key]=String(d.get(key)||'').trim()||null;
      if(!Object.keys(payload).some(k=>k.endsWith('_cm')&&payload[k]!==null))return toast('Заполни хотя бы один обхват');
      try{
        let saved=null;
        if(id&&/^[0-9a-f-]{36}$/i.test(id))saved=await api('update_body_measurement',{...payload,id});
        else if(!id)saved=await api('save_body_measurement',payload);
        const row={...(state.measurements.find(x=>String(x.id)===id)||{}),...(saved?.measurement||{}),...payload,id:saved?.measurement?.id||id||('local-'+Date.now())};
        state.measurements=state.measurements.filter(x=>String(x.id)!==id&&x.measured_at!==measured_at);state.measurements.push(row);state.measurements.sort((a,b)=>String(b.measured_at).localeCompare(String(a.measured_at)));
        storage.setItem('forma-measurements',JSON.stringify(state.measurements));state.editingMeasurementId=null;
        toast(initData?'Замеры сохранены в аккаунте':'Замеры сохранены на устройстве');render('body');
      }catch(err){toast('Не удалось сохранить замеры. Проверь дату и значения.');}
    });
    main.querySelectorAll('[data-weight-edit]').forEach(b=>b.addEventListener('click',()=>{state.editingWeightId=b.dataset.weightEdit;state.editingMeasurementId=null;render('body');}));
    main.querySelectorAll('[data-weight-cancel]').forEach(b=>b.addEventListener('click',()=>{state.editingWeightId=null;render('body');}));
    main.querySelectorAll('[data-weight-delete]').forEach(b=>b.addEventListener('click',async()=>{const id=b.dataset.weightDelete;if(!confirm('Удалить это измерение веса?'))return;try{if(/^[0-9a-f-]{36}$/i.test(id))await api('delete_weight',{id});state.weights=state.weights.filter(x=>String(x.id)!==id);state.weights.sort((a,b)=>String(b.measured_at).localeCompare(String(a.measured_at)));state.weight=String(state.weights[0]?.weight_kg||'');storage.setItem('forma-weights',JSON.stringify(state.weights));storage.setItem('forma-weight',state.weight);render('body');toast('Измерение удалено');}catch(err){toast('Не удалось удалить запись');}}));
    main.querySelectorAll('[data-measure-edit]').forEach(b=>b.addEventListener('click',()=>{state.editingMeasurementId=b.dataset.measureEdit;state.editingWeightId=null;render('body');}));
    main.querySelectorAll('[data-measure-cancel]').forEach(b=>b.addEventListener('click',()=>{state.editingMeasurementId=null;render('body');}));
    main.querySelectorAll('[data-measure-delete]').forEach(b=>b.addEventListener('click',async()=>{const id=b.dataset.measureDelete;if(!confirm('Удалить эти замеры?'))return;try{if(/^[0-9a-f-]{36}$/i.test(id))await api('delete_body_measurement',{id});state.measurements=state.measurements.filter(x=>String(x.id)!==id);storage.setItem('forma-measurements',JSON.stringify(state.measurements));render('body');toast('Замеры удалены');}catch(err){toast('Не удалось удалить замеры');}}));
    const cf=main.querySelector('#forma-chat-form');if(cf)cf.addEventListener('submit',async e=>{
      e.preventDefault();
      const input=cf.elements.message, v=String(input.value||'').trim(), button=cf.querySelector('button');
      if(!v)return;
      if(button)button.disabled=true;
      try {
        const result=await api('send_support_message',{message:v});
        if(!result?.message)throw new Error('support_message_missing');
        cf.reset();
        await hydrate();
      } catch(err) { const reason=String(err?.message||''); toast(reason.includes('quota_exhausted')?'Лимит обращений закончился. Можно добавить вопрос за 150 ⭐.':reason.includes('support_plan_required')?'Для личных обращений нужен тариф PRO + поддержка.':'Не удалось отправить вопрос. Открой FORMA через Telegram и попробуй ещё раз.'); }
      finally { if(button)button.disabled=false; }
    });
    const foodSearch=main.querySelector('#forma-food-search');
    if(foodSearch)foodSearch.addEventListener('submit',async e=>{
      e.preventDefault();
      const query=String(new FormData(foodSearch).get('query')||'').trim();
      const results=main.querySelector('#forma-food-results'),button=foodSearch.querySelector('button');
      if(!query||query.length<2)return;
      if(Date.now()-lastFoodSearchAt<6000){toast('Подожди несколько секунд перед следующим поиском');return;}
      lastFoodSearchAt=Date.now();
      button.disabled=true;button.textContent='Ищем…';results.innerHTML='<p class="forma-footnote">Ищем продукты в базе…</p>';
      try{
        const data=await api('search_food',{query});
        if(!data?.products){results.innerHTML='<p class="forma-footnote">Поиск доступен при запуске приложения через Telegram. Ниже можно внести продукт вручную.</p>';return;}
        state.foodSearchResults=data.products;
        const nutrient=value=>value==null||!Number.isFinite(Number(value))?'—':fmt(Number(value));
        results.innerHTML=data.products.length?'<div class="forma-food-results">'+data.products.map((p,i)=>{return `<button type="button" class="forma-food-result" data-food-pick="${i}"><span><em class="forma-food-kind">${p.kind==='basic'?'Обычный продукт':'Брендовый товар'}</em><b>${esc(p.name)}</b>${p.brand?`<small>${esc(p.brand)}</small>`:''}${p.quantity?`<small>${esc(p.quantity)}</small>`:''}<small class="forma-food-macros">100 г · ${nutrient(p.kcal)} ккал · Б ${nutrient(p.p)} · Ж ${nutrient(p.f)} · У ${nutrient(p.c)}</small></span><i>Выбрать</i></button>`;}).join('')+'</div>':'<p class="forma-footnote">Подходящих продуктов с полным КБЖУ не нашлось. Попробуй другое название или внеси данные вручную.</p>';
      }catch(err){results.innerHTML='<p class="forma-footnote">Не удалось выполнить поиск. Попробуй ещё раз или заполни форму вручную.</p>';}
      finally{button.disabled=false;button.textContent='Найти';}
    });
    const foodResults=main.querySelector('#forma-food-results');
    if(foodResults)foodResults.addEventListener('click',e=>{
      const b=e.target.closest?.('[data-food-pick]');if(!b)return;
      const p=state.foodSearchResults[Number(b.dataset.foodPick)],form=main.querySelector('#forma-product-form');if(!p||!form)return;
      form.elements.name.value=p.name+(p.brand?' — '+p.brand:'');form.elements.kcal.value=p.kcal??'';form.elements.p.value=p.p??'';form.elements.f.value=p.f??'';form.elements.c.value=p.c??'';form.elements.state.value='label';
      form.scrollIntoView({behavior:'smooth',block:'start'});toast([p.p,p.f,p.c].some(v=>v==null)?'Данные перенесены. Заполни пропущенные значения по упаковке.':'Данные перенесены в форму. Проверь их перед сохранением.');
    });
    const pfm=main.querySelector('#forma-product-form');if(pfm)pfm.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(pfm);const grams=Number(d.get('grams')),factor=grams/100;const item={name:d.get('name'),type:d.get('type'),grams,kcal:Number(d.get('kcal'))*factor,p:Number(d.get('p'))*factor,f:Number(d.get('f'))*factor,c:Number(d.get('c'))*factor,weight_state:d.get('state')||'label',eaten_at:new Date(state.diaryDate+'T12:00:00').toISOString(),date:state.diaryDate};state.meals.push(item);storage.setItem('forma-meals',JSON.stringify(state.meals));render('diary');toast('Продукт добавлен в дневник');try{const saved=await api('save_entry',{food_name:item.name,meal_type:mealTypeToDb(item.type),grams:item.grams,kcal:item.kcal,protein_g:item.p,fat_g:item.f,carbs_g:item.c,weight_state:item.weight_state,source:'manual',eaten_at:item.eaten_at});if(saved?.entry){item.id=saved.entry.id;storage.setItem('forma-meals',JSON.stringify(state.meals));toast('Запись синхронизирована с аккаунтом');}}catch(err){toast('Запись сохранена на устройстве; синхронизация не удалась');}});
  }
  function action(a) {
    if(a==='diary'){render('diary');return;} if(a==='chat'){render('chat');return;} if(a==='weekly-plan'){render('menu');return;} if(a==='profile-macros'){profileMacros();return;} if(a==='profile-reminders'){profileReminders();return;} if(a==='profile-favorites'){profileFavorites();return;}
    if(a==='add-product'){productForm();return;} if(a==='add-plan'){planForm();return;}
    if(a==='settings-goals'){goalsEditor();return;} if(a==='settings-food'){preferencesEditor();return;}
    if(a==='shopping'){shoppingList();return;} if(a==='recipes'){recipesPage();return;} if(a==='add-recipe'){recipeForm();return;} if(a==='shopping-clear'){state.shopping=state.shopping.filter(x=>!x.done);storage.setItem('forma-shopping',JSON.stringify(state.shopping));shoppingList();return;}
    if(a==='admin'){adminPage();return;}
    if(a==='admin-subscriptions'){adminSubscriptionsPage();return;}
     if(a==='setting-subscription'){subscriptionPage();return;}
    if(a==='photo'||a==='barcode'){toast('Эта функция запланирована для следующего этапа');return;}
    toast('Этот экран добавим следующим этапом');
  }
  function planForm() {
    main.innerHTML=`<section class="forma-page-intro"><button class="forma-back" id="forma-back">← План</button><p class="eyebrow">ПЛАНИРОВАНИЕ</p><h1>Добавить блюдо</h1><p class="muted">Запиши блюдо и примерную пищевую ценность порции.</p></section>
    <form id="forma-plan-form" class="forma-card forma-product-form"><label>Дата<input name="plan_date" type="date" value="${state.planDate}" required></label><label>Приём пищи<select name="meal_type"><option value="breakfast">Завтрак</option><option value="lunch">Обед</option><option value="snack">Перекус</option><option value="dinner">Ужин</option></select></label><label>Название блюда<input name="title" placeholder="Например, омлет с овощами" maxlength="160" required></label><label>Комментарий / состав<textarea name="description" rows="3" placeholder="Ингредиенты или заметка"></textarea></label><div class="forma-form-divider">Пищевая ценность порции</div><div class="forma-nutrient-grid"><label>Ккал<input name="kcal" type="number" min="0" step="1" value="0"></label><label>Белки, г<input name="protein_g" type="number" min="0" step="0.1" value="0"></label><label>Жиры, г<input name="fat_g" type="number" min="0" step="0.1" value="0"></label><label>Углеводы, г<input name="carbs_g" type="number" min="0" step="0.1" value="0"></label></div><button class="forma-primary">Сохранить в план <span>→</span></button></form>`;
    main.querySelector('#forma-back').onclick=()=>render('menu');bindPage();
  }
  let lastFoodSearchAt = 0;
  function productForm() {
    state.foodSearchResults=[];
    main.innerHTML=`<section class="forma-page-intro"><button class="forma-back" id="forma-back">← Дневник</button><p class="eyebrow">ПОДРОБНАЯ ЗАПИСЬ</p><h1>Добавить продукт</h1><p class="muted">Найди продукт в базе или внеси данные с упаковки вручную.</p></section>
    <section class="forma-card forma-food-search"><form id="forma-food-search"><label for="forma-food-query">Поиск по продуктам</label><div class="forma-food-search-line"><input id="forma-food-query" name="query" minlength="2" maxlength="80" placeholder="Например, творог 5%, банан, йогурт..." required><button class="forma-primary">Найти</button></div></form><div id="forma-food-results" aria-live="polite"><p class="forma-footnote">Сначала показываем обычные продукты, затем товары брендов. КБЖУ указано на 100 г — проверяй значения по упаковке.</p></div></section>
    <form id="forma-product-form" class="forma-card forma-product-form"><div class="forma-card-head"><div><p class="eyebrow">РУЧНОЙ ВВОД</p><h2>Добавить самостоятельно</h2></div></div><label>Название продукта<input name="name" placeholder="Например, куриное филе" required></label><label>Приём пищи<select name="type"><option>Завтрак</option><option>Обед</option><option>Перекус</option><option>Ужин</option></select></label><label>Вес порции, г<input name="grams" type="number" min="1" max="5000" value="150" required></label><div class="forma-form-divider">Пищевая ценность на 100 г</div><div class="forma-nutrient-grid"><label>Калории, ккал<input name="kcal" type="number" min="0" step="0.1" placeholder="165" required></label><label>Белки, г<input name="p" type="number" min="0" step="0.1" placeholder="31" required></label><label>Жиры, г<input name="f" type="number" min="0" step="0.1" placeholder="3.6" required></label><label>Углеводы, г<input name="c" type="number" min="0" step="0.1" placeholder="0" required></label></div><label>Состояние продукта<select name="state"><option value="raw">Сырой вес</option><option value="cooked">Готовый вес</option><option value="label">Указано на упаковке</option></select></label><button class="forma-primary">Добавить в дневник <span>→</span></button><p class="forma-footnote">Пищевая ценность будет рассчитана пропорционально указанному весу.</p></form>`;
    main.querySelector('#forma-back').onclick=()=>render('diary');bindPage();
  }
  document.addEventListener('click',e=>{const b=e.target.closest('.nav-item');if(b){e.preventDefault();e.stopImmediatePropagation();render(b.dataset.tab);}},true);
  async function hydrate() {
    if (!initData) { render(state.tab); return; }
    try {
      const data = await api('bootstrap');
      state.profile = data.profile; state.subscription = data.subscription || {active:false}; state.isAdmin = data.is_admin === true; state.catalogRecipes = Array.isArray(data.catalog)?data.catalog:[]; refreshRecipeCatalog(); state.supportMessages = Array.isArray(data.support_messages) ? data.support_messages : []; if(state.isAdmin) api('admin_setup_support_webhook').catch(()=>{}); state.goals = data.goals || state.goals; state.preferences = data.preferences || state.preferences; state.weights = (data.weights && data.weights.length) ? data.weights : state.weights; state.measurements = Array.isArray(data.measurements) ? data.measurements : state.measurements; storage.setItem('forma-weights',JSON.stringify(state.weights)); storage.setItem('forma-measurements',JSON.stringify(state.measurements)); state.plans = (data.plans && data.plans.length) ? data.plans : state.plans; if(Array.isArray(data.recipes)){if(data.recipes.length){state.recipes=data.recipes;}else if(state.recipes.length){for(const r of [...state.recipes]){try{const saved=await api('save_recipe',r);if(saved?.recipe)r.id=saved.recipe.id;}catch(e){}}}} if(Array.isArray(data.shopping)){if(data.shopping.length){state.shopping=data.shopping;}else if(state.shopping.length){for(const item of [...state.shopping]){try{const saved=await api('save_shopping_item',item);if(saved?.item)item.id=saved.item.id;}catch(e){}}}} storage.setItem('forma-recipes',JSON.stringify(state.recipes)); storage.setItem('forma-shopping',JSON.stringify(state.shopping)); if(state.goals){applyGoals(state.goals);storage.setItem('forma-goals',JSON.stringify(state.goals));} if(state.preferences)storage.setItem('forma-preferences',JSON.stringify(state.preferences)); storage.setItem('forma-plans',JSON.stringify(state.plans));
      const catalogImageByTitle = new Map((data.catalog || []).filter(r => r?.title && r?.image_url).map(r => [String(r.title).trim().toLocaleLowerCase(), String(r.image_url)]));
      state.meals = (data.entries || []).map(row => ({
        id: row.id, eaten_at: row.eaten_at, date: row.eaten_at ? localDate(row.eaten_at) : localDate(new Date()), name: row.food_name, type: mealTypeFromDb(row.meal_type), grams: Number(row.grams),
        kcal: Number(row.kcal), p: Number(row.protein_g), f: Number(row.fat_g), c: Number(row.carbs_g), image_url: row.image_url || (row.source === 'recipe' ? catalogImageByTitle.get(String(row.food_name || '').trim().toLocaleLowerCase()) : null) || null
      }));
      if (state.weights.length) state.weight = String(state.weights[0].weight_kg);
      storage.setItem('forma-meals', JSON.stringify(state.meals));
      if (state.weight) storage.setItem('forma-weight', state.weight);
      render(state.tab);
    } catch (err) {
      const reason = String(err?.message || 'unknown_error').slice(0, 90);
      toast('Ошибка подключения: ' + reason);
    }
  }
  render('home');
  hydrate();
}
