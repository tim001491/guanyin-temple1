// 首頁山水背景的 shader 版（WebGL）：瀑布與湖水流動、日光緩緩明暗、手指點過有漣漪（雲保持靜止）。
// 手機不支援 WebGL、開了「減少動態效果」或跑不順時，自動維持原本的 CSS 動畫背景。
(function () {
    'use strict';
    var art = document.querySelector('.bg-art');
    if (!art) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var VERT = 'attribute vec2 a; varying vec2 v; void main(){ v = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }';
    var FRAG = [
        'precision highp float;',
        'varying vec2 v;',
        'uniform sampler2D uImg, uMask, uNoise;',
        'uniform float uT;',
        'uniform vec4 uRip[6];',            // x, y, 經過秒數, 強度
        'const float AR = 1.7704;',         // 背景圖 高/寬
        'float n1(vec2 p){ return texture2D(uNoise, p).r; }',
        'float n2(vec2 p){ return texture2D(uNoise, p).g; }',
        'float box(float x, float a, float b, float s){ return smoothstep(a-s,a+s,x)*(1.-smoothstep(b-s,b+s,x)); }',
        // 細水絲：順著原畫的瀑布往下流，越下面越快、越散
        'float silk(vec2 p, float top, float seed){',
        '  float y = sqrt(max(p.y-top, 0.)*1.6+.012);',
        '  float x = p.x + (n2(vec2(p.x*2.+seed, y*1.1-uT*.06))-.5)*.007;',
        '  float a = n1(vec2(x*15.+seed, y*.62-uT*.105));',
        '  float b = n2(vec2(x*27.+seed*2., y*.95-uT*.150));',
        '  return smoothstep(.36,.70,a*.55+b*.45);',
        '}',
        'void main(){',
        '  vec2 uv = v;',
        '  vec2 q = vec2(v.x, v.y*AR);',
        '  vec3 mk = texture2D(uMask, uv).rgb;',   // r 湖面, b 靜止不動的物件
        // 漣漪
        '  vec2 push = vec2(0.); float ring = 0.;',
        '  for(int i=0;i<6;i++){',
        '    vec4 r = uRip[i];',
        '    if(r.w > 0.){',
        '      vec2 d = (q-vec2(r.x,r.y*AR))*vec2(1.,1.+mk.r*1.3);',
        '      float L = length(d), R = r.z*.13;',
        '      float env = exp(-pow((L-R)/.038,2.))*r.w*exp(-r.z*1.15)*smoothstep(0.,.12,r.z);',
        '      float w = sin((L-R)*150.)*env;',
        '      push += d/max(L,.001)*w; ring += w;',
        '    }',
        '  }',
        '  uv += push*vec2(1.,1./AR)*.006*(1.-mk.b*.8);',

        // 湖面：越近的波越大
        '  float depth = clamp((v.y-.845)/.155,0.,1.);',
        '  float ws = mix(6.,2.2,depth);',
        '  vec2 wp = vec2(q.x*ws*.45, q.y*ws*2.6);',
        '  float wave = n1(wp+vec2(uT*.012,-uT*.030))+n2(wp*1.7+vec2(-uT*.018,-uT*.022))-1.;',
        '  uv += vec2(wave*.020, wave*.0035)*mk.r*mix(.45,1.,depth);',

        '  vec3 col = texture2D(uImg, uv).rgb;',

        // 三道瀑布：保留原畫的水，只疊上細白水絲；不加深色，邊緣漸淡
        '  float lum = smoothstep(.66,.90,col.b);',
        '  float m1 = box(v.x,.113,.138,.007)*smoothstep(.222,.250,v.y)*(1.-smoothstep(.325,.350,v.y));',
        '  float m2 = box(v.x,.092,.124,.008)*smoothstep(.345,.372,v.y)*(1.-smoothstep(.420,.475,v.y))*lum;',
        '  float m3 = box(v.x,.156,.190,.009)*smoothstep(.350,.378,v.y)*(1.-smoothstep(.455,.520,v.y))*lum;',
        '  if(m1+m2+m3 > .003){',
        '    vec3 wt = vec3(1.,.996,.982);',
        '    float s1w = silk(q,.225*AR,.13), s2w = silk(q,.346*AR,.47), s3w = silk(q,.346*AR,.79);',
        // 石縫若隱若現：水幕一陣厚、一陣薄地流過，不整條蓋掉
        '    float veil = smoothstep(.34,.70,n1(vec2(q.x*3.+.21, sqrt(max(q.y-.225*AR,0.)*1.6+.012)*1.15-uT*.055)));',
        '    col = mix(col, vec3(.955,.930,.880), m1*(1.-lum)*mix(.22,.74,veil));',
        '    float w = m1*s1w*mix(.35,1.,lum)+m2*s2w+m3*s3w, m = max(m1,max(m2,m3));',
        '    col = mix(col, wt, w*.85);',
        '    col -= vec3(.060,.066,.074)*max(m-w,0.)*smoothstep(.0,.6,m)*lum;',      // 水絲之間極淡的影，看得出在流
        '  }',
        // 落水處的小水花，只在瀑布腳下
        '  float puff = n1(vec2(q.x*2.2-uT*.006, q.y*2.2+uT*.030));',
        '  vec2 s1 = (q-vec2(.125,.347*AR))/vec2(.055,.022), s2 = (q-vec2(.165,.505*AR))/vec2(.085,.040);',
        '  float sp = exp(-dot(s1,s1))*.65 + exp(-dot(s2,s2))*.8;',
        '  col = mix(col, vec3(1.,.992,.968), clamp(sp*smoothstep(.30,.68,puff),0.,.85));',

        // 湖面波光：沿著日光倒影輕輕閃
        '  if(mk.r > .01){',
        '    float g = n1(vec2(q.x*4.2+uT*.012, q.y*24.-uT*.050))*n2(vec2(q.x*5.3-uT*.016, q.y*31.+uT*.036));',
        '    float path = exp(-pow((v.x-.585)/mix(.09,.20,depth),2.));',
        '    col += vec3(1.,.86,.58)*smoothstep(.29,.50,g)*(path+.12)*mk.r*.34;',
        '    col += vec3(.10,.085,.05)*wave*mk.r;',
        '  }',

        '  col += vec3(1.,.90,.66)*ring*mix(.055,.13,mk.r);',

        // 日光緩緩呼吸
        '  vec2 sd = (q-vec2(.505,.128*AR))/vec2(.36,.30);',
        '  col += vec3(.10,.075,.025)*exp(-dot(sd,sd)*2.)*(.5+.5*sin(uT*.7));',

        '  col += (fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;',
        '  gl_FragColor = vec4(col,1.);',
        '}'
    ].join('\n');

    var canvas, gl, prog, loc = {}, img, raf = 0, clock = 0, last = 0, ripples = [], scale = 1, slow = 0, frames = 0, spent = 0;

    // 可無縫接續的水紋（預先算好，手機每一格只要查表，省電）
    function noiseTex() {
        var N = 256, out = new Uint8Array(N * N * 4), seed = 7;
        function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
        for (var ch = 0; ch < 2; ch++) {
            var sum = new Float32Array(N * N), amp = 1, i;
            for (var o = 4; o <= 128; o *= 2) {
                var g = new Float32Array(o * o);
                for (i = 0; i < g.length; i++) g[i] = rnd();
                for (var y = 0; y < N; y++) {
                    var fy = y * o / N, y0 = fy | 0, ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
                    var r0 = y0 * o, r1 = ((y0 + 1) % o) * o;
                    for (var x = 0; x < N; x++) {
                        var fx = x * o / N, x0 = fx | 0, tx = fx - x0, x1 = (x0 + 1) % o; tx = tx * tx * (3 - 2 * tx);
                        var a = g[r0 + x0] + (g[r0 + x1] - g[r0 + x0]) * tx, b = g[r1 + x0] + (g[r1 + x1] - g[r1 + x0]) * tx;
                        sum[y * N + x] += (a + (b - a) * ty) * amp;
                    }
                }
                amp *= 0.5;
            }
            var lo = Infinity, hi = -Infinity;
            for (i = 0; i < sum.length; i++) { if (sum[i] < lo) lo = sum[i]; if (sum[i] > hi) hi = sum[i]; }
            for (i = 0; i < sum.length; i++) out[i * 4 + ch] = (sum[i] - lo) / (hi - lo) * 255;
        }
        return out;
    }

    // 哪裡是湖、哪裡（蓮花、山、樹）要保持不動；座標依 1080×1912 的背景圖
    function maskCanvas() {
        var W = 216, H = 382, c = document.createElement('canvas'); c.width = W; c.height = H;
        var x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, W, H);
        var d = x.getImageData(0, 0, W, H), p = d.data, n = W * H;
        var still = [[125, 1690, 165, 125], [285, 1770, 170, 70], [210, 1602, 75, 55], [290, 1660, 95, 42], [453, 1703, 85, 36],
                     [990, 1702, 118, 74], [860, 1752, 98, 50], [1050, 1802, 80, 52], [40, 1840, 130, 60], [40, 1600, 90, 50]];
        function ell(e, X, Y) { var a = (X - e[0]) / e[2], b = (Y - e[1]) / e[3]; return Math.max(0, Math.min(1, (1.25 - Math.sqrt(a * a + b * b)) / 0.3)); }
        function ss(a, b, t) { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t); }
        var R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n);
        for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {
            var k = j * W + i, X = (i + .5) * 5, Y = (j + .5) * 1912 / H, s = 0;
            for (var e = 0; e < still.length; e++) s = Math.max(s, ell(still[e], X, Y));
            R[k] = ss(1605, 1660, Y) * (1 - s);
            B[k] = Math.max(s, Y > 280 && Y < 1560 ? 1 - ss(0.66, 0.8, p[k * 4 + 2] / 255) : 0);
        }
        [R, G, B].forEach(function (ch, ci) {          // 邊緣柔化
            for (var pass = 0; pass < 2; pass++) {
                var src = ch.slice();
                for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {
                    var t = 0;
                    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++)
                        t += src[Math.min(H - 1, Math.max(0, j + dy)) * W + Math.min(W - 1, Math.max(0, i + dx))];
                    ch[j * W + i] = t / 9;
                }
            }
            for (var k = 0; k < n; k++) p[k * 4 + ci] = ch[k] * 255;
        });
        for (var k2 = 0; k2 < n; k2++) p[k2 * 4 + 3] = 255;
        return d;
    }

    function tex(unit, repeat, upload) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        upload();
    }
    function shader(type, src) {
        var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
    }

    function resize() {
        var w = art.clientWidth, dpr = Math.min(window.devicePixelRatio || 1, 2);
        var W = Math.max(270, Math.round(Math.min(w * dpr, 1080) * scale)), H = Math.round(W * 1912 / 1080);
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    }
    function draw(t) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform1f(loc.uT, t);
        var r = new Float32Array(24);
        ripples = ripples.filter(function (o) { return t - o.t < 4.5; });
        ripples.forEach(function (o, i) { r.set([o.x, o.y, t - o.t, o.a], i * 4); });
        gl.uniform4fv(loc.uRip, r);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function stop() { cancelAnimationFrame(raf); raf = 0; }
    function off() { stop(); art.classList.remove('gl'); if (canvas) canvas.style.display = 'none'; }
    function loop(now) {
        raf = requestAnimationFrame(loop);
        var dt = now - last;
        if (dt < 30) return;                         // 每秒約 30 格就夠柔，也比較省電
        last = now;
        clock += Math.min(dt, 100) / 1000;
        draw(clock);
        // 跑不順就降解析度，還是不順就退回原本的背景
        frames++; spent += dt;
        if (frames === 45) {
            var avg = spent / frames; frames = 0; spent = 0;
            if (avg > 58) { if (++slow > 3) return off(); scale *= 0.75; resize(); }
        }
    }
    function start() { if (!raf && !document.hidden && art.classList.contains('gl')) { last = performance.now(); frames = spent = 0; raf = requestAnimationFrame(loop); } }

    function ripple(cx, cy, a) {
        var b = art.getBoundingClientRect();
        ripples.push({ x: (cx - b.left) / b.width, y: (cy - b.top) / b.height, t: clock, a: a });
        if (ripples.length > 6) ripples.shift();
    }

    function init() {
        try {
            canvas = document.createElement('canvas');
            canvas.className = 'bg-gl';
            gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
            if (!gl) return;
            prog = gl.createProgram();
            gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
            gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
            gl.linkProgram(prog);
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
            gl.useProgram(prog);
            ['uImg', 'uMask', 'uNoise', 'uT', 'uRip'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
            var a = gl.getAttribLocation(prog, 'a');
            gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
            tex(0, false, function () { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); });
            tex(1, false, function () { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas()); });
            tex(2, true, function () { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, noiseTex()); });
            gl.uniform1i(loc.uNoise, 2); gl.uniform1i(loc.uImg, 0); gl.uniform1i(loc.uMask, 1);
            art.appendChild(canvas);
            resize(); draw(0);
            art.classList.add('gl');
        } catch (err) { console.warn('shader 背景未啟用，使用原本背景', err); off(); return; }

        canvas.addEventListener('webglcontextlost', off);
        window.addEventListener('resize', resize);
        document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
        var lx = 0, ly = 0, lt = 0;
        window.addEventListener('pointerdown', function (e) { lx = e.clientX; ly = e.clientY; lt = performance.now(); ripple(lx, ly, 1); }, { passive: true });
        window.addEventListener('pointermove', function (e) {
            var n = performance.now();
            if (n - lt < 260 || Math.hypot(e.clientX - lx, e.clientY - ly) < 46) return;
            lx = e.clientX; ly = e.clientY; lt = n; ripple(lx, ly, 0.55);
        }, { passive: true });
        start();
    }

    window.bgShader = { draw: function (t) { stop(); clock = t; draw(t); }, ripple: ripple, stop: stop,
        show: function (on) { if (!canvas) return; art.classList.toggle('gl', on); canvas.style.display = on ? '' : 'none'; on ? start() : stop(); } };

    img = new Image();
    img.onload = init;
    img.src = art.getAttribute('data-img') || 'bg-shanshui.webp';
})();
