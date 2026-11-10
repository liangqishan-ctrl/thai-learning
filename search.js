'use strict';

const get = id => document.getElementById(id);
const keyword = get('keyword');
const season = get('season');
const theme = get('theme');
const lesson = get('lesson');
const count = get('result-count');
const results = get('results');
const pageSize = 18;
const seasonPages = ['index.html', 'season2.html', 'season3.html', 'season4.html'];

function normalize(value) {
    return String(value).normalize('NFC').toLowerCase().replace(/[\s\u200b\u200c\u200d]/g, '');
}

function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
}

function linkFor(entry) {
    const base = seasonPages[entry.season - 1] + '#lesson=' + entry.lesson;
    return entry.season <= 2
        ? base + '&question=' + entry.item
        : base + '&story=' + entry.item + '&read=1';
}

function resultCard(entry, keywords) {
    const item = element('li');
    const link = element('a');
    link.href = linkFor(entry);
    const marker = entry.season <= 2 ? '题' : '篇';
    link.append(
        element('p', 'meta', '第' + entry.season + '季 · 第' + entry.lesson + '讲 · 第' + entry.item + marker + ' · ' + entry.theme),
        element('h2', 'title', entry.story ? entry.title + ' · ' + entry.story : entry.title)
    );
    const thai = element('p', 'thai', entry.th);
    thai.lang = 'th';
    link.append(thai, element('p', 'translation', entry.zh));
    const relevantTerms = entry.terms.filter(term => keywords.some(word => normalize(term.join(' ')).includes(word)));
    if (relevantTerms.length) {
        const summary = relevantTerms.slice(0, 3).map(term => term[0] + ' · ' + term[1]).join('　');
        link.append(element('p', 'terms', summary));
    }
    item.append(link);
    return item;
}

function initialize(index) {
    const entries = index.map(entry => ({
        ...entry,
        searchText: normalize([entry.title, entry.story || '', entry.theme, entry.th, entry.zh, ...entry.terms.flat()].join(' ')),
    }));
    for (const name of new Set(entries.map(entry => entry.theme))) theme.add(new Option(name, name));
    for (let n = 1; n <= 18; n++) lesson.add(new Option('第 ' + n + ' 讲', n));
    const params = new URLSearchParams(location.search);
    keyword.value = params.get('q') || '';
    for (const filter of [season, theme, lesson]) {
        const value = params.get(filter.id);
        if (Array.from(filter.options).some(option => option.value === value)) filter.value = value;
    }
    let page = Math.max(1, parseInt(params.get('page'), 10) || 1);

    function render() {
        const keywords = keyword.value.trim().split(/\s+/).map(normalize).filter(Boolean);
        const matching = entries.filter(entry =>
            (!season.value || entry.season === Number(season.value)) &&
            (!theme.value || entry.theme === theme.value) &&
            (!lesson.value || entry.lesson === Number(lesson.value)) &&
            keywords.every(word => entry.searchText.includes(word))
        );
        const pages = Math.max(1, Math.ceil(matching.length / pageSize));
        page = Math.min(page, pages);
        const start = (page - 1) * pageSize;
        results.replaceChildren(...matching.slice(start, start + pageSize).map(entry => resultCard(entry, keywords)));
        count.textContent = matching.length
            ? '找到 ' + matching.length + ' 条 · 显示第 ' + (start + 1) + '–' + Math.min(start + pageSize, matching.length) + ' 条'
            : '没有匹配的课程。试试更短的关键词，或清空部分筛选。';
        get('pagination').hidden = pages === 1;
        get('page-number').textContent = page + ' / ' + pages;
        get('prev').disabled = page === 1;
        get('next').disabled = page === pages;
        const query = new URLSearchParams();
        if (keyword.value.trim()) query.set('q', keyword.value.trim());
        for (const filter of [season, theme, lesson]) if (filter.value) query.set(filter.id, filter.value);
        if (page > 1) query.set('page', page);
        const queryString = query.toString();
        history.replaceState(null, '', location.pathname + (queryString ? '?' + queryString : ''));
    }

    function updateFilters() {
        page = 1;
        render();
    }

    keyword.addEventListener('input', updateFilters);
    for (const filter of [season, theme, lesson]) filter.addEventListener('change', updateFilters);
    get('filters').addEventListener('submit', event => {
        event.preventDefault();
        updateFilters();
    });
    get('filters').addEventListener('reset', () => requestAnimationFrame(updateFilters));
    for (const [id, step] of [['prev', -1], ['next', 1]]) {
        get(id).addEventListener('click', () => {
            page += step;
            render();
            count.scrollIntoView({block: 'start'});
        });
    }
    render();
}

if (typeof thaiSearchIndex === 'undefined') {
    count.textContent = '课程索引未加载。请刷新网页后重试。';
} else {
    initialize(thaiSearchIndex);
}
