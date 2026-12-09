"""Embed short-course glosses and build the four-season search index."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

ROOT = Path(__file__).resolve().parent
PAGES = ['season1.html', 'season2.html', 'season3.html', 'season4.html']
THEMES = {
    'A': '问候与沟通',
    'B': '餐饮与饮品',
    'C': '购物与付款',
    'D': '交通与问路',
    'E': '住宿与居家',
    'F': '时间与天气',
    'G': '旅行与文化',
    'H': '健康与运动',
    'I': '办事与服务',
}
# One topic per lesson. The lesson order matches the course directory.
LESSON_THEMES = {
    1: 'AABCD FEAHB CFHDG IAA',
    2: 'ECGIH EIDGG HBIIG DAA',
    3: 'BBCCB BCCD D EEF A E I E A',
    4: 'FABBC CDEAA IIGD A A A A',
}
LESSON_THEMES = {season: codes.replace(' ', '') for season, codes in LESSON_THEMES.items()}


def safe_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')


def read_short_lessons(html):
    match = re.search(r'const fullCourseData(?:Season2)? = (\[[\s\S]*?\n    \]);', html)
    if not match:
        raise ValueError('找不到短句题库')
    node = os.environ.get('NODE') or shutil.which('node')
    if not node:
        raise RuntimeError('请安装 Node.js 或设置 NODE')
    # Only the course's array literal is evaluated, without access to its browser script.
    source = match[1]
    return json.loads(subprocess.check_output(
        [node, '-e', '''
        const fs = require('node:fs');
        const vm = require('node:vm');
        const source = fs.readFileSync(0, 'utf8');
        process.stdout.write(JSON.stringify(vm.runInNewContext('(' + source + ')', {}, {timeout: 1000})));
        '''], input=source.encode()
    ))


def load_vocabulary():
    vocabulary = {}
    for line in (ROOT / 'short-vocabulary.txt').read_text().splitlines():
        if not line.strip():
            continue
        if line.startswith('@'):
            key = tuple(map(int, line[1:].split('|')))
            assert key not in vocabulary, key
            vocabulary[key] = []
            continue
        entries = []
        for item in line.split('~'):
            word, meaning = item.split('=', 1)
            meaning, _, note = meaning.partition('/')
            entries.append([word, meaning, note])
        vocabulary[key].append(entries)
    assert len(vocabulary) == 36
    return vocabulary


def build():
    vocabulary = load_vocabulary()
    index = []
    for season, page in enumerate(PAGES, 1):
        codes = LESSON_THEMES[season]
        assert len(codes) == 18 and set(codes) <= THEMES.keys(), (season, codes)
        path = ROOT / page
        html = path.read_text()
        if season <= 2:
            embedded = {}
            lessons = read_short_lessons(html)
            assert len(lessons) == 18
            for lesson in lessons:
                number = lesson['id']
                glosses = vocabulary[season, number]
                assert len(lesson['list']) == len(glosses) == 5
                embedded[number] = glosses
                for question, (record, terms) in enumerate(zip(lesson['list'], glosses), 1):
                    thai, _, chinese = record[:3]
                    assert len(terms) >= 2 and all(term[0] in thai for term in terms), (season, number, question, thai, terms)
                    index.append({
                        'season': season, 'lesson': number, 'item': question,
                        'theme': THEMES[codes[number - 1]], 'title': lesson['title'],
                        'th': thai, 'zh': chinese, 'terms': terms,
                    })
            pattern = r'(<script id="short-vocabulary" type="application/json">).*?(</script>)'
            html, replaced = re.subn(pattern, lambda match: match[1] + safe_json(embedded) + match[2], html, count=1, flags=re.S)
            assert replaced == 1
            path.write_text(html)
        else:
            course = json.loads(re.search(r'<script id="course-data" type="application/json">(.*?)</script>', html, re.S)[1])
            for lesson in course['lessons']:
                number = lesson['n']
                for item, story in enumerate(lesson['stories'], 1):
                    index.append({
                        'season': season, 'lesson': number, 'item': item,
                        'theme': THEMES[codes[number - 1]], 'title': lesson['title'],
                        'story': story['title'], 'th': story['th'], 'zh': story['zh'],
                        'terms': story['vocab'],
                    })
    assert len(index) == 360
    (ROOT / 'search-index.js').write_text('const thaiSearchIndex = ' + safe_json(index) + ';\n')
    print(f'已生成四季搜索索引，共 {len(index)} 条。')


if __name__ == '__main__':
    build()
