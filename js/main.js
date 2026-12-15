(function(){
  'use strict';

  /* ── Custom cursor ── */
  const cd = document.getElementById('cd');
  const cr = document.getElementById('cr');
  const isFinePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  if(cd && cr && isFinePointer){
    let mx=-100,my=-100,rx=-100,ry=-100,rafId=null;
    function animCursor(){
      rx+=(mx-rx)*.16; ry+=(my-ry)*.16;
      cr.style.transform=`translate3d(${rx}px,${ry}px,0) translate(-50%,-50%)`;
      if(Math.abs(mx-rx)>0.2 || Math.abs(my-ry)>0.2){
        rafId=requestAnimationFrame(animCursor);
      } else {
        rx=mx; ry=my;
        cr.style.transform=`translate3d(${rx}px,${ry}px,0) translate(-50%,-50%)`;
        rafId=null;
      }
    }
    document.addEventListener('mousemove',e=>{
      mx=e.clientX; my=e.clientY;
      cd.style.transform=`translate3d(${mx}px,${my}px,0) translate(-50%,-50%)`;
      if(rx===-100){ rx=mx; ry=my; }
      if(!rafId) rafId=requestAnimationFrame(animCursor);
    },{passive:true});
    const hoverSelector = 'a,button,input[type="range"]';
    document.addEventListener('mouseover',e=>{
      if(e.target.closest(hoverSelector)){
        cr.style.width='48px'; cr.style.height='48px'; cr.style.opacity='.8';
      }
    },{passive:true});
    document.addEventListener('mouseout',e=>{
      const fromEl = e.target.closest(hoverSelector);
      const toEl = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest(hoverSelector) : null;
      if(fromEl && fromEl !== toEl){
        cr.style.width='32px'; cr.style.height='32px'; cr.style.opacity='.5';
      }
    },{passive:true});
  }

  /* ── Loader ── */
  const loader = document.getElementById('loader');
  if(loader){
    const hideLoader = () => loader.classList.add('out');
    if(document.readyState === 'loading'){
      document.addEventListener('DOMContentLoaded', () => setTimeout(hideLoader, 200), {once:true});
    } else {
      requestAnimationFrame(() => setTimeout(hideLoader, 150));
    }
    setTimeout(hideLoader, 700);
  }

  /* ── Day / night theme ── */
  const root=document.documentElement;
  const themeBtn=document.getElementById('themeToggle');
  const mnThemeBtn=document.getElementById('mnThemeToggle');
  const mnThemeLabel=mnThemeBtn?mnThemeBtn.querySelector('.theme-label'):null;

  function getSavedTheme(){
    try{ return localStorage.getItem('theme'); }catch(e){ return null; }
  }
  function saveTheme(theme){
    try{ localStorage.setItem('theme',theme); }catch(e){}
  }
  function applyTheme(theme){
    root.setAttribute('data-theme',theme);
    if(mnThemeLabel) mnThemeLabel.textContent = theme==='dark' ? 'Switch to day' : 'Switch to night';
  }
  function currentTheme(){
    return getSavedTheme()==='dark' ? 'dark' : 'light';
  }
  applyTheme(currentTheme());

  function toggleTheme(){
    const next = root.getAttribute('data-theme')==='dark' ? 'light' : 'dark';
    applyTheme(next);
    saveTheme(next);
  }
  if(themeBtn) themeBtn.addEventListener('click',toggleTheme);
  if(mnThemeBtn) mnThemeBtn.addEventListener('click',toggleTheme);

  /* ── Scroll progress bar, Navbar active link & Back to top ── */
  const sb = document.getElementById('sb');
  const nav = document.getElementById('navbar');
  const bt = document.getElementById('bt');
  const sections = Array.from(document.querySelectorAll('section[id]'));
  const navLinks = Array.from(document.querySelectorAll('.nl a'));
  let sectionOffsets = [];
  let maxScroll = 1;

  function measureLayout(){
    maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    sectionOffsets = sections.map(s => ({ id: s.id, top: s.offsetTop - 120 }));
  }
  measureLayout();
  window.addEventListener('resize', measureLayout, {passive:true});
  window.addEventListener('load', measureLayout, {once:true});
  if(typeof ResizeObserver !== 'undefined'){
    new ResizeObserver(measureLayout).observe(document.body);
  }

  let scrollTicking = false;
  function onScrollFrame(){
    scrollTicking = false;
    const y = window.scrollY;
    if(sb){
      const ratio = Math.min(1, Math.max(0, y / maxScroll));
      sb.style.transform = `scaleX(${ratio})`;
    }
    if(nav) nav.classList.toggle('scrolled', y > 50);
    if(bt) bt.classList.toggle('show', y > 400);
    let cur = '';
    for(let i=0; i<sectionOffsets.length; i++){
      if(y >= sectionOffsets[i].top) cur = sectionOffsets[i].id;
    }
    navLinks.forEach(l => l.classList.toggle('active', l.getAttribute('href') === '#' + cur));
  }
  window.addEventListener('scroll', () => {
    if(!scrollTicking){
      scrollTicking = true;
      requestAnimationFrame(onScrollFrame);
    }
  }, {passive:true});

  /* ── Footer year ── */
  const fyear = document.getElementById('fyear');
  if(fyear) fyear.textContent=new Date().getFullYear();

  /* ── Mobile nav ── */
  const mmbtn=document.getElementById('mmbtn');
  const mobnav=document.getElementById('mobnav');
  const mobclose=document.getElementById('mobclose');
  function closeMobNav(){
    if(mobnav && mobnav.classList.contains('open')){
      mobnav.classList.remove('open');
      document.body.style.overflow='';
    }
  }
  if(mmbtn && mobnav){
    mmbtn.addEventListener('click',()=>{ mobnav.classList.add('open'); document.body.style.overflow='hidden'; });
    mobnav.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMobNav));
  }
  if(mobclose) mobclose.addEventListener('click',closeMobNav);

  /* ── Back to top ── */
  if(bt) bt.addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'}));

  /* ── Smooth scroll ── */
  document.querySelectorAll('a[href^="#"]').forEach(a=>{
    a.addEventListener('click',function(e){
      const href=this.getAttribute('href');
      if(!href || href==='#') return;
      const t=document.querySelector(href);
      if(t){ e.preventDefault(); t.scrollIntoView({behavior:'smooth',block:'start'}); }
    });
  });

  /* ── Reveal on scroll ── */
  const revObs=new IntersectionObserver(entries=>{
    entries.forEach(en=>{ if(en.isIntersecting){ en.target.classList.add('up'); revObs.unobserve(en.target); }});
  },{threshold:.12,rootMargin:'0px 0px -40px 0px'});
  document.querySelectorAll('.rev').forEach(el=>revObs.observe(el));

  /* ── Contact form ── */
  const form=document.getElementById('contact-form');
  function vf(id,errId,fn){
    const el=document.getElementById(id),err=document.getElementById(errId);
    const ok=fn(el.value.trim());
    el.classList.toggle('err',!ok);
    err.style.display=ok?'none':'block';
    return ok;
  }
  if(form){
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      const n=vf('cf-name','name-err',v=>v.length>=2);
      const em=vf('cf-email','email-err',v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
      const m=vf('cf-message','message-err',v=>v.length>=10);
      if(!(n&&em&&m)) return;

      const submitBtn=form.querySelector('.contact-submit');
      submitBtn.disabled=true;
      const originalHTML=submitBtn.innerHTML;
      submitBtn.innerHTML='<span>Sending…</span>';

      try{
        const res=await fetch('https://api.web3forms.com/submit',{
          method:'POST',
          headers:{'Content-Type':'application/json',Accept:'application/json'},
          body:JSON.stringify(Object.fromEntries(new FormData(form)))
        });
        const data=await res.json();
        if(data.success){
          form.reset();
          const ok=document.getElementById('fok');
          ok.style.display='block';
          setTimeout(()=>ok.style.display='none',5000);
        }else{
          alert('Something went wrong sending your message. Please try emailing me directly at amit.y21c@gmail.com.');
        }
      }catch(err){
        alert('Something went wrong sending your message. Please try emailing me directly at amit.y21c@gmail.com.');
      }finally{
        submitBtn.disabled=false;
        submitBtn.innerHTML=originalHTML;
      }
    });
    form.querySelectorAll('input,textarea').forEach(el=>{
      el.addEventListener('input',()=>el.classList.remove('err'));
    });
  }


  /* ── Story Modal (Yoga & Research) ── */
  const openYogaBtn = document.getElementById('openYogaModal');
  const yogaModal = document.getElementById('yogaModal');
  const closeYogaBtn = document.getElementById('closeYogaModal');
  const modalBackdrop = document.getElementById('modalBackdrop');
  const paperDownloadBtn = document.getElementById('paperDownloadBtn');

  function openModal() {
    if (!yogaModal) return;
    yogaModal.removeAttribute('hidden');
    setTimeout(() => {
      if (!yogaModal.hasAttribute('hidden')) yogaModal.classList.add('active');
    }, 20);
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    if (!yogaModal) return;
    yogaModal.classList.remove('active');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!yogaModal.classList.contains('active')) yogaModal.setAttribute('hidden', '');
    }, 300);
  }

  if (openYogaBtn) openYogaBtn.addEventListener('click', openModal);
  if (closeYogaBtn) closeYogaBtn.addEventListener('click', closeModal);
  if (modalBackdrop) modalBackdrop.addEventListener('click', closeModal);

  if (paperDownloadBtn) {
    paperDownloadBtn.addEventListener('click', () => {
      fetch(paperDownloadBtn.getAttribute('href'), { method: 'HEAD' })
        .then(res => {
          if (!res.ok) {
            alert('Research paper is being prepared for download. You can also contact Amit directly at amit.y21c@gmail.com for a copy!');
          }
        })
        .catch(() => {});
    });
  }


  /* ── Chess Journey Modal ── */
  const openChessBtn = document.getElementById('openChessModal');
  const chessModal = document.getElementById('chessModal');
  const closeChessBtn = document.getElementById('closeChessModal');
  const chessModalBackdrop = document.getElementById('chessModalBackdrop');

  function openChess() {
    if (!chessModal) return;
    chessModal.removeAttribute('hidden');
    setTimeout(() => {
      if (!chessModal.hasAttribute('hidden')) chessModal.classList.add('active');
    }, 20);
    document.body.style.overflow = 'hidden';
  }

  function closeChess() {
    if (!chessModal) return;
    chessModal.classList.remove('active');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!chessModal.classList.contains('active')) chessModal.setAttribute('hidden', '');
    }, 300);
  }

  if (openChessBtn) openChessBtn.addEventListener('click', openChess);
  if (closeChessBtn) closeChessBtn.addEventListener('click', closeChess);
  if (chessModalBackdrop) chessModalBackdrop.addEventListener('click', closeChess);


  /* ── Sketch Gallery Modal & Filters ── */
  const openSketchBtn = document.getElementById('openSketchModal');
  const sketchModal = document.getElementById('sketchModal');
  const closeSketchBtn = document.getElementById('closeSketchModal');
  const sketchModalBackdrop = document.getElementById('sketchModalBackdrop');

  function openSketch() {
    if (!sketchModal) return;
    sketchModal.removeAttribute('hidden');
    setTimeout(() => {
      if (!sketchModal.hasAttribute('hidden')) sketchModal.classList.add('active');
    }, 20);
    document.body.style.overflow = 'hidden';
  }

  function closeSketch() {
    if (!sketchModal) return;
    sketchModal.classList.remove('active');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!sketchModal.classList.contains('active')) sketchModal.setAttribute('hidden', '');
    }, 300);
  }

  if (openSketchBtn) openSketchBtn.addEventListener('click', openSketch);
  if (closeSketchBtn) closeSketchBtn.addEventListener('click', closeSketch);
  if (sketchModalBackdrop) sketchModalBackdrop.addEventListener('click', closeSketch);

  // Sketch Filters
  const sfbBtns = document.querySelectorAll('.sfb-btn');
  const sketchCards = document.querySelectorAll('.sketch-card');
  sfbBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      sfbBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;
      sketchCards.forEach(card => {
        const match = filter === 'all' || card.dataset.category === filter;
        card.classList.toggle('hidden', !match);
      });
    });
  });


  /* ── Travel Journal Modal ── */
  const openTravelBtn = document.getElementById('openTravelModal');
  const travelModal = document.getElementById('travelModal');
  const closeTravelBtn = document.getElementById('closeTravelModal');
  const travelModalBackdrop = document.getElementById('travelModalBackdrop');

  function openTravel() {
    if (!travelModal) return;
    travelModal.removeAttribute('hidden');
    setTimeout(() => {
      if (!travelModal.hasAttribute('hidden')) travelModal.classList.add('active');
    }, 20);
    document.body.style.overflow = 'hidden';
  }

  function closeTravel() {
    if (!travelModal) return;
    travelModal.classList.remove('active');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!travelModal.classList.contains('active')) travelModal.setAttribute('hidden', '');
    }, 300);
  }

  if (openTravelBtn) openTravelBtn.addEventListener('click', openTravel);
  if (closeTravelBtn) closeTravelBtn.addEventListener('click', closeTravel);
  if (travelModalBackdrop) travelModalBackdrop.addEventListener('click', closeTravel);

  /* ── In-Page Gallery Lightbox (Sketches & Travel) ── */
  const lightbox = document.getElementById('galleryLightbox');
  const lightboxBackdrop = document.getElementById('lightboxBackdrop');
  const lightboxClose = document.getElementById('lightboxClose');
  const lightboxPrev = document.getElementById('lightboxPrev');
  const lightboxNext = document.getElementById('lightboxNext');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const lightboxDesc = document.getElementById('lightboxDesc');
  const lightboxCounter = document.getElementById('lightboxCounter');
  let lightboxItems = [];
  let lightboxIndex = 0;

  function renderLightbox() {
    if (!lightboxItems.length || !lightboxImg) return;
    const item = lightboxItems[lightboxIndex];
    lightboxImg.src = item.src;
    lightboxImg.alt = item.alt;
    if (lightboxTitle) lightboxTitle.textContent = item.title;
    if (lightboxDesc) lightboxDesc.textContent = item.desc;
    if (lightboxCounter) lightboxCounter.textContent = `${lightboxIndex + 1} / ${lightboxItems.length}`;
    const showNav = lightboxItems.length > 1;
    if (lightboxPrev) lightboxPrev.style.display = showNav ? 'flex' : 'none';
    if (lightboxNext) lightboxNext.style.display = showNav ? 'flex' : 'none';
  }

  function openLightbox(items, startIndex) {
    if (!lightbox || !items.length) return;
    lightboxItems = items;
    lightboxIndex = startIndex;
    renderLightbox();
    lightbox.removeAttribute('hidden');
    requestAnimationFrame(() => {
      if (!lightbox.hasAttribute('hidden')) lightbox.classList.add('active');
    });
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove('active');
    setTimeout(() => {
      if (!lightbox.classList.contains('active')) {
        lightbox.setAttribute('hidden', '');
        if (lightboxImg) lightboxImg.src = '';
      }
    }, 260);
  }

  function stepLightbox(delta) {
    if (lightboxItems.length <= 1) return;
    lightboxIndex = (lightboxIndex + delta + lightboxItems.length) % lightboxItems.length;
    renderLightbox();
  }

  function bindGalleryLinks(linkSelector, cardSelector, titleSelector, descSelector) {
    document.querySelectorAll(linkSelector).forEach(link => {
      link.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        const visibleCards = Array.from(document.querySelectorAll(cardSelector))
          .filter(card => !card.classList.contains('hidden'));
        const items = visibleCards.map(card => {
          const a = card.querySelector(linkSelector);
          const img = card.querySelector('img');
          const t = card.querySelector(titleSelector);
          const d = card.querySelector(descSelector);
          return {
            src: a ? a.getAttribute('href') : (img ? img.getAttribute('src') : ''),
            alt: img ? img.getAttribute('alt') || '' : '',
            title: t ? t.textContent.trim() : '',
            desc: d ? d.textContent.trim() : ''
          };
        });
        const clickedCard = link.closest(cardSelector);
        const startIdx = Math.max(0, visibleCards.indexOf(clickedCard));
        openLightbox(items, startIdx);
      });
    });
  }

  bindGalleryLinks('.sketch-link', '.sketch-card', '.sketch-meta h4', '.sketch-meta p');
  bindGalleryLinks('.travel-link', '.travel-card', '.travel-card-info h4', '.travel-card-info p');

  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightboxBackdrop) lightboxBackdrop.addEventListener('click', closeLightbox);
  if (lightboxPrev) lightboxPrev.addEventListener('click', () => stepLightbox(-1));
  if (lightboxNext) lightboxNext.addEventListener('click', () => stepLightbox(1));

  /* ── Unified keyboard handler for overlays & lightbox ── */
  document.addEventListener('keydown', (e) => {
    if (lightbox && lightbox.classList.contains('active')) {
      if (e.key === 'Escape') { closeLightbox(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); return; }
      return;
    }
    if (e.key !== 'Escape') return;
    closeMobNav();
    if (yogaModal && yogaModal.classList.contains('active')) { closeModal(); return; }
    if (chessModal && chessModal.classList.contains('active')) { closeChess(); return; }
    if (sketchModal && sketchModal.classList.contains('active')) { closeSketch(); return; }
    if (travelModal && travelModal.classList.contains('active')) { closeTravel(); return; }
    const magicBox = document.getElementById('magicBox');
    if (magicBox && magicBox.classList.contains('is-open')) {
      const mbClose = document.getElementById('mbClose');
      if (mbClose) mbClose.click();
    }
  });

})();
