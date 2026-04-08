
(function(){
  const STORAGE_KEY = 'bible_app_state_v1';
  const state = {
    bookOrder: window.BIBLE_BOOK_ORDER,
    translations: { KJV: window.KJV_BIBLE },
    currentTranslation: 'KJV',
    currentBook: 'John',
    currentChapter: 1,
    currentVerseRef: null,
    searchIndex: null,
    notes: {},
    highlights: {},
    savedVerses: [],
    voices: [],
    speechUnlocked: false,
  };

  const els = {};
  const $ = (id) => document.getElementById(id);

  document.addEventListener('DOMContentLoaded', init);

  function init(){
    bindEls();
    loadState();
    populateBookSelect();
    bindEvents();
    refreshChapterSelect();
    syncSelectors();
    renderChapter();
    renderSaved();
    renderNotesTab();
    renderOtto();
    primeVoices();
    registerSW();
  }

  function bindEls(){
    ['bookSelect','chapterSelect','translationSelect','chapterTitle','verseList','searchInput','searchBtn','searchStatus','searchResults','savedVerses','savedHighlights','allNotes','versePanel','panelRef','panelVerse','variantCard','crossRefs','noteInput','saveVerseBtn','saveNoteBtn','deleteNoteBtn','speakVerseBtn','closePanelBtn','prevChapterBtn','nextChapterBtn','speakChapterBtn','stopSpeechBtn','ottoVariantCount','ottoBookCount','ottoCurrentCount','ottoFindings','exportBtn','importInput','clearSpeechBtn'].forEach(id => els[id] = $(id));
    els.tabs = Array.from(document.querySelectorAll('.tab'));
    els.pages = Array.from(document.querySelectorAll('.page'));
    els.highlightBtns = Array.from(document.querySelectorAll('.highlight-btn'));
  }

  function bindEvents(){
    els.bookSelect.addEventListener('change', () => { state.currentBook = els.bookSelect.value; state.currentChapter = 1; refreshChapterSelect(); renderChapter(); });
    els.chapterSelect.addEventListener('change', () => { state.currentChapter = Number(els.chapterSelect.value); renderChapter(); });
    els.translationSelect.addEventListener('change', () => { state.currentTranslation = els.translationSelect.value; renderChapter(); saveState(); });
    els.prevChapterBtn.addEventListener('click', prevChapter);
    els.nextChapterBtn.addEventListener('click', nextChapter);
    els.speakChapterBtn.addEventListener('click', () => speakChapter());
    els.stopSpeechBtn.addEventListener('click', stopSpeech);
    els.searchBtn.addEventListener('click', doSearch);
    els.searchInput.addEventListener('keydown', (e) => { if(e.key === 'Enter') doSearch(); });
    els.closePanelBtn.addEventListener('click', closePanel);
    els.versePanel.addEventListener('click', (e) => { if(e.target === els.versePanel) closePanel(); });
    els.saveVerseBtn.addEventListener('click', toggleSaveCurrentVerse);
    els.saveNoteBtn.addEventListener('click', saveCurrentNote);
    els.deleteNoteBtn.addEventListener('click', deleteCurrentNote);
    els.speakVerseBtn.addEventListener('click', speakCurrentVerse);
    els.exportBtn.addEventListener('click', exportData);
    els.importInput.addEventListener('change', importData);
    els.clearSpeechBtn.addEventListener('click', () => { stopSpeech(); state.voices = []; primeVoices(true); });
    els.highlightBtns.forEach(btn => btn.addEventListener('click', () => setHighlight(btn.dataset.color)));
    els.tabs.forEach(tab => tab.addEventListener('click', () => switchTab(tab.dataset.tab)));
    bindSwipe();
  }

  function populateBookSelect(){
    els.bookSelect.innerHTML = state.bookOrder.map(book => `<option value="${escapeHtml(book)}">${escapeHtml(book)}</option>`).join('');
  }

  function refreshChapterSelect(){
    const chapters = Object.keys(state.translations[state.currentTranslation][state.currentBook] || {}).map(Number).sort((a,b)=>a-b);
    els.chapterSelect.innerHTML = chapters.map(ch => `<option value="${ch}">${ch}</option>`).join('');
    if(!chapters.includes(state.currentChapter)) state.currentChapter = chapters[0] || 1;
    syncSelectors();
  }

  function syncSelectors(){
    els.bookSelect.value = state.currentBook;
    els.chapterSelect.value = String(state.currentChapter);
    els.translationSelect.value = state.currentTranslation;
  }

  function getChapterData(book=state.currentBook, chapter=state.currentChapter){
    return state.translations[state.currentTranslation][book]?.[chapter] || state.translations[state.currentTranslation][book]?.[String(chapter)] || {};
  }

  function makeRef(book, chapter, verse){ return `${book} ${chapter}:${verse}`; }

  function renderChapter(){
    syncSelectors();
    const chapter = getChapterData();
    els.chapterTitle.textContent = `${state.currentBook} ${state.currentChapter}`;
    const entries = Object.keys(chapter).map(Number).sort((a,b)=>a-b);
    els.verseList.innerHTML = entries.map(num => renderVerseHtml(num, chapter[num])).join('');
    els.verseList.querySelectorAll('.verse').forEach(node => node.addEventListener('click', () => openVersePanel(Number(node.dataset.verse))));
    saveState();
    renderOtto();
  }

  function renderVerseHtml(num, text){
    const ref = makeRef(state.currentBook, state.currentChapter, num);
    const variant = window.LOCAL_VARIANTS[ref];
    const hl = state.highlights[ref];
    const classes = ['verse'];
    if(variant) classes.push(`variant-${variant.severity}`);
    if(hl) classes.push(`hl-${hl}`);
    return `<div class="${classes.join(' ')}" data-verse="${num}"><span class="vnum">${num}</span>${escapeHtml(text)}</div>`;
  }

  function openVersePanel(verseNum){
    const ref = makeRef(state.currentBook, state.currentChapter, verseNum);
    state.currentVerseRef = ref;
    const text = getChapterData()[verseNum] || getChapterData()[String(verseNum)] || '';
    els.panelRef.textContent = ref;
    els.panelVerse.textContent = text;
    renderVariantCard(ref);
    renderCrossRefs(ref);
    els.noteInput.value = state.notes[ref] || '';
    els.saveVerseBtn.textContent = state.savedVerses.includes(ref) ? 'Unsave verse' : 'Save verse';
    els.versePanel.classList.add('open');
    els.versePanel.setAttribute('aria-hidden','false');
  }

  function closePanel(){
    els.versePanel.classList.remove('open');
    els.versePanel.setAttribute('aria-hidden','true');
  }

  function renderVariantCard(ref){
    const data = window.LOCAL_VARIANTS[ref];
    if(!data){
      els.variantCard.classList.add('hidden');
      els.variantCard.innerHTML = '';
      return;
    }
    els.variantCard.classList.remove('hidden');
    els.variantCard.innerHTML = `
      <div class="card-title">Textual variant</div>
      <div class="severity ${data.severity}">${data.severity.toUpperCase()}</div>
      <p><strong>Summary:</strong> ${escapeHtml(data.summary)}</p>
      <p><strong>Likely reading:</strong> ${escapeHtml(data.reading)}</p>
      <p><strong>Why it matters:</strong> ${escapeHtml(data.details)}</p>
      <p><strong>Witnesses:</strong> ${escapeHtml((data.witnesses||[]).join(', '))}</p>
      <small class="tag">Sources: ${escapeHtml((data.sources||[]).join(' · '))}</small>
    `;
  }

  function renderCrossRefs(ref){
    const refs = window.CROSS_REFS[ref] || [];
    els.crossRefs.innerHTML = refs.length ? refs.map(r => `<button class="pill" data-ref="${escapeHtml(r)}">${escapeHtml(r)}</button>`).join('') : '<div class="empty">No cross references stored yet for this verse.</div>';
    els.crossRefs.querySelectorAll('.pill').forEach(btn => btn.addEventListener('click', () => jumpToRef(btn.dataset.ref)));
  }

  function jumpToRef(ref){
    const m = ref.match(/^(.*) (\d+):(\d+)$/);
    if(!m) return;
    state.currentBook = m[1];
    state.currentChapter = Number(m[2]);
    refreshChapterSelect();
    renderChapter();
    switchTab('read');
    setTimeout(() => openVersePanel(Number(m[3])), 60);
  }

  function toggleSaveCurrentVerse(){
    if(!state.currentVerseRef) return;
    const i = state.savedVerses.indexOf(state.currentVerseRef);
    if(i >= 0) state.savedVerses.splice(i,1); else state.savedVerses.unshift(state.currentVerseRef);
    saveState();
    renderSaved();
    openVersePanel(Number(state.currentVerseRef.split(':')[1]));
  }

  function setHighlight(color){
    if(!state.currentVerseRef) return;
    if(state.highlights[state.currentVerseRef] === color) delete state.highlights[state.currentVerseRef]; else state.highlights[state.currentVerseRef] = color;
    saveState();
    renderChapter();
    renderSaved();
    const verseNum = Number((state.currentVerseRef.split(':')[1]||'').trim());
    if(verseNum) openVersePanel(verseNum);
  }

  function saveCurrentNote(){
    if(!state.currentVerseRef) return;
    const val = els.noteInput.value.trim();
    if(val) state.notes[state.currentVerseRef] = val; else delete state.notes[state.currentVerseRef];
    saveState();
    renderNotesTab();
  }

  function deleteCurrentNote(){
    if(!state.currentVerseRef) return;
    delete state.notes[state.currentVerseRef];
    els.noteInput.value = '';
    saveState();
    renderNotesTab();
  }

  function renderSaved(){
    els.savedVerses.innerHTML = state.savedVerses.length ? state.savedVerses.map(ref => renderStoredRef(ref)).join('') : '<div class="empty">No saved verses yet.</div>';
    els.savedHighlights.innerHTML = Object.keys(state.highlights).length ? Object.entries(state.highlights).map(([ref,color]) => renderStoredRef(ref, `Highlight: ${color}`)).join('') : '<div class="empty">No highlights yet.</div>';
    bindStoredRefClicks();
  }

  function renderNotesTab(){
    const refs = Object.keys(state.notes);
    els.allNotes.innerHTML = refs.length ? refs.map(ref => `<div class="result-card" data-open-ref="${escapeHtml(ref)}"><h3>${escapeHtml(ref)}</h3><p>${escapeHtml(state.notes[ref])}</p></div>`).join('') : '<div class="empty">No notes yet.</div>';
    bindStoredRefClicks();
  }

  function renderStoredRef(ref, meta=''){
    const text = verseTextByRef(ref);
    return `<div class="result-card" data-open-ref="${escapeHtml(ref)}"><h3>${escapeHtml(ref)}</h3><p>${escapeHtml(text)}</p>${meta?`<div class="meta">${escapeHtml(meta)}</div>`:''}</div>`;
  }

  function bindStoredRefClicks(){
    document.querySelectorAll('[data-open-ref]').forEach(node => node.addEventListener('click', () => jumpToRef(node.dataset.openRef)));
  }

  function verseTextByRef(ref){
    const m = ref.match(/^(.*) (\d+):(\d+)$/);
    if(!m) return '';
    const data = state.translations[state.currentTranslation][m[1]] || state.translations.KJV[m[1]] || {};
    return data[m[2]]?.[m[3]] || data[m[2]]?.[String(m[3])] || data[String(m[2])]?.[m[3]] || data[String(m[2])]?.[String(m[3])] || '';
  }

  async function doSearch(){
    const q = els.searchInput.value.trim().toLowerCase();
    if(!q) return;
    if(!state.searchIndex){
      els.searchStatus.textContent = 'Building search index…';
      await new Promise(r => setTimeout(r));
      buildSearchIndex();
      els.searchStatus.textContent = 'Search index ready.';
    }
    const results = state.searchIndex.filter(item => item.text.toLowerCase().includes(q)).slice(0,120);
    els.searchResults.innerHTML = results.length ? results.map(item => `<div class="result-card" data-open-ref="${escapeHtml(item.ref)}"><h3>${escapeHtml(item.ref)}</h3><p>${escapeHtml(item.text)}</p></div>`).join('') : '<div class="empty">No matches found.</div>';
    bindStoredRefClicks();
  }

  function buildSearchIndex(){
    const list = [];
    for(const book of state.bookOrder){
      const chapters = state.translations.KJV[book] || {};
      Object.keys(chapters).forEach(ch => {
        Object.keys(chapters[ch]).forEach(v => {
          list.push({ ref: `${book} ${ch}:${v}`, text: chapters[ch][v] });
        });
      });
    }
    state.searchIndex = list;
  }

  function renderOtto(){
    const currentPrefix = `${state.currentBook} ${state.currentChapter}:`;
    const current = Object.entries(window.LOCAL_VARIANTS).filter(([ref]) => ref.startsWith(currentPrefix));
    const all = Object.entries(window.LOCAL_VARIANTS);
    const books = new Set(all.map(([ref]) => ref.split(' ')[0])).size;
    els.ottoVariantCount.textContent = String(all.length);
    els.ottoBookCount.textContent = String(books);
    els.ottoCurrentCount.textContent = String(current.length);
    els.ottoFindings.innerHTML = current.length ? current.map(([ref,data]) => `
      <div class="result-card" data-open-ref="${escapeHtml(ref)}">
        <h3>${escapeHtml(ref)}</h3>
        <p>${escapeHtml(data.summary)}</p>
        <div class="meta">${escapeHtml((data.witnesses||[]).join(', '))}</div>
      </div>`).join('') : '<div class="empty">No local variant records stored for this chapter yet.</div>';
    bindStoredRefClicks();
  }

  function switchTab(name){
    els.tabs.forEach(tab => tab.classList.toggle('active', tab.dataset.tab === name));
    els.pages.forEach(page => page.classList.toggle('active', page.id === `tab-${name}`));
  }

  function prevChapter(){
    const chapters = Object.keys(getBookData()).map(Number).sort((a,b)=>a-b);
    const idx = chapters.indexOf(state.currentChapter);
    if(idx > 0){
      state.currentChapter = chapters[idx-1];
    } else {
      const bidx = state.bookOrder.indexOf(state.currentBook);
      if(bidx > 0){
        state.currentBook = state.bookOrder[bidx-1];
        const prevChs = Object.keys(getBookData()).map(Number).sort((a,b)=>a-b);
        state.currentChapter = prevChs[prevChs.length-1] || 1;
      }
      refreshChapterSelect();
    }
    renderChapter();
  }

  function nextChapter(){
    const chapters = Object.keys(getBookData()).map(Number).sort((a,b)=>a-b);
    const idx = chapters.indexOf(state.currentChapter);
    if(idx >= 0 && idx < chapters.length-1){
      state.currentChapter = chapters[idx+1];
    } else {
      const bidx = state.bookOrder.indexOf(state.currentBook);
      if(bidx < state.bookOrder.length-1){
        state.currentBook = state.bookOrder[bidx+1];
        state.currentChapter = 1;
      }
      refreshChapterSelect();
    }
    renderChapter();
  }

  function getBookData(){ return state.translations[state.currentTranslation][state.currentBook] || {}; }

  function loadState(){
    try{
      const raw = localStorage.getItem(STORAGE_KEY);
      if(!raw) return;
      const saved = JSON.parse(raw);
      Object.assign(state, {
        currentTranslation: saved.currentTranslation || state.currentTranslation,
        currentBook: saved.currentBook || state.currentBook,
        currentChapter: saved.currentChapter || state.currentChapter,
        notes: saved.notes || {},
        highlights: saved.highlights || {},
        savedVerses: saved.savedVerses || []
      });
    }catch(err){ console.warn('loadState failed', err); }
  }

  function saveState(){
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      currentTranslation: state.currentTranslation,
      currentBook: state.currentBook,
      currentChapter: state.currentChapter,
      notes: state.notes,
      highlights: state.highlights,
      savedVerses: state.savedVerses
    }));
  }

  function exportData(){
    const blob = new Blob([JSON.stringify({notes:state.notes,highlights:state.highlights,savedVerses:state.savedVerses}, null, 2)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bible-app-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function importData(e){
    const file = e.target.files && e.target.files[0];
    if(!file) return;
    file.text().then(text => {
      const data = JSON.parse(text);
      state.notes = data.notes || {};
      state.highlights = data.highlights || {};
      state.savedVerses = data.savedVerses || [];
      saveState();
      renderChapter();
      renderSaved();
      renderNotesTab();
      alert('Import complete.');
    }).catch(() => alert('Import failed. Make sure the JSON file is valid.'));
  }

  function bindSwipe(){
    let x0 = null;
    document.addEventListener('touchstart', (e) => {
      const t = e.target.closest('input,textarea,select,.drawer-sheet');
      if(t && t.closest('.drawer-sheet')) return;
      x0 = e.changedTouches[0].clientX;
    }, {passive:true});
    document.addEventListener('touchend', (e) => {
      if(x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      if(Math.abs(dx) < 90 || !document.getElementById('tab-read').classList.contains('active')) return;
      if(dx < 0) nextChapter(); else prevChapter();
    }, {passive:true});
  }

  function primeVoices(force){
    if(force || !state.voices.length){
      state.voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    }
    if(window.speechSynthesis){
      window.speechSynthesis.onvoiceschanged = () => { state.voices = window.speechSynthesis.getVoices(); };
    }
  }

  function getVoice(){
    const voices = state.voices.length ? state.voices : (window.speechSynthesis ? window.speechSynthesis.getVoices() : []);
    return voices.find(v => /en(-|_)?(US|GB)/i.test(v.lang)) || voices.find(v => /^en/i.test(v.lang)) || voices[0] || null;
  }

  function unlockSpeech(){
    if(state.speechUnlocked || !window.speechSynthesis) return;
    try{
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
      window.speechSynthesis.cancel();
      state.speechUnlocked = true;
    }catch(err){ console.warn(err); }
  }

  function speakText(text){
    if(!window.speechSynthesis || !window.SpeechSynthesisUtterance){ alert('Speech is not available in this browser.'); return; }
    unlockSpeech();
    stopSpeech();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.92;
    utter.pitch = 1;
    utter.voice = getVoice();
    try{ window.speechSynthesis.speak(utter); }catch(err){ alert('Speech could not start on this device.'); }
  }

  function speakChapter(){
    const chapter = getChapterData();
    const entries = Object.keys(chapter).map(Number).sort((a,b)=>a-b).map(v => `Verse ${v}. ${chapter[v]}`);
    speakText(`${state.currentBook} chapter ${state.currentChapter}. ${entries.join(' ')}`);
  }

  function speakCurrentVerse(){
    if(!state.currentVerseRef) return;
    speakText(`${state.currentVerseRef}. ${verseTextByRef(state.currentVerseRef)}`);
  }

  function stopSpeech(){
    if(window.speechSynthesis) window.speechSynthesis.cancel();
  }

  function registerSW(){
    if('serviceWorker' in navigator){
      window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
    }
  }

  function escapeHtml(value){
    return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
})();
