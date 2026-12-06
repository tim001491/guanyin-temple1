# 產生測字頁用的拆字資料（cezi-data.txt）
# 主要來源：hfhchan/ids（Henry Chan，MIT 授權，香港繁體字形，github.com/hfhchan/ids）
# 補充來源：CJK Decomposition Data（Gavin Grover，Apache-2.0/MIT，github.com/amake/cjk-decomp）
# 規則：只放合體字的第一層拆法；獨體字（例如 王、木、東）不放，網頁上顯示「獨體字」交給 AI 解。
# 用法（在網站根目錄執行）：
#   python3 tools/cezi_data_build.py <hfhchan/ids 的 release/ids-*.txt> <amake/cjk-decomp 的 cjk-decomp.txt> cezi/data.txt
import re, sys

HF, CJK, OUT = sys.argv[1], sys.argv[2], sys.argv[3]

IDC_ARITY = {'⿰': 2, '⿱': 2, '⿲': 3, '⿳': 3, '⿴': 2, '⿵': 2, '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2}
LABEL = {'⿰': '左右', '⿲': '左中右', '⿱': '上下', '⿳': '上中下', '⿴': '全包圍', '⿵': '上包', '⿶': '下包',
         '⿷': '左包', '⿸': '左上包', '⿹': '右上包', '⿺': '左下包', '⿻': '穿插'}
CODE = {'左右': 'a', '左中右': 'A', '上下': 'd', '上中下': 'D', '全包圍': 's', '左包': 'L', '右包': 'R', '上包': 'T',
        '下包': 'B', '左上包': 'P', '右上包': 'Q', '左下包': 'Z', '右下包': 'Y', '品字形': 'p', '田字形': 'q', '重疊': 'o', '穿插': 'w'}
# 罕用字形 → 手機看得到的常見寫法（只收形狀一看就是那個字的）
NORMALIZE = {'𧾷': '足', '𡈼': '王', '𤣩': '王', '𥫗': '竹', '𦍌': '羊', '𩙿': '食', '⺮': '竹', '⺶': '羊', '⺷': '羊',
             '⺹': '耂', '⺌': '⺌', '⺍': '⺍', '⻊': '足', '⺾': '艹', '⺿': '艹', '⻀': '艹', '⻌': '辶', '⻍': '辶', '⻎': '辶',
             '⺅': '亻', '⺡': '氵', '⺘': '扌', '⺖': '忄', '⺉': '刂', '⺨': '犭', '⺭': '礻', '⻂': '衤', '⺮': '竹', '⻖': '阝', '⻏': '阝',
             '⺣': '灬', '⺤': '爫', '⺥': '爫', '⺧': '牛', '⺩': '王', '⺫': '罒', '⺲': '罒', '⻗': '雨', '⻞': '食', '⻟': '飠', '⻝': '食',
             '⺼': '月', '⺝': '月', '⺜': '日', '⺙': '攵', '⺯': '糸', '⺰': '纟', '⻈': '讠', '⻉': '贝', '⻋': '车', '⻐': '钅', '⻔': '门',
             '⻚': '页', '⻢': '马', '⻥': '鱼', '⻦': '鸟', '⺆': '冂', '⺊': '卜', '⺁': '厂', '⺄': '乙'}
NORMALIZE.update({'靑': '青', '兪': '俞', '眞': '真', '尙': '尚', '吿': '告', '査': '查', '敎': '教', '卽': '即', '旣': '既',
                  '鄕': '鄉', '爲': '為', '僞': '偽', '衞': '衛', '産': '產', '絶': '絕', '郞': '郎', '巿': '市'})
EXTRA_OK = set('⺀⺌⺍⺈')
# 測字常用、但字形資料當成獨體字的幾個字：照傳統拆法補上
OVERRIDE = {'回': ('全包圍', ['囗', '口']), '坐': ('上下', ['人', '人', '土']), '巫': ('穿插', ['工', '人', '人']),
            '凶': ('下包', ['凵', '乂']), '同': ('上包', ['冂', '一', '口']), '夷': ('穿插', ['大', '弓']),
            '東': ('穿插', ['木', '日']), '貴': ('上中下', ['中', '一', '貝']), '贏': ('上中下', ['亡', '口', '月', '貝', '凡']),
            '康': ('左上包', ['广', '隶'])}

def norm(c): return NORMALIZE.get(c, c)
def visible(c):
    c = norm(c)
    if len(c) != 1: return False
    o = ord(c)
    return 0x4E00 <= o <= 0x9FFF or 0x3400 <= o <= 0x4DBF or c in EXTRA_OK

def tokenize(s):
    return re.findall(r'\{[^}]*\}|.', s)

def parse(tokens, i=0):
    t = tokens[i]
    if t in IDC_ARITY:
        kids = []
        j = i + 1
        for _ in range(IDC_ARITY[t]):
            k, j = parse(tokens, j)
            kids.append(k)
        return (t, kids), j
    return t, i + 1

def leaves(node):
    if isinstance(node, str): return [node]
    out = []
    for k in node[1]: out += leaves(k)
    return out

def hf_entry(ch, ids):
    """回傳 ('atomic', None) / ('ok', (label, parts)) / ('bad', None)"""
    ids = ids.strip()
    if not ids: return ('bad', None)
    toks = tokenize(ids)
    if len(toks) == 1:
        return ('atomic', None)              # 本身（或同字異寫）＝獨體字
    if toks[0] not in IDC_ARITY: return ('bad', None)
    try:
        tree, end = parse(toks)
    except IndexError:
        return ('bad', None)
    if end != len(toks): return ('bad', None)
    op, kids = tree
    parts = []
    for k in kids: parts += leaves(k)
    if any(p.startswith('{') or p == '〓' or not visible(p) for p in parts): return ('bad', None)
    parts = [norm(p) for p in parts]
    if len(parts) > 6: return ('bad', None)
    label = LABEL[op]
    def span(node, o):
        if isinstance(node, tuple) and node[0] == o: return sum(span(k, o) for k in node[1])
        if isinstance(node, tuple) and node[0] == {'⿰': '⿲', '⿱': '⿳'}[o]: return sum(span(k, o) for k in node[1])
        return 1
    if op in ('⿰', '⿲'): label = '左中右' if span(tree, '⿰') >= 3 else '左右'
    if op in ('⿱', '⿳'): label = '上中下' if span(tree, '⿱') >= 3 else '上下'
    # 重複部件（林、森、品、晶、炎…）
    if len(set(parts)) == 1:
        if len(parts) == 3 and (op == '⿱' or op == '⿳'):
            # ⿱X⿰XX 品字形
            if isinstance(kids[1], tuple) and kids[1][0] == '⿰': label = '品字形'
        if len(parts) == 4 and op == '⿱' and all(isinstance(k, tuple) and k[0] == '⿰' for k in kids): label = '田字形'
    return ('ok', (label, parts))

hf = {}
for line in open(HF, encoding='utf-8'):
    p = line.rstrip('\n').split('\t')
    if len(p) >= 3 and len(p[1]) == 1:
        hf[p[1]] = hf_entry(p[1], p[2])

# 補充來源：cjk-decomp
src = open('tools/cezi_data_cjkdecomp.py', encoding='utf-8').read()
ns = {}
exec(src.split('# 收錄範圍')[0].replace("SRC, OUT = sys.argv[1], sys.argv[2]", f"SRC = {CJK!r}"), ns)
cjk_expand = ns['expand']

def is_bmp_han(ch):
    return len(ch) == 1 and (0x4E00 <= ord(ch) <= 0x9FFF or 0x3400 <= ord(ch) <= 0x4DBF)

charset = set()
for enc, (lo_hi, hi_hi) in (('big5', (0xA4, 0xF9)), ('gb2312', (0xB0, 0xF7))):
    for hi in range(lo_hi, hi_hi + 1):
        for lo in range(0x40, 0xFF):
            try: ch = bytes([hi, lo]).decode(enc)
            except Exception: continue
            if is_bmp_han(ch): charset.add(ch)

out, atomic, stat = {}, set(), {'hf': 0, 'cjk': 0, 'atomic': 0, 'none': 0}
todo, seen = list(charset), set()
while todo:
    ch = todo.pop()
    if ch in seen: continue
    seen.add(ch)
    r = None
    kind, val = hf.get(ch, ('missing', None))
    if ch in OVERRIDE:
        r = OVERRIDE[ch]; stat['hf'] += 1
    elif kind == 'ok':
        r = val; stat['hf'] += 1
    elif kind == 'atomic':
        atomic.add(ch); stat['atomic'] += 1
    else:
        c = cjk_expand(ch)
        if c:
            lab = {'左包': '左包', '右包': '右包', '上包': '上包', '下包': '下包'}.get(c[2], c[2])
            r = (lab, [norm(x) for x in c[1]]); stat['cjk'] += 1
        else:
            stat['none'] += 1
    if r:
        out[ch] = r
        for p in r[1]:
            if p not in seen and is_bmp_han(p): todo.append(p)

# 獨體字只寫「字＋-」，讓網頁分得出「獨體字」和「資料裡沒有、結構特別的字」
rows = {ch: ch + CODE[out[ch][0]] + ''.join(out[ch][1]) for ch in out}
rows.update({ch: ch + '-' for ch in atomic if ch not in out})
lines = [rows[ch] for ch in sorted(rows, key=ord)]
header = ('# 測字拆字資料：每行＝字＋結構代碼＋部件（「字-」＝獨體字）。結構代碼 a左右 A左中右 d上下 D上中下 s全包圍 T上方包圍 B下方包圍 L左方包圍 R右方包圍 P左上包圍 Q右上包圍 Z左下包圍 Y右下包圍 w穿插 p品字形 q田字形 o重疊\n'
          '# 來源：hfhchan/ids（MIT，© Henry Chan）；CJK Decomposition Data（Apache-2.0，© Gavin Grover）。依「只拆合體字第一層」整理。\n')
open(OUT, 'w', encoding='utf-8').write(header + '\n'.join(lines) + '\n')
big5_common = []
for hi in range(0xA4, 0xC7):
    for lo in list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF)):
        try: c = bytes([hi, lo]).decode('big5')
        except Exception: continue
        if is_bmp_han(c): big5_common.append(c)
cov = sum(1 for c in big5_common if c in out)
print(stat, 'entries', len(lines), 'bytes', len(open(OUT, 'rb').read()), 'big5常用 split', cov, '/', len(big5_common))
