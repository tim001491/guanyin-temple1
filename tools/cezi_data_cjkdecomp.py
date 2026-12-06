# 測字拆字資料的補充來源：讀 cjk-decomp.txt，提供 expand()（由 tools/cezi_data_build.py 載入使用）
# 來源：CJK Decomposition Data（Gavin Grover，github.com/amake/cjk-decomp，採 Apache-2.0 / MIT 授權）
# 規則：只保留「合體字」的第一層拆法（左右、上下、包圍、重複），而且每個部件都是看得到的字或偏旁；
#       筆畫級的拆法（例如 日＝口＋一、木＝十＋八）一律當獨體字，留給 AI 用增減筆畫去解。
import re, sys, collections

SRC, OUT = sys.argv[1], sys.argv[2]
recs = {}
for line in open(SRC, encoding='utf-8'):
    m = re.match(r'^([^:]+):([a-z0-9/]+)\((.*)\)$', line.rstrip('\n'))
    if m:
        k, t, c = m.groups()
        recs[k] = (t, [x for x in c.split(',') if x])

# 部首補充區的偏旁 → 一般漢字區裡同樣的字形（手機字型才顯示得出來）
RADICAL_NORMALIZE = {
    '⺹': '耂', '⺮': '竹', '⺌': '⺌', '⺍': '⺍', '⺈': '⺈', '⺊': '卜', '⺁': '厂', '⺄': '乙', '⺆': '冂',
    '⺼': '月', '⺻': '聿', '⺶': '⺶', '⺷': '⺷', '⺺': '⺺', '⺧': '牛', '⺨': '犭', '⺩': '王', '⺪': '疋', '⺫': '罒',
    '⺬': '示', '⺭': '礻', '⺲': '罒', '⺳': '网', '⺴': '罒', '⺵': '罒', '⺸': '⺸', '⺽': '臼', '⺾': '艹', '⺿': '艹',
    '⻀': '艹', '⻂': '衤', '⻃': '襾', '⻄': '西', '⻅': '见', '⻆': '角', '⻇': '角', '⻈': '讠', '⻉': '贝', '⻋': '车',
    '⻌': '辶', '⻍': '辶', '⻎': '辶', '⻏': '阝', '⻐': '钅', '⻑': '長', '⻒': '镸', '⻓': '长', '⻔': '门', '⻖': '阝',
    '⻗': '雨', '⻘': '青', '⻙': '韦', '⻚': '页', '⻛': '风', '⻜': '飞', '⻝': '食', '⻞': '食', '⻟': '飠', '⻠': '饣',
    '⻡': '首', '⻢': '马', '⻣': '骨', '⻤': '鬼', '⻥': '鱼', '⻦': '鸟', '⻧': '卤', '⻨': '麦', '⻩': '黄', '⻪': '黾',
    '⻫': '齐', '⻬': '斉', '⻭': '齿', '⻯': '龙', '⻰': '龍', '⻱': '龜', '⻲': '亀', '⻳': '龟', '⺀': '⺀', '⺅': '亻',
    '⺉': '刂', '⺋': '㔾', '⺏': '尢', '⺐': '尣', '⺑': '尣', '⺒': '巳', '⺓': '幺', '⺔': '彑', '⺖': '忄', '⺗': '㣺',
    '⺘': '扌', '⺙': '攵', '⺛': '旡', '⺜': '日', '⺝': '月', '⺞': '歺', '⺟': '母', '⺠': '民', '⺡': '氵', '⺢': '氺',
    '⺣': '灬', '⺤': '爫', '⺥': '爫', '⺦': '丬', '⺯': '糸', '⺰': '纟', '⺱': '冈',
}

def is_bmp_han(ch):
    return len(ch) == 1 and (0x4E00 <= ord(ch) <= 0x9FFF or 0x3400 <= ord(ch) <= 0x4DBF)

def norm(ch):
    return RADICAL_NORMALIZE.get(ch, ch)

def visible(ch):
    """部件看得到：一般漢字區、擴充 A 區的常見偏旁，或少數部首補充區字形。"""
    ch = norm(ch)
    if len(ch) != 1: return False
    o = ord(ch)
    if 0x4E00 <= o <= 0x9FFF: return True
    if ch in '㔾㣺⺀⺌⺍⺈⺶⺷⺺⺸': return True
    return False

STRUCT = {'a': '左右', 'd': '上下', 's': '全包圍', 'sl': '左包', 'sr': '右包', 'st': '上包', 'sb': '下包',
          'stl': '左上包', 'str': '右上包', 'sbl': '左下包', 'sbr': '右下包'}

def expand(code):
    """把一筆紀錄攤成一層可見部件；拆不出有意義的部件就回傳 None。"""
    if code not in recs: return None
    t, comps = recs[code]
    base = t.split('/')[0]
    mod = t.split('/')[1] if '/' in t else ''
    if mod in ('m', 'o'): return None            # 揉合、交疊：不是乾淨的拆法
    if base in STRUCT:
        parts = []
        for c in comps:
            if c.isdigit():                       # 中間部件（不在 Unicode 裡）：再往下攤一層
                sub = expand(c)
                if not sub: return None
                if sub[0] != base and base in ('a', 'd'): return None   # 方向不同就不攤，避免排錯
                parts += sub[1]
            else:
                if not visible(c): return None
                parts.append(norm(c))
        if len(parts) < 2: return None
        label = STRUCT[base]
        if base == 'a' and len(parts) >= 3: label = '左中右'
        if base == 'd' and len(parts) >= 3: label = '上中下'
        return (base, parts, label)
    m = re.match(r'^r(\d)?(a|d|tr|sq|gw|x|dia)?$', base)
    if m and comps and not comps[0].isdigit() and visible(comps[0]):
        n = int(m.group(1) or 2)
        shape = m.group(2) or ''
        label = {'a': '左右', 'd': '上下', 'tr': '品字形', 'sq': '田字形'}.get(shape, '重疊')
        if base == 'ra': label = '左右'
        if base == 'rd': label = '上下'
        return ('r', [norm(comps[0])] * n, label)
    return None

# 收錄範圍：繁體（Big5）與簡體（GB2312）常用字，再加上它們用到的部件
charset = set()
for enc, ranges in (('big5', [(0xA4, 0xF9)]), ('gb2312', [(0xB0, 0xF7)])):
    for hi in range(ranges[0][0], ranges[0][1] + 1):
        for lo in range(0x40, 0xFF):
            try:
                ch = bytes([hi, lo]).decode(enc)
            except Exception:
                continue
            if is_bmp_han(ch): charset.add(ch)

out = {}
todo = list(charset)
seen = set()
while todo:
    ch = todo.pop()
    if ch in seen: continue
    seen.add(ch)
    r = expand(ch)
    if r:
        out[ch] = r
        for p in r[1]:
            if p not in seen and is_bmp_han(p): todo.append(p)

CODE = {'左右': 'a', '左中右': 'a', '上下': 'd', '上中下': 'd', '全包圍': 's', '左包': 'L', '右包': 'R', '上包': 'T',
        '下包': 'B', '左上包': 'P', '右上包': 'Q', '左下包': 'Z', '右下包': 'Y', '品字形': 'p', '田字形': 'q', '重疊': 'o'}
lines = []
for ch in sorted(out, key=ord):
    base, parts, label = out[ch]
    lines.append(ch + CODE[label] + ''.join(parts))
open(OUT, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
big5_common = [bytes([hi, lo]).decode('big5') for hi in range(0xA4, 0xC7) for lo in list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF)) if not (hi == 0xC6 and lo > 0x7E)]
cov = sum(1 for c in big5_common if c in out)
print('entries', len(lines), 'bytes', len(open(OUT, 'rb').read()), 'big5-常用 covered', cov, '/', len(big5_common))
