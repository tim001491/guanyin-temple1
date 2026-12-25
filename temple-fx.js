// 求籤的聲音與水墨效果：轉籤的木籤聲、擲筊落地聲、聖筊的磬聲、籤詩水墨暈開、印章落款。
// 右上角喇叭可以靜音，設定記在訪客自己的手機裡。
(() => {
    'use strict';
    const KEY = 'temple-sound', VOL = { tick: 0.22, jiao: 0.5, sheng: 0.4, bell: 0.5, seal: 0.35 };
    const buf = {}, raw = {};
    let ctx = null, on = true, lastTick = 0;
    try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) {}
    Object.keys(VOL).forEach(n => { raw[n] = fetch(`sound/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null); });

    // 手機規定要先碰過畫面才能出聲
    function unlock() {
        if (!ctx) {
            const A = window.AudioContext || window.webkitAudioContext;
            if (!A) return;
            try { ctx = new A(); } catch (e) { return; }
            Object.keys(VOL).forEach(async n => { const b = await raw[n]; if (b) try { buf[n] = await ctx.decodeAudioData(b); } catch (e) {} });
        }
        if (on && ctx.state !== 'running') ctx.resume().catch(() => {});
    }
    ['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, unlock, { capture: true, passive: true }));

    function play(n, o = {}) {
        if (!on || !ctx || ctx.state !== 'running' || !buf[n] || document.hidden) return false;
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = buf[n];
        s.playbackRate.value = o.rate || 1;
        g.gain.value = VOL[n] * (o.gain || 1);
        s.connect(g).connect(ctx.destination);
        s.start();
        return true;
    }
    // 每轉過一支籤「喀」一聲；轉太快時不會每支都響，避免吵
    function tick() {
        const now = performance.now();
        if (now - lastTick < 70) return;
        lastTick = now;
        play('tick', { rate: 0.94 + Math.random() * 0.14, gain: 0.8 + Math.random() * 0.3 });
    }

    const SPK = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>';
    const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SPK}${d}</svg>`;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'sound-toggle';
    const draw = () => {
        btn.innerHTML = icon(on ? '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>' : '<path d="m16 9.5 5 5M21 9.5l-5 5"/>');
        btn.setAttribute('aria-pressed', on);
        btn.setAttribute('aria-label', on ? '聲音開著，按一下靜音' : '已靜音，按一下打開聲音');
    };
    btn.addEventListener('click', () => {
        on = !on;
        try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
        draw();
        if (on) { unlock(); setTimeout(() => play('sheng'), 60); }
    });
    draw();
    const header = document.querySelector('header');
    if (header) header.appendChild(btn);

    // ----- 籤紙的水墨底圖：像墨在宣紙上慢慢暈開 -----
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const art = new Image();
    art.src = 'lot-ink.webp';
    let raf = 0;
    function noise(W, H) {
        const f = new Float32Array(W * H);
        let amp = 1, sum = 0;
        for (const s of [5, 10, 20, 40]) {
            const w = s + 2, g = Float32Array.from({ length: w * w }, Math.random);
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
                const fx = x / W * s, fy = y / W * s, i = fx | 0, j = Math.min(fy | 0, s), tx = fx - i, ty = fy - j;
                const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
                const a = g[j * w + i], b = g[j * w + i + 1], c = g[(j + 1) * w + i], d = g[(j + 1) * w + i + 1];
                f[y * W + x] += (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * amp;
            }
            sum += amp; amp *= 0.55;
        }
        for (let i = 0; i < f.length; i++) f[i] /= sum;
        return f;
    }
    function ink(card, animate) {
        cancelAnimationFrame(raf);
        let cv = card.querySelector('.lot-ink');
        if (!cv) {
            cv = document.createElement('canvas'); cv.className = 'lot-ink'; cv.setAttribute('aria-hidden', 'true'); card.prepend(cv);
            const seal = document.createElement('span'); seal.className = 'lot-seal'; seal.setAttribute('aria-hidden', 'true'); seal.innerHTML = '<span>觀瀑</span>'; card.appendChild(seal);
        }
        cv.width = 1080; cv.height = 412;
        const g = cv.getContext('2d');
        const full = () => { g.globalCompositeOperation = 'copy'; g.drawImage(art, 0, 0); };
        if (!art.complete || !art.naturalWidth) { art.addEventListener('load', full, { once: true }); return; }
        if (!animate || reduce) { full(); return; }
        const W = 135, H = 52, m = document.createElement('canvas'); m.width = W; m.height = H;
        const mg = m.getContext('2d'), im = mg.createImageData(W, H), nz = noise(W, H);
        // 從松樹山崖往右暈開
        const F = nz.map((v, i) => { const x = i % W / W, y = (i / W | 0) / H; return Math.min(1, Math.hypot(x - 0.14, (y - 0.5) * 0.5) * 0.68 + v * 0.42); });
        const t0 = performance.now(), D = 3400;
        g.imageSmoothingQuality = 'high';
        const step = now => {
            const p = Math.min(1, Math.max(0, (now - t0) / D)), e = 1 - Math.pow(1 - p, 2);
            if (p >= 1) { full(); return; }
            for (let i = 0; i < F.length; i++) { const k = Math.max(0, Math.min(1, (e * 1.24 - F[i]) / 0.24)); im.data[i * 4 + 3] = 255 * k * k * (3 - 2 * k); }
            mg.putImageData(im, 0, 0);
            g.globalCompositeOperation = 'copy'; g.drawImage(m, 0, 0, cv.width, cv.height);
            g.globalCompositeOperation = 'source-in'; g.drawImage(art, 0, 0);
            raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
    }
    // 求到籤：磬聲、水墨暈開，籤詩寫完後落款蓋印
    let sealT = 0;
    function reveal(card) {
        clearTimeout(sealT);
        ink(card, true);
        play('bell');
        card.classList.remove('sealed', 'seal-in');
        if (reduce) { card.classList.add('sealed'); return; }
        sealT = setTimeout(() => {
            if (card.classList.contains('welcome')) return;
            card.classList.add('sealed', 'seal-in');
            setTimeout(() => play('seal'), 170);
        }, 4200);
    }
    // 從光明球燈或短劇回來、籤還在的時候：直接顯示，不重播
    function still(card) { clearTimeout(sealT); ink(card, false); card.classList.remove('seal-in'); card.classList.add('sealed'); }
    window.TempleFX = { play, tick, reveal, still };
})();
