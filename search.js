'use strict';

const get = id => document.getElementById(id);
const keyword = get('keyword');
const season = get('season');
const theme = get('theme');
const lesson = get('lesson');
const count = get('result-count');
const results = get('results');
const pageSize = 18;
const seasonPages = ['season1.html', 'season2.html', 'season3.html', 'season4.html'];
let activeUtterance;
let activeButton;
let speechWatch;
let speechFallback;

function normalize(value) {
    return String(value).normalize('NFC').toLowerCase().replace(/[\s\u200b\u200c\u200d]/g, '');
}

function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
}

function resetSpeechButton() {
    if (activeButton) activeButton.textContent = activeButton.dataset.speechLabel || '▶ 听发音';
    activeButton = null;
}

function stopSpeech() {
    activeUtterance = null;
    clearTimeout(speechWatch);
    resetSpeechButton();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
}

function speak(text, button) {
    const status = get('speech-status');
    const synth = window.speechSynthesis;
    stopSpeech();
    if (speechFallback) speechFallback.remove();
    speechFallback = null;
    status.textContent = '';

    function fallback(message) {
        status.textContent = message;
        if (!button.isConnected) return;
        const link = element('a', 'speech-fallback', '在 Google 翻译里听');
        link.href = 'https://translate.google.com/?sl=th&tl=zh-CN&text=' + encodeURIComponent(text) + '&op=translate';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        button.after(link);
        speechFallback = link;
    }

    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
        fallback('此浏览器没有泰语朗读，可用刚才按钮旁的备用试听。');
        return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    activeUtterance = utterance;
    activeButton = button;
    button.dataset.speechLabel = button.textContent;
    button.textContent = '正在启动…';
    utterance.lang = 'th-TH';
    utterance.rate = Number(get('speech-rate').value);
    const voice = synth.getVoices().find(item => /^th(?:[-_]|$)/i.test(item.lang));
    if (voice) utterance.voice = voice;
    function done() {
        if (activeUtterance !== utterance) return false;
        clearTimeout(speechWatch);
        activeUtterance = null;
        resetSpeechButton();
        return true;
    }
    utterance.onstart = () => {
        if (activeUtterance !== utterance) return;
        clearTimeout(speechWatch);
        button.textContent = '再听一次';
    };
    utterance.onend = done;
    utterance.onerror = event => {
        if (done() && !['canceled', 'interrupted'].includes(event.error)) {
            fallback('泰语发音未能播放，可用刚才按钮旁的备用试听。');
        }
    };
    speechWatch = setTimeout(() => {
        if (done()) {
            synth.cancel();
            fallback('泰语发音未能启动，可用刚才按钮旁的备用试听。');
        }
    }, 4500);
    try { synth.speak(utterance); }
    catch (_) {
        if (done()) fallback('泰语发音未能播放，可用刚才按钮旁的备用试听。');
    }
}

function playButton(label, thai, spokenLabel = label) {
    const button = element('button', '', label);
    button.type = 'button';
    button.setAttribute('aria-label', spokenLabel + '：' + thai);
    button.addEventListener('click', () => speak(thai, button));
    return button;
}

function lookupExamples(group, entry) {
    if (typeof thaiLookupExamples === 'undefined') return undefined;
    return thaiLookupExamples[group][JSON.stringify([entry.theme, entry.th, entry.zh])];
}

const driveVocabUpdates = [
    typeof thaiDriveUpdate !== 'undefined' ? thaiDriveUpdate : null,
    typeof thaiDriveMeat !== 'undefined' ? thaiDriveMeat : null
].filter(Boolean);

function driveContext(group, entry) {
    const key = group + JSON.stringify([entry.theme, entry.th, entry.zh]);
    return driveVocabUpdates.map(update => update.contexts[key]).find(Boolean);
}

function sourceContextDetail(entry) {
    const context = entry.driveContext;
    if (!context) return null;
    const detail = element('details', 'book-detail drive-context');
    const thai = element('p', 'example-th', context.pair[0]);
    thai.lang = 'th';
    detail.append(element('summary', '', '场景补充 · ' + context.title),
        element('p', 'pronunciation', context.definition + ' · ' + context.roman),
        thai, element('p', 'example-zh', context.pair[1]),
        playButton('听场景句', context.pair[0]),
        element('p', 'note', context.note));
    return detail;
}

function examplesDetail(entry) {
    if (!entry.examples?.length) return null;
    const detail = element('details', 'book-detail lookup-example-detail');
    const list = element('ol', 'lookup-examples');
    detail.append(element('summary', '', '3 个例句 · 可点读'), list);
    for (const [i, [thai, chinese]] of entry.examples.entries()) {
        const row = element('li', 'lookup-example');
        const sentence = element('p', 'example-th', thai);
        sentence.lang = 'th';
        row.append(sentence, element('p', 'example-zh', chinese), playButton('听例句', thai, '听例句 ' + (i + 1)));
        list.append(row);
    }
    return detail;
}

function linkFor(entry) {
    const base = seasonPages[entry.season - 1] + '#lesson=' + entry.lesson;
    return entry.season <= 2
        ? base + '&question=' + entry.item
        : base + '&story=' + entry.item + '&read=1';
}

function courseCard(entry, keywords) {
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
    const relevantTerms = entry.terms.filter(term =>
        keywords.some(word => normalize(term.join(' ')).includes(word))
    );
    if (relevantTerms.length) {
        const summary = relevantTerms.slice(0, 3).map(term => term[0] + ' · ' + term[1]).join('　');
        link.append(element('p', 'terms', summary));
    }
    item.append(link);
    return item;
}

function referenceCard(entry) {
    const item = element('li', 'reference-card');
    const thai = element('p', 'thai', entry.th);
    thai.lang = 'th';
    const actions = element('div', 'reference-actions');
    actions.append(playButton('▶ 听发音', entry.th, '朗读'));
    item.append(
        element('p', 'meta', '随手查 · ' + entry.title),
        element('h2', '', entry.zh),
        thai,
        element('p', 'note', entry.note),
        actions
    );
    const detail = examplesDetail(entry);
    if (detail) item.append(detail);
    const context = sourceContextDetail(entry);
    if (context) item.append(context);
    return item;
}

function bookCard(entry) {
    const item = element('li', 'reference-card book-card');
    const thai = element('p', 'thai', entry.th);
    thai.lang = 'th';
    const actions = element('div', 'reference-actions');
    actions.append(playButton('▶ 听发音', entry.th, '朗读'));
    item.append(element('p', 'meta', '日常词汇本 · ' + entry.title),
        element('h2', '', entry.zh), thai);
    const pronunciation = [entry.roman, entry.hint].filter(Boolean);
    if (pronunciation.length) item.append(element('p', 'pronunciation', '读音提示：' + pronunciation.join(' · ')));
    item.append(actions);
    const detail = examplesDetail(entry);
    if (detail) {
        if (entry.note) detail.append(element('p', 'note', entry.note));
        item.append(detail);
    } else if (entry.note) {
        item.append(element('p', 'note', entry.note));
    }
    const context = sourceContextDetail(entry);
    if (context) item.append(context);
    if (entry.theme === 'daily-15' && entry.example) {
        const legacy = element('details', 'book-detail');
        const color = element('p', 'example-th', entry.example);
        color.lang = 'th';
        legacy.append(element('summary', '', '传统配色'), color,
            element('p', 'example-zh', entry.exampleZh), playButton('听颜色', entry.example));
        item.append(legacy);
    }

    return item;
}

function matchesScope(entry, scope, category, lessonNumber) {
    const inScope = !scope || (scope === 'reference' ? entry.kind === 'topic'
        : ['book','study','practice'].includes(scope) ? entry.kind === scope : entry.season === Number(scope));
    return inScope &&
        (!category || entry.theme === category) &&
        (!lessonNumber || entry.lesson === Number(lessonNumber));
}

function keepSearchData(keep, book) {
    const names = new Map(book.sections.map(x => [x.name, x.id]));
    const sections = [...book.sections], entries = [...book.entries], study = [];
    for (const word of keep.vocab) {
        if (!names.has(word.theme)) {
            const id = 'daily-extra-' + (names.size - book.sections.length + 1);
            names.set(word.theme, id);
            sections.push({id, name: word.theme});
        }
        entries.push({...word, kind: 'book', theme: names.get(word.theme), examples: lookupExamples('k', word), driveContext: driveContext('k', word)});
    }
    for (const item of keep.courses) study.push({
        ...item, kind: 'study', th: item.rows[0] || '', zh: item.rows.slice(1).join(' '),
        terms: [], link: 'keep-study.html?view=course&id=' + item.id
    });
    for (const item of keep.practice) {
        for (const [i, group] of item.groups.entries()) study.push({
            title: item.title + ' · ' + group.title, kind: 'practice', theme: item.title,
            th: group.pattern, zh: group.meaning,
            terms: group.items.map(x => [x.th, x.zh]),
            link: 'keep-study.html?view=practice&id=' + item.id + '#group-' + (i + 1)
        });
    }
    return {sections, entries, study};
}

function studyCard(entry, keywords) {
    const item = element('li');
    const link = element('a');
    link.href = entry.link;
    link.append(element('p', 'meta', entry.kind === 'practice' ? '替换练习' : '口语课程 · ' + entry.theme),
        element('h2', 'title', entry.title), element('p', 'translation', entry.th));
    if (entry.kind === 'practice') link.append(element('p', 'translation', entry.zh));
    const related = entry.terms.find(pair => keywords.length && keywords.every(k => normalize(pair.join(' ')).includes(k)));
    if (related) link.append(element('p', 'terms', related.join(' · ')));
    item.append(link);
    return item;
}

function initialize(courseIndex, reference, book) {
    get('book-summary').textContent = '日常词汇本 · ' + book.sections.length + ' 类 · ' + book.entries.length + ' 条';
    const entries = [...reference.entries.map(entry => ({...entry, examples: lookupExamples('q', entry), driveContext: driveContext('q', entry)})), ...courseIndex, ...book.entries, ...(book.study || [])].map(entry => ({
        ...entry,
        searchText: normalize([
            entry.title, entry.story || '', entry.theme, entry.th, entry.zh,
            entry.note || '', entry.roman || '', entry.hint || '', entry.example || '',
            entry.exampleZh || '', entry.exampleRoman || '', entry.exampleHint || '', ...entry.terms.flat(),
            ...((entry.driveContext && [entry.driveContext.title, entry.driveContext.roman, entry.driveContext.definition, entry.driveContext.note, ...entry.driveContext.pair]) || [])
        ].join(' ')),
    }));
    for (const name of new Set(entries.filter(entry => entry.kind !== 'book').map(entry => entry.theme))) theme.add(new Option(name, name));
    if (book.sections.length) {
        const groups = element('optgroup');
        groups.label = '日常词汇本';
        for (const section of book.sections) groups.append(new Option(section.name, section.id));
        theme.append(groups);
    }
    for (let n = 1; n <= 18; n++) lesson.add(new Option('第 ' + n + ' 讲', n));
    const buttons = new Map();
    for (const topic of reference.topics) {
        const button = element('button', '', topic.name);
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', () => {
            keyword.value = '';
            season.value = 'reference';
            theme.value = topic.name;
            lesson.value = '';
            page = 1;
            render();
            count.scrollIntoView({block: 'start', behavior: 'instant'});
        });
        buttons.set(topic.name, button);
        get('topic-buttons').append(button);
    }
    const bookButtons = new Map();
    function openBook(section = '') {
        keyword.value = '';
        season.value = 'book';
        theme.value = section;
        lesson.value = '';
        page = 1;
        render();
        count.scrollIntoView({block: 'start', behavior: 'instant'});
    }
    get('browse-book').addEventListener('click', () => openBook());
    for (const section of book.sections) {
        const button = element('button', '', section.name);
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', () => openBook(section.id));
        bookButtons.set(section.id, button);
        get('book-buttons').append(button);
    }
    const params = new URLSearchParams(location.search);
    keyword.value = params.get('q') || '';
    for (const filter of [season, theme, lesson]) {
        const value = params.get(filter.id);
        if (Array.from(filter.options).some(option => option.value === value)) filter.value = value;
    }
    let page = Math.max(1, parseInt(params.get('page'), 10) || 1);

    function render() {
        const isLookup = ['reference', 'book', 'study', 'practice'].includes(season.value);
        if (isLookup) lesson.value = '';
        lesson.disabled = isLookup;
        const keywords = keyword.value.trim().split(/\s+/).map(normalize).filter(Boolean);
        const matching = entries.filter(entry =>
            matchesScope(entry, season.value, theme.value, lesson.value) &&
            keywords.every(word => entry.searchText.includes(word))
        );
        if (keywords.length) {
            const query = keywords.join('');
            const score = entry => entry.kind === 'book'
                ? (normalize(entry.th) === query || normalize(entry.zh).replace(/[。！？]/g, '') === query ? 2
                   : keywords.every(word => normalize([entry.th, entry.zh, entry.roman].join(' ')).includes(word)) ? 1 : 0)
                : 0;
            matching.sort((a, b) => score(b) - score(a));
        }
        const pages = Math.max(1, Math.ceil(matching.length / pageSize));
        page = Math.min(page, pages);
        const start = (page - 1) * pageSize;
        const cards = matching.slice(start, start + pageSize).map(entry =>
            entry.kind === 'topic' ? referenceCard(entry) : entry.kind === 'book' ? bookCard(entry) : entry.link ? studyCard(entry, keywords) : courseCard(entry, keywords)
        );
        if (activeUtterance) stopSpeech();
        results.replaceChildren(...cards);
        count.textContent = matching.length
            ? '找到 ' + matching.length + ' 条 · 显示第 ' + (start + 1) + '–' + Math.min(start + pageSize, matching.length) + ' 条'
            : '没有匹配内容。试试更短的词，或清空部分筛选。';
        const selectedTopic = reference.topics.find(topic =>
            topic.name === theme.value && season.value === 'reference'
        );
        get('topic-guide').hidden = !selectedTopic;
        get('topic-guide').textContent = selectedTopic ? selectedTopic.guide : '';
        for (const [name, button] of buttons) {
            button.setAttribute('aria-pressed', String(Boolean(selectedTopic && name === selectedTopic.name)));
        }
        const selectedSection = book.sections.find(section => section.id === theme.value);
        if (season.value === 'book') get('book-panel').open = true;
        get('book-guide').hidden = !(selectedSection && selectedSection.guide);
        get('book-guide').textContent = selectedSection ? selectedSection.guide : '';
        for (const [id, button] of bookButtons) button.setAttribute('aria-pressed', String(id === theme.value));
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
    season.addEventListener('change', () => {
        if (theme.value && !entries.some(entry => matchesScope(entry, season.value, theme.value, ''))) theme.value = '';
        updateFilters();
    });
    theme.addEventListener('change', () => {
        if (theme.value.startsWith('daily-')) season.value = 'book';
        else if (theme.value && !entries.some(entry => matchesScope(entry, season.value, theme.value, ''))) season.value = '';
        updateFilters();
    });
    lesson.addEventListener('change', updateFilters);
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
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopSpeech();
    });
    render();
}

if (typeof thaiSearchIndex === 'undefined' || typeof thaiQuickReference === 'undefined') {
    count.textContent = '内容索引未加载。请刷新网页后重试。';
} else {
    const book = typeof thaiVocabularyBook === 'undefined' ? {sections: [], entries: []} : {
        ...thaiVocabularyBook, entries: thaiVocabularyBook.entries.map(entry => ({...entry, examples: lookupExamples('b', entry), driveContext: driveContext('b', entry)}))
    };
    // Merge the original book and its Keep categories first so existing category IDs remain stable.
    const expanded = typeof thaiKeepStudy === 'undefined' ? book : keepSearchData(thaiKeepStudy, book);
    for (const update of driveVocabUpdates) {
        expanded.sections.push(...update.sections);
        expanded.entries.push(...update.entries);
    }
    initialize(thaiSearchIndex, thaiQuickReference, expanded);
}
