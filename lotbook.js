// 我的籤本：把求到的籤詩、求籤時間，以及訪客從 AI 網站複製回來的解籤，存在這支手機的瀏覽器裡（localStorage），
// 也可以把整張籤詩＋解籤畫成一張圖片，長按儲存或下載。資料不會上傳到任何地方。
(function () {
    const KEY = 'myLotBook';
    const MAX = 60;
    const $ = id => document.getElementById(id);

    const noteEl = $('save-note');
    const msgEl = $('save-msg');
    const openBtn = $('open-book');
    const countEl = $('book-count');
    const bookDialog = $('book-dialog');
    const imgDialog = $('img-dialog');
    const listEl = $('book-list');

    // 目前這一頁要存的內容。首頁存籤詩；測字頁（cezi.html）會先設定 window.LotBookSource，改存測字結果
    const SRC = Object.assign({ word: '解籤', thing: '籤詩' }, window.LotBookSource || {
        key: 'lotDraw',
        need: '請先誠心求一支籤',
        has: () => currentPoem && currentPoem.title && currentPoem.title !== '籤頭',
        entry: () => {
            const b = (typeof currentBaziInfo !== 'undefined' && currentBaziInfo) || {};
            return {
                title: currentPoem.title,
                poem: currentPoem.text,
                pillars: b.yearPillar ? `${b.yearPillar}年 ${b.monthPillar}月 ${b.dayPillar}日 ${b.hourPillar}時` : ''
            };
        }
    });

    let drawId = 0;          // 這一次求籤的編號（同一次求籤重複按「存」只會更新，不會多存一筆）
    let drawTime = '';       // 求籤當下的時間（含幾點幾分）
    let msgTimer = 0;

    function load() {
        try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
    }
    function store(list) {
        try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); return true; } catch (e) { return false; }
    }
    function say(text) {
        msgEl.textContent = text;
        clearTimeout(msgTimer);
        msgTimer = setTimeout(() => { msgEl.textContent = ''; }, 4000);
    }
    function pad(n) { return String(n).padStart(2, '0'); }
    function nowText(d) {
        return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    function esc(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    }
    // ChatGPT 等複製出來常帶 Markdown 符號（**、##），畫圖和顯示時拿掉
    function cleanNote(t) {
        return String(t || '').replace(/\r/g, '')
            .replace(/^[ \t]*\|?[ \t:|-]*-{2,}[ \t:|-]*\|?[ \t]*$/gm, '')                       // 表格的 | --- | 分隔線
            .replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (m, row) => row.split('|').map(c => c.trim()).join('｜'))   // 表格列
            .replace(/\\([.\-*#|()[\]_+!])/g, '$1')                                      // 1\. 這類跳脫符號
            .replace(/\*\*|__/g, '').replace(/^\s{0,3}#{1,6}\s*/gm, '').replace(/^\s*[-*]\s+/gm, '・')
            .replace(/[ \t]+$/gm, '').replace(/\n\s*\n+/g, '\n').trim();
    }

    function refreshCount() {
        const n = load().length;
        openBtn.hidden = n === 0;
        countEl.textContent = n ? `（${n}）` : '';
    }

    // 目前畫面上的這支籤（或這一次測字）
    function currentEntry() {
        return Object.assign({ id: drawId, time: drawTime, note: cleanNote(noteEl.value) }, SRC.entry());
    }
    function hasLot() { return !!SRC.has(); }

    // 每次求到新籤時呼叫；從光明球燈頁回來的同一支籤沿用原本的編號
    // （測字頁可傳入測字當下的時間 when，讓籤本記的是測字那一刻）
    function onLotShown(fresh, when) {
        const saved = readDraw();
        if (!fresh && saved && saved.title === SRC.entry().title) {
            drawId = saved.id; drawTime = saved.time;
            noteEl.value = saved.note || '';
        } else {
            drawId = Date.now(); drawTime = nowText(when || new Date());
            noteEl.value = '';
        }
        msgEl.textContent = '';
        rememberDraw();
    }
    const KEEP_MS = 6 * 3600 * 1000;
    function readDraw() {
        try {
            const d = JSON.parse(localStorage.getItem(SRC.key) || 'null');
            return d && Date.now() - (d.at || 0) < KEEP_MS ? d : null;
        } catch (e) { return null; }
    }
    function rememberDraw() {
        try { localStorage.setItem(SRC.key, JSON.stringify({ id: drawId, title: SRC.entry().title, time: drawTime, note: noteEl.value, at: Date.now() })); } catch (e) {}
    }
    // 去 AI 網站看解籤時，手機常把這一頁關掉重開；重開時把剛才那支籤找回來（給 index.html 用）
    function lastLotTitle() { const d = readDraw(); return d ? d.title : ''; }

    function saveLot(auto) {
        if (!hasLot()) { say(SRC.need); return; }
        const entry = currentEntry();
        const list = load();
        const i = list.findIndex(e => e.id === entry.id);
        if (i >= 0 && !entry.note) entry.note = list[i].note || '';
        if (i >= 0) list[i] = entry; else list.unshift(entry);
        if (auto) {
            if (store(list)) { refreshCount(); if (i < 0) say(`已先把${SRC.thing}存進「我的籤本」，看完 AI ${SRC.word}，複製回來貼上即可`); }
            return;
        }
        if (!store(list)) { say('手機空間不足或瀏覽器不允許儲存，請改用「存成圖片」'); return; }
        refreshCount();
        say(i >= 0 ? (entry.note ? `已更新我的籤本（含 AI ${SRC.word}）` : '已更新我的籤本') : (entry.note ? `已存到我的籤本（含 AI ${SRC.word}）` : `已存到我的籤本（尚未貼上 AI ${SRC.word}）`));
    }

    async function pasteNote() {
        try {
            const t = await navigator.clipboard.readText();
            if (t && t.trim()) { noteEl.value = t.trim(); rememberDraw(); say('已貼上，記得按「存到我的籤本」'); return; }
            say(`剪貼簿是空的，請先在 AI 網站複製${SRC.word}`);
        } catch (e) {
            noteEl.focus();
            say('請在上方框框裡長按，選「貼上」');
        }
    }

    // ---- 畫成圖片 ----
    const W = 1080, PAD = 90;
    const FONT = '"Noto Serif TC", "Noto Serif CJK TC", "PMingLiU", serif';
    function wrap(ctx, text, maxW) {
        const out = [];
        String(text).split('\n').forEach(para => {
            if (!para.trim()) { out.push(''); return; }
            let line = '';
            for (const ch of Array.from(para)) {
                if (ctx.measureText(line + ch).width > maxW && line) {
                    // 標點不放在行首
                    if (/[，。、；：！？」』）,.!?]/.test(ch)) { out.push(line + ch); line = ''; continue; }
                    out.push(line); line = ch;
                } else line += ch;
            }
            if (line) out.push(line);
        });
        return out;
    }

    async function drawImage(e) {
        const cezi = e.kind === 'cezi';   // 測字：上面畫一個米字格大字，標題與說明改成測字用語
        const L = cezi
            ? { head: '觀瀑觀音禪寺・測字', time: '測字時間', note: 'AI 白話測字', foot: '觀音禪寺.online　測字與 AI 解析僅供心靈參考' }
            : { head: '觀瀑觀音禪寺・觀音靈籤', time: '求籤時間', note: 'AI 白話解籤', foot: '觀音禪寺.online　籤詩與 AI 解籤僅供心靈參考' };
        const poemLines = cezi
            ? e.poem.split('\n').map(s => s.trim()).filter(Boolean)
            : e.poem.split('\n').flatMap(l => l.split(/(?<=，)/)).map(s => s.trim()).filter(Boolean);
        const allText = L.head + L.time + L.note + L.foot + e.title + e.poem + e.time + e.pillars + e.note + (e.char || '');
        try { await Promise.all([document.fonts.load(`600 40px "Noto Serif TC"`, allText), document.fonts.load(`400 40px "Noto Serif TC"`, allText)]); } catch (err) {}

        const c = document.createElement('canvas');
        const ctx = c.getContext('2d');
        const innerW = W - PAD * 2;
        ctx.font = `400 36px ${FONT}`;   // 先量字寬來斷行（縮放前量即可）
        const noteLines = e.note ? wrap(ctx, e.note, innerW - 20) : [];
        ctx.font = `400 40px ${FONT}`;
        const infoLines = cezi ? poemLines.flatMap(l => wrap(ctx, l, innerW - 40)) : poemLines;
        const NOTE_LH = 58;
        const GRID = 300;                // 測字的米字格大小
        // 依內容算出剛好的高度（最後一行之後留約 120px 放頁尾）
        // 手寫的字：先把筆跡圖片載入，畫在米字格裡（大小、位置、歪斜都照原樣）
        let handImg = null;
        if (cezi && e.hand) {
            handImg = await new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = e.hand; });
        }
        let endY = cezi
            ? 150 + 60 + GRID + (handImg ? 60 : 0) + 90 + infoLines.length * 64 + 20 + (e.time ? 48 : 0) + (e.pillars ? 48 : 0)
            : 150 + 110 + 50 + 90 + poemLines.length * 84 + 20 + (e.time ? 48 : 0) + (e.pillars ? 48 : 0);
        if (e.note) endY += 40 + 70 + 70 + noteLines.length * NOTE_LH;
        const height = endY + 120;
        // 很長的解籤：整張等比例縮小，避免超過手機瀏覽器能畫的圖片大小
        const k = Math.min(1, 15000 / height);
        c.width = Math.round(W * k); c.height = Math.round(height * k);
        ctx.scale(k, k);

        // 底色與金框
        const g = ctx.createLinearGradient(0, 0, 0, height);
        g.addColorStop(0, '#fbf6ea'); g.addColorStop(1, '#f2e9d6');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, height);
        ctx.strokeStyle = '#b8913f'; ctx.lineWidth = 4; ctx.strokeRect(30, 30, W - 60, height - 60);
        ctx.lineWidth = 1.5; ctx.strokeRect(44, 44, W - 88, height - 88);

        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        let y = 150;
        ctx.fillStyle = '#a07a32'; ctx.font = `600 38px ${FONT}`;
        ctx.fillText(L.head, W / 2, y);
        if (cezi) {
            // 米字格：外框金色、裡面朱紅虛線，中間寫上所測的字
            y += 60;
            const gx = (W - GRID) / 2, gy = y;
            ctx.fillStyle = '#fffaf0'; ctx.fillRect(gx, gy, GRID, GRID);
            ctx.strokeStyle = '#b8913f'; ctx.lineWidth = 3; ctx.strokeRect(gx, gy, GRID, GRID);
            ctx.save();
            ctx.strokeStyle = 'rgba(176,67,58,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([10, 8]);
            ctx.beginPath();
            ctx.moveTo(gx + GRID / 2, gy); ctx.lineTo(gx + GRID / 2, gy + GRID);
            ctx.moveTo(gx, gy + GRID / 2); ctx.lineTo(gx + GRID, gy + GRID / 2);
            ctx.moveTo(gx, gy); ctx.lineTo(gx + GRID, gy + GRID);
            ctx.moveTo(gx + GRID, gy); ctx.lineTo(gx, gy + GRID);
            ctx.stroke();
            ctx.restore();
            if (handImg) {
                ctx.drawImage(handImg, gx + 2, gy + 2, GRID - 4, GRID - 4);
                ctx.fillStyle = '#5e4a3a'; ctx.font = `400 34px ${FONT}`;
                ctx.fillText(`辨識為「${e.char || ''}」`, W / 2, gy + GRID + 60);
                y = gy + GRID + 60 + 90;
            } else {
                ctx.fillStyle = '#3d2c1d'; ctx.font = `600 220px ${FONT}`; ctx.textBaseline = 'middle';
                ctx.fillText(e.char || '', W / 2, gy + GRID / 2 + 8);
                ctx.textBaseline = 'alphabetic';
                y = gy + GRID + 90;
            }
            ctx.fillStyle = '#3d2c1d'; ctx.font = `400 40px ${FONT}`;
            infoLines.forEach(l => { ctx.fillText(l, W / 2, y); y += 64; });
        } else {
            y += 110;
            ctx.fillStyle = '#b0433a'; ctx.font = `600 64px ${FONT}`;
            ctx.fillText(e.title, W / 2, y);
            y += 50;
            ctx.strokeStyle = 'rgba(184,145,63,0.6)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(W / 2 - 160, y); ctx.lineTo(W / 2 + 160, y); ctx.stroke();
            y += 90;
            ctx.fillStyle = '#3d2c1d'; ctx.font = `600 50px ${FONT}`;
            poemLines.forEach(l => { ctx.fillText(l, W / 2, y); y += 84; });
        }
        y += 20;
        ctx.fillStyle = '#7c6756'; ctx.font = `400 30px ${FONT}`;
        if (e.time) { ctx.fillText(`${L.time}：${e.time}`, W / 2, y); y += 48; }
        if (e.pillars) { ctx.fillText(`（${e.pillars}）`, W / 2, y); y += 48; }

        if (e.note) {
            y += 40;
            ctx.strokeStyle = 'rgba(184,145,63,0.6)';
            ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke();
            y += 70;
            ctx.fillStyle = '#7b5d3f'; ctx.font = `600 40px ${FONT}`;
            ctx.fillText(L.note, W / 2, y);
            y += 70;
            ctx.textAlign = 'left'; ctx.fillStyle = '#3d2c1d'; ctx.font = `400 36px ${FONT}`;
            for (const l of noteLines) {
                if (y > height - 140) break;
                ctx.fillText(l, PAD + 10, y); y += NOTE_LH;
            }
        }
        ctx.textAlign = 'center'; ctx.fillStyle = '#a08c78'; ctx.font = `400 26px ${FONT}`;
        ctx.fillText(L.foot, W / 2, height - 80);
        return c;
    }

    async function showImage(entry) {
        say('圖片製作中…');
        try {
            const c = await drawImage(entry);
            const url = c.toDataURL('image/png');
            $('img-preview').src = url;
            const a = $('img-download');
            a.href = url;
            a.download = entry.kind === 'cezi' ? `測字-${entry.char || ''}.png` : `觀音靈籤-${(entry.title || '').split(' ')[0]}.png`;
            imgDialog.classList.add('show');
            msgEl.textContent = '';
        } catch (err) {
            say('圖片製作失敗，請稍後再試');
        }
    }

    // ---- 我的籤本清單 ----
    function renderBook() {
        const list = load();
        if (!list.length) { listEl.innerHTML = '<p class="lb-empty">還沒有存任何籤。</p>'; return; }
        listEl.innerHTML = list.map(e => { const w = e.kind === 'cezi' ? '解析' : '解籤'; return `
            <div class="lb-item" data-id="${e.id}">
                <div class="lb-item-head"><b>${esc(e.title)}</b><span>${esc(e.time || '')}</span></div>
                <p class="lb-poem">${esc(e.poem).replace(/\n/g, '<br>')}</p>
                ${e.note ? `<details><summary>看 AI ${w}</summary><div class="lb-note">${esc(e.note)}</div></details>` : `<p class="lb-sub" style="margin:0">（沒有貼上 AI ${w}）</p>`}
                <div class="lb-edit" hidden>
                    <textarea rows="5" placeholder="把 AI 的${w}貼在這裡"></textarea>
                    <div class="lb-acts">
                        <button type="button" class="save-btn" data-act="paste">貼上</button>
                        <button type="button" class="save-btn primary" data-act="keep">儲存${w}</button>
                    </div>
                </div>
                <div class="lb-acts">
                    <button type="button" class="save-btn" data-act="edit">${e.note ? '修改' + w : '貼上 AI ' + w}</button>
                    <button type="button" class="save-btn" data-act="img">存成圖片</button>
                    <button type="button" class="save-btn" data-act="del">刪除</button>
                </div>
            </div>`; }).join('');
    }
    listEl.addEventListener('click', ev => {
        const btn = ev.target.closest('button[data-act]');
        if (!btn) return;
        const id = Number(btn.closest('.lb-item').dataset.id);
        if (!btn.dataset.act) return;
        const list = load();
        const entry = list.find(e => e.id === id);
        if (!entry) return;
        const item = btn.closest('.lb-item');
        const box = item.querySelector('.lb-edit');
        const ta = box.querySelector('textarea');
        if (btn.dataset.act === 'edit') {
            box.hidden = !box.hidden;
            if (!box.hidden) { ta.value = entry.note || ''; ta.focus(); }
        } else if (btn.dataset.act === 'paste') {
            navigator.clipboard && navigator.clipboard.readText
                ? navigator.clipboard.readText().then(t => { if (t && t.trim()) ta.value = t.trim(); else ta.focus(); }).catch(() => ta.focus())
                : ta.focus();
        } else if (btn.dataset.act === 'keep') {
            entry.note = cleanNote(ta.value);
            store(list);
            if (entry.id === drawId) { noteEl.value = entry.note; rememberDraw(); }
            renderBook();
        } else if (btn.dataset.act === 'img') showImage(entry);
        else if (btn.dataset.act === 'del' && confirm(`確定要刪除「${entry.title}」這筆嗎？`)) {
            store(list.filter(e => e.id !== id));
            renderBook(); refreshCount();
            if (!load().length) bookDialog.classList.remove('show');
        }
    });

    function closeAll() { bookDialog.classList.remove('show'); imgDialog.classList.remove('show'); }
    document.querySelectorAll('.lb-dialog').forEach(d => {
        d.addEventListener('click', ev => { if (ev.target === d || ev.target.classList.contains('lb-close')) d.classList.remove('show'); });
    });
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeAll(); });

    openBtn.addEventListener('click', () => { renderBook(); bookDialog.classList.add('show'); });
    $('save-lot').addEventListener('click', () => saveLot(false));   // 不能直接傳 saveLot：點按事件會被當成「自動存」
    $('save-paste').addEventListener('click', pasteNote);
    $('save-image').addEventListener('click', () => {
        if (!hasLot()) { say(SRC.need); return; }
        showImage(currentEntry());
    });
    noteEl.addEventListener('input', rememberDraw);
    document.querySelectorAll('#ai-buttons .ai-link').forEach(a => a.addEventListener('click', () => saveLot(true)));

    refreshCount();
    window.LotBook = { onLotShown, lastLotTitle };
})();
