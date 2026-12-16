import {
  COMMANDS, KEY, LEVELS, MAX_BACKUP_BYTES, MODES, RATINGS, coachInstructions, currentState, dayLabel, defaultProfile,
  docsUrl, emptyState, isComplete, koreanDate, parseBackup, practiceOptions, progress, validProfile, validateCurriculum,
} from './model.js';
import { $, button, download, el, external, icon, mountIcons } from './ui.js';
import { renderAchievements } from './achievements.js';
import { renderPractice } from './practice.js';

const SCREENS = ['home', 'coach', 'challenge', 'journal', 'achievements'];
let appState = emptyState();
let savedRaw = null;
let storageIssue = '';
let corrupted = false;
let lessons = [];
let groups = [];
let coachSource = '';
let toastTimer;
let backupReadSequence = 0;

function notify(message) {
  window.clearTimeout(toastTimer);
  $('toast').textContent = message;
  toastTimer = window.setTimeout(() => { $('toast').textContent = ''; }, 6000);
}

function storageMessage() {
  $('storage-warning').textContent = storageIssue;
  $('storage-warning').hidden = !storageIssue;
}

function loadStorage() {
  try {
    savedRaw = window.localStorage.getItem(KEY);
  } catch {
    storageIssue = '이 브라우저에서 로컬 저장소에 접근할 수 없어요. 저장 권한을 확인해 주세요.';
    storageMessage();
    return;
  }
  try {
    appState = savedRaw === null ? emptyState() : currentState(parseBackup(savedRaw));
    corrupted = false;
    storageIssue = '';
  } catch {
    appState = emptyState();
    corrupted = true;
    storageIssue = '기존 기록을 읽지 못했어요. 성장일지에서 기존 저장 파일을 내려받거나 정상 백업으로 복원할 수 있어요.';
  }
  storageMessage();
}

function commit(next, replace = false) {
  if (corrupted && !replace) {
    notify('기존 저장 파일을 먼저 백업하거나 성장일지에서 복원해 주세요.');
    return false;
  }
  try {
    if (window.localStorage.getItem(KEY) !== savedRaw) {
      storageIssue = '다른 탭에서 기록이 바뀌었어요. 입력 내용을 복사한 뒤 새로고침해 최신 기록을 불러오세요.';
      storageMessage();
      return false;
    }
    const payload = JSON.stringify(next);
    parseBackup(payload);
    window.localStorage.setItem(KEY, payload);
    savedRaw = payload;
    appState = next;
    corrupted = false;
    storageIssue = '';
    storageMessage();
    return true;
  } catch {
    storageIssue = '저장에 실패했어요. 기존 기록은 유지됩니다. 브라우저 저장 공간과 권한을 확인해 주세요.';
    storageMessage();
    return false;
  }
}

function selectFallback() {
  const field = $('fallback-text');
  field.focus();
  field.select();
}

async function copy(value, success = '복사했어요.') {
  try {
    await navigator.clipboard.writeText(value);
    notify(success);
  } catch {
    const field = $('fallback-text');
    field.value = value;
    $('copy-fallback').showModal();
    selectFallback();
  }
}

function confirmAction(title, description, label) {
  const dialog = $('confirm');
  $('confirm-heading').textContent = title;
  $('confirm-text').textContent = description;
  $('confirm-action').textContent = label;
  return new Promise((resolve) => {
    const controller = new AbortController();
    const settings = { signal: controller.signal };
    function finish(accepted) {
      controller.abort();
      dialog.close();
      resolve(accepted);
    }
    $('confirm-cancel').addEventListener('click', () => finish(false), settings);
    $('confirm-action').addEventListener('click', () => finish(true), settings);
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(false); }, settings);
    dialog.showModal();
  });
}

function openSettings() {
  if (!lessons.length) return;
  const { level, mode } = practiceOptions(appState, appState.practice.day);
  const existing = { ...(appState.profile ?? defaultProfile()), level, mode };
  const form = $('settings-form');
  for (const [key, value] of Object.entries(existing)) form.elements[key].value = value;
  $('settings-error').hidden = true;
  $('settings').showModal();
}

function rememberPractice(changes) {
  if (Object.entries(changes).every(([key, value]) => appState.practice[key] === value)) return;
  const next = { ...appState, practice: { ...appState.practice, ...changes } };
  if (!commit(next)) appState = next;
}

function homeChoice(label, name, options, value) {
  const select = el('select', { name }, Object.entries(options).map(([key, text]) => el('option', { value: key }, text)));
  select.value = value;
  return el('label', { class: 'field' }, label, select);
}

function renderHome() {
  const stats = progress(appState);
  const nickname = appState.profile?.nickname.trim();
  $('greeting').textContent = nickname ? `${nickname}님, 오늘도 자신의 생각을 한 문장씩 말해 봐요.` : '말하고, 피드백받고, 다시 말하는 하루 10분.';
  $('progress-number').textContent = `${stats.percent}%`;
  $('progress-bar').value = stats.completed;
  $('progress-detail').textContent = `30회 중 ${stats.completed}회 완료`;
  $('home-stats').replaceChildren(...[
    ['check', '완료 회차', `${stats.completed}회`], ['mic', '스피치', `${stats.speeches}회`],
    ['book', '성장일지', `${stats.journals}개`], ['award', '획득 배지', `${stats.badges}개`],
  ].map(([glyph, label, value]) => el('article', { class: 'stat' }, icon(glyph), el('div', {}, el('strong', {}, value), el('small', {}, label)))));
  const row = lessons[stats.next - 1];
  if (row) {
    const { mode, level } = practiceOptions(appState, row.day);
    const levelField = homeChoice('말하기 수준', 'homeLevel', LEVELS, level);
    const modeField = homeChoice('질문 방식', 'homeMode', MODES, mode);
    const questionLabel = el('dt', {});
    const question = el('dd', { id: 'home-question', class: 'question', 'aria-live': 'polite' });
    function refreshQuestion() {
      const selected = practiceOptions(appState, row.day);
      const record = appState.records[row.day];
      questionLabel.textContent = selected.mode === 'basic' ? '오늘의 스피치 질문' : 'AI 맞춤 질문';
      question.textContent = selected.mode === 'custom' ? '연습 문장을 ChatGPT에 보내면 오늘의 맞춤 질문을 받을 수 있어요.'
        : (record?.mode === 'basic' && record.level === selected.level ? record.question : row.questions[selected.level]);
    }
    levelField.lastElementChild.addEventListener('change', (event) => { rememberPractice({ level: event.target.value }); refreshQuestion(); });
    modeField.lastElementChild.addEventListener('change', (event) => { rememberPractice({ mode: event.target.value }); refreshQuestion(); });
    refreshQuestion();
    const resume = appState.practice.day;
    $('today-card').replaceChildren(el('span', { class: 'tag' }, `다음 연습 · ${dayLabel(row.day)} · ${row.phase}`), el('h3', {}, row.title),
      el('div', { class: 'form-grid' }, levelField, modeField),
      el('dl', { class: 'practice-info' }, el('div', {}, questionLabel, question),
        el('div', {}, el('dt', {}, '오늘의 스피치 꿀팁'), el('dd', {}, row.tip)),
        el('div', {}, el('dt', {}, '오늘의 실천 미션'), el('dd', {}, row.mission))),
      el('div', { class: 'actions practice-actions' },
        el('a', { id: 'home-start', class: 'button primary', href: `#challenge/${row.day}` }, '오늘의 스피치 바로 시작하기', icon('arrow')),
        resume && resume !== row.day && !isComplete(appState.records[resume])
          ? el('a', { class: 'button secondary', href: `#challenge/${resume}` }, `${dayLabel(resume)} 이어서 하기`) : null));
  } else {
    $('today-card').replaceChildren(el('span', { class: 'tag done' }, '30회 완주'), el('h3', {}, '30번의 연습을 모두 마쳤어요!'),
      el('p', {}, '성취 화면에서 성장 배지와 완주 인증서를 확인해 보세요.'),
      el('div', { class: 'actions' }, el('a', { class: 'button secondary', href: '#achievements' }, '나의 성취 보기 →')));
  }
  $('roadmap').replaceChildren(...groups.map(({ phase, rows }) => el('li', {}, el('a', { href: `#challenge/${rows[0].day}` },
    el('span', { class: 'roadmap-range' }, `${dayLabel(rows[0].day)}–${String(rows.at(-1).day).padStart(2, '0')}`),
    el('span', { class: 'roadmap-title' }, phase)))));
}

function renderCoach() {
  const { level, mode } = practiceOptions(appState, appState.practice.day);
  const profile = { ...(appState.profile ?? defaultProfile()), level, mode };
  const output = coachInstructions(coachSource, profile);
  const tooLong = output.length > 8000;
  $('instructions').value = output.text;
  $('instructions-count').textContent = `(${output.length.toLocaleString('ko-KR')} / 8,000자)`;
  const message = tooLong ? '8,000자를 넘었어요. 개인 설정에서 목표나 문서 주소를 줄인 뒤 다시 확인해 주세요.'
    : '이 지침은 프로젝트에 한 번 붙여넣으면 돼요. 설정을 바꾼 뒤에는 새 지침으로 바꿔 주세요.';
  $('coach-detail').replaceChildren(message, docsUrl(profile.docUrl) ? ' 지침 복사나 다운로드에는 등록한 개인 문서 주소가 포함됩니다.' : '');
  $('copy-instructions').disabled = tooLong;
  $('download-instructions').disabled = tooLong;
}

function renderDayList(selected) {
  $('day-list').replaceChildren(...groups.map(({ phase, rows }) => {
    const currentGroup = rows.some(({ day }) => day === selected);
    const dates = `${dayLabel(rows[0].day)}–${String(rows.at(-1).day).padStart(2, '0')}`;
    return el('details', { open: currentGroup }, el('summary', {}, `${dates} · ${phase}`),
      rows.map(({ day, title }) => {
        const record = appState.records[day];
        return el('a', { href: `#challenge/${day}`, 'aria-current': day === selected ? 'true' : null },
          el('strong', {}, dayLabel(day)), title, el('small', {}, isComplete(record) ? '완료' : record ? '진행 중' : '연습 전'));
      }));
  }));
}

function saveRecord(day, record) {
  if (!commit({ ...appState, records: { ...appState.records, [day]: record } })) return false;
  render(false);
  $('practice-record-title')?.focus({ preventScroll: true });
  return true;
}

function selectDay(day) {
  window.location.hash = `challenge/${day}`;
}

function renderChallenge(day) {
  const selected = day ?? appState.practice.day ?? progress(appState).next ?? 30;
  rememberPractice({ day: selected });
  renderDayList(selected);
  renderPractice($('practice'), lessons, lessons[selected - 1], appState, {
    selectDay, copy, notify, remember: rememberPractice, save: saveRecord,
    cancel: async (number) => {
      const previous = appState.records[number];
      const accepted = await confirmAction('회차 완료를 취소할까요?', '연습 내용과 체크는 남고 완료 상태만 진행 중으로 바뀝니다.', '완료 취소');
      if (accepted && saveRecord(number, { ...previous, completedAt: null })) notify('회차 완료를 취소했어요.');
    },
  });
}

function renderJournal() {
  const doc = docsUrl(appState.profile?.docUrl);
  $('journal-doc').replaceChildren(doc ? external('내 구글 문서 ↗', doc) : el('a', { class: 'button secondary', href: '#coach/docs' }, '구글 문서 안내'));
  const records = Object.entries(appState.records).sort((a, b) => b[1].date.localeCompare(a[1].date) || Number(b[0]) - Number(a[0]));
  $('journal-list').replaceChildren(...(records.length ? records.map(([day, record]) => {
    const data = [
      ['연습 날짜', koreanDate(record.date)], ['수준과 질문 방식', `${LEVELS[record.level]} · ${MODES[record.mode]}`],
      ['실제 질문', record.question || '미입력'],
      ['첫 피드백', record.firstFeedback || '미입력'], ['비교 피드백', record.secondFeedback || '미입력'],
      ['자기평가', Object.entries(RATINGS).map(([key, label]) => `${label} ${record.ratings[key] === null ? '미입력' : `${record.ratings[key]}점`}`).join(' · ')],
    ];
    const completed = isComplete(record);
    return el('article', { class: 'journal-entry' },
      el('div', { class: 'split' }, el('h3', {}, `${dayLabel(day)} · ${lessons[day - 1].title}`), el('span', { class: completed ? 'tag done' : 'tag' }, completed ? '완료' : '진행 중')),
      el('p', {}, record.lesson || '아직 핵심 배움을 적지 않았어요.'),
      record.satisfaction === null ? null : el('p', { class: 'muted' }, `말하기 만족도 ${record.satisfaction}점`),
      el('details', {}, el('summary', {}, '피드백과 자기평가 보기'),
        el('dl', {}, data.map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, value))))),
      el('div', { class: 'actions' }, el('a', { class: 'button secondary', href: `#challenge/${day}/record` }, '이 기록 수정하기 →')));
  }) : [el('p', { class: 'notice' }, '아직 기록이 없어요.'), el('a', { class: 'button primary', href: '#challenge' }, '챌린지에서 기록하기 →')]));
  $('export-backup').textContent = corrupted ? '기존 저장 파일 내려받기' : 'JSON 백업';
}

function render(focus = false) {
  if (!lessons.length) return;
  const [requested, segment, subsection] = window.location.hash.slice(1).split('/');
  const screen = SCREENS.includes(requested) ? requested : 'home';
  const day = /^(?:[1-9]|[12]\d|30)$/.test(segment ?? '') ? Number(segment) : null;
  for (const name of SCREENS) {
    $(name).hidden = name !== screen;
    const link = document.querySelector(`[data-nav="${name}"]`);
    if (name === screen) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = screen === 'home' ? '꿀쌤의 30일 AI 스피치 성장 챌린지' : `${$(`${screen}-heading`).textContent} · 꿀쌤 스피치 랩`;
  if (screen === 'home') renderHome();
  if (screen === 'coach') renderCoach();
  if (screen === 'challenge') renderChallenge(day);
  if (screen === 'journal') renderJournal();
  if (screen === 'achievements') renderAchievements($('achievements-body'), appState, window.SPEECH_CONFIG ?? {}, notify, openSettings);
  mountIcons();
  let detailTarget;
  if (screen === 'coach' && segment === 'project') detailTarget = 'project-guide';
  if (screen === 'coach' && segment === 'docs') detailTarget = 'docs-heading';
  if (screen === 'challenge' && day && subsection === 'record') detailTarget = 'practice-record-title';
  if (detailTarget) {
    $(detailTarget).focus({ preventScroll: true });
    $(detailTarget).scrollIntoView({ block: 'start' });
  } else if (focus) {
    window.scrollTo(0, 0);
    $(screen === 'challenge' && day ? 'practice-title' : `${screen}-heading`).focus({ preventScroll: true });
  }
}

function setupListeners() {
  window.addEventListener('hashchange', () => render(true));
  document.querySelector('.skip-link').addEventListener('click', (event) => {
    event.preventDefault();
    $('main').focus();
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY && event.key !== null) return;
    storageIssue = '다른 탭에서 기록이 바뀌었어요. 현재 입력을 복사한 뒤 새로고침하면 최신 기록을 볼 수 있어요.';
    storageMessage();
  });
  $('open-settings').addEventListener('click', () => openSettings());
  $('guide-start').addEventListener('click', () => {
    rememberPractice({ method: 'simple' });
    selectDay(appState.practice.day ?? progress(appState).next ?? 30);
  });
  $('select-fallback').addEventListener('click', selectFallback);
  for (const close of document.querySelectorAll('[data-close]')) close.addEventListener('click', () => $(close.dataset.close).close());
  $('settings-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const profile = Object.fromEntries([...new FormData(event.target)].map(([key, value]) => [key, value.trim()]));
    const error = $('settings-error');
    if (profile.docUrl && !docsUrl(profile.docUrl)) {
      error.textContent = 'https://docs.google.com/document/d/ 로 시작하는 개인 문서 주소를 입력해 주세요.';
      error.hidden = false;
      event.target.elements.docUrl.focus();
      return;
    }
    if (!validProfile(profile)) {
      error.textContent = '설정에 입력한 내용과 시작일을 확인해 주세요.';
      error.hidden = false;
      return;
    }
    if (!commit({ ...appState, profile, practice: { ...appState.practice, level: profile.level, mode: profile.mode } })) {
      error.textContent = storageIssue || '기존 기록을 확인한 뒤 다시 저장해 주세요.';
      error.hidden = false;
      return;
    }
    $('settings').close();
    render();
    notify('개인 설정을 저장했어요. 사용 중인 코치 지침도 새 설정으로 갱신할 수 있어요.');
  });
  $('copy-instructions').addEventListener('click', () => copy($('instructions').value));
  $('download-instructions').addEventListener('click', () => download(new Blob([$('instructions').value], { type: 'text/plain;charset=utf-8' }), '꿀쌤-AI-코치-프로젝트-지침.txt'));
  $('copy-docs-command').addEventListener('click', () => copy($('docs-command').textContent));
  $('command-cards').replaceChildren(...COMMANDS.map((text) => {
    const card = button(text, 'secondary');
    card.append(icon('copy'));
    card.setAttribute('aria-label', `${text} 복사`);
    card.addEventListener('click', () => copy(text));
    return card;
  }));
  $('export-backup').addEventListener('click', () => {
    const raw = corrupted ? savedRaw : JSON.stringify(appState, null, 2);
    download(new Blob([raw], { type: 'application/json;charset=utf-8' }), '꿀쌤-스피치-성장일지-백업.json');
  });
  $('choose-backup').addEventListener('click', () => $('import-backup').click());
  $('import-backup').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    const readId = ++backupReadSequence;
    let candidate;
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('백업 파일은 1MB까지 불러올 수 있어요.');
      candidate = currentState(parseBackup(await file.text()));
    } catch (error) {
      notify(error.message);
      return;
    }
    if (readId !== backupReadSequence || $('confirm').open) return;
    const summary = `${candidate.profile?.nickname.trim() || '닉네임 미설정'} · 기록 ${Object.keys(candidate.records).length}개 · 완료 ${progress(candidate).completed}회. 진행하면 이 브라우저의 기존 기록을 백업 내용으로 교체합니다.`;
    if (await confirmAction('백업 미리보기', summary, '백업으로 교체') && commit(candidate, true)) {
      render();
      notify('백업을 복원했어요.');
    }
  });
  $('reset-data').addEventListener('click', async () => {
    if (await confirmAction('기록을 초기화할까요?', '이 브라우저의 개인 설정과 연습 기록을 모두 지웁니다. 필요하면 먼저 JSON으로 백업해 주세요.', '전체 초기화') && commit(emptyState(), true)) {
      render();
      notify('기록을 초기화했어요.');
    }
  });
}

async function fetchSource(path, kind) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error('교육 자료 파일을 찾을 수 없어요.');
  return response[kind]();
}

async function start() {
  mountIcons();
  const settings = $('open-settings');
  settings.disabled = true;
  try {
    const [data, source] = await Promise.all([
      fetchSource('../03_교육커리큘럼.json', 'json'), fetchSource('../02_AI코치_운영지침.txt', 'text'),
    ]);
    coachSource = source;
    lessons = validateCurriculum(data);
    for (const row of lessons) {
      if (groups.at(-1)?.phase !== row.phase) groups.push({ phase: row.phase, rows: [] });
      groups.at(-1).rows.push(row);
    }
    loadStorage();
    setupListeners();
    render();
    settings.disabled = false;
    $('boot').hidden = true;
  } catch {
    $('boot').replaceChildren('교육 자료를 불러오지 못했어요. 프로젝트 파일을 모두 같은 폴더에 둔 뒤 ',
      el('a', { href: './OPERATIONS.md' }, '로컬 실행 안내'), '에 따라 접속해 주세요.');
  }
}

void start();
