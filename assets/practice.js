import { LEVELS, LIMITS, METHODS, MODES, RATINGS, canComplete, dayLabel, isComplete, localDate, practiceCommand, practiceOptions, simplePracticePrompt, validDate } from './model.js';
import { button, el, external } from './ui.js';

function inputField(label, control, full = false) {
  return el('label', { class: `field${full ? ' full' : ''}` }, label, control);
}

function choice(name, options, value) {
  const select = el('select', { name }, Object.entries(options).map(([key, label]) => el('option', { value: key }, label)));
  select.value = value;
  return select;
}

function scoreChoice(name, value) {
  const select = choice(name, { 1: '1점', 2: '2점', 3: '3점', 4: '4점', 5: '5점' }, value);
  select.prepend(el('option', { value: '' }, '미입력'));
  select.value = value ?? '';
  return select;
}

export function renderPractice(root, lessons, row, state, callbacks) {
  const record = state.records[row.day];
  const profile = state.profile;
  const completed = isComplete(record);
  const day = choice('day', Object.fromEntries(lessons.map(({ day, title }) => [day, `${dayLabel(day)} · ${title}`])), row.day);
  day.addEventListener('change', () => callbacks.selectDay(Number(day.value)));
  const preferences = practiceOptions(state, row.day);
  const level = choice('practiceLevel', LEVELS, preferences.level);
  const mode = choice('practiceMode', MODES, preferences.mode);
  const method = choice('practiceMethod', METHODS, preferences.method);
  const question = el('dd', { id: 'practice-question', 'aria-live': 'polite' });
  const questionLabel = el('dt', {}, '오늘의 질문');
  const command = el('textarea', { id: 'practice-command', rows: 7, readonly: true, spellcheck: 'false' });
  const commandLabel = el('summary', {});
  const projectLink = el('a', { class: 'button subtle', href: '#coach/project' }, '프로젝트 설정 방법 보기');
  const recordQuestion = el('textarea', { name: 'question', rows: 2, maxlength: LIMITS.question });
  recordQuestion.value = record?.mode === 'custom' ? record.question : '';
  const questionField = inputField('실제 AI 질문 · 선택', recordQuestion, true);

  function selection() {
    const sameSettings = level.value === record?.level && mode.value === record?.mode;
    const currentQuestion = mode.value === 'basic' ? (sameSettings ? record.question : row.questions[level.value]) : '';
    return { level: level.value, mode: mode.value, question: currentQuestion };
  }

  function prompt(options) {
    return method.value === 'simple' ? simplePracticePrompt(row, options, profile) : practiceCommand(row, options, profile?.goal);
  }

  function updateQuestion() {
    const selected = selection();
    const simple = method.value === 'simple';
    questionLabel.textContent = selected.mode === 'basic' ? `오늘의 질문 · ${LEVELS[selected.level]}` : 'AI 맞춤 질문';
    question.textContent = selected.mode === 'basic' ? selected.question : '복사한 연습 문장을 ChatGPT에 보내면 AI가 맞춤 질문 하나를 제시해요.';
    questionField.hidden = (record?.mode ?? selected.mode) !== 'custom';
    command.value = prompt(selected);
    const label = simple ? '연습 프롬프트' : '프로젝트 연습 명령어';
    copy.textContent = `${label} 복사`;
    commandLabel.textContent = `복사할 ${label} 보기`;
    command.setAttribute('aria-label', label);
    projectLink.hidden = simple;
  }
  const copy = button('', 'primary', { id: 'copy-practice' });
  copy.addEventListener('click', () => callbacks.copy(command.value, '복사했어요. ChatGPT 대화에 붙여넣고 전송하세요.'));
  const repeat = button(record?.question ? '저장한 질문으로 재연습' : '저장한 방식으로 재연습', 'secondary', { id: 'repeat-practice' });
  repeat.addEventListener('click', () => callbacks.copy(prompt(record), '재연습할 문장을 복사했어요.'));
  const chat = external('ChatGPT 열기 ↗', 'https://chatgpt.com/');
  chat.id = 'practice-chatgpt';

  const intro = el('section', { class: 'panel', 'aria-labelledby': 'practice-title' },
    el('div', { class: 'split' }, el('span', { class: 'tag' }, `${dayLabel(row.day)} · ${row.phase}`),
      el('span', { class: completed ? 'tag done' : 'tag' }, completed ? '완료' : record ? '진행 중' : '연습 전')),
    el('h2', { class: 'practice-heading', id: 'practice-title', tabindex: '-1' }, row.title),
    inputField('회차 바로 선택', day),
    el('div', { class: 'form-grid' }, inputField('연습 수준', level), inputField('질문 방식', mode)),
    inputField('연습 방법', method),
    el('dl', { class: 'practice-info' }, el('div', {}, questionLabel, question)),
    el('div', { class: 'actions practice-actions' }, copy, chat, projectLink),
    el('p', { class: 'muted practice-guide' }, '복사한 문장을 ChatGPT 대화에 붙여넣고 전송하세요. 같은 대화에서 음성 모드를 켜고 연습한 뒤 이 화면으로 돌아오세요.'),
    el('details', {}, commandLabel, command),
    el('dl', { class: 'practice-info practice-training' }, el('div', {}, el('dt', {}, '오늘의 스피치 꿀팁'), el('dd', {}, row.tip)),
      el('div', {}, el('dt', {}, '오늘의 실천 미션'), el('dd', {}, row.mission))),
    record ? el('div', { class: 'actions' }, repeat) : null);

  const date = el('input', { type: 'date', required: true, name: 'date', value: record?.date ?? localDate() });
  date.addEventListener('invalid', () => { date.closest('details').open = true; });
  const checkboxes = ['첫 번째 스피치 완료', '첫 피드백 및 두 번째 스피치 완료', '비교 피드백 완료'].map((label, index) => {
    const check = el('input', { type: 'checkbox', name: `check${index}` });
    return el('label', {}, check, label);
  });
  const [firstSpeech, retry, comparison] = checkboxes.map((label) => label.firstChild);
  firstSpeech.checked = record?.checks[0] ?? false;
  retry.checked = Boolean(record?.checks[1] && record?.checks[2]);
  retry.indeterminate = Boolean(record && record.checks[1] !== record.checks[2]);
  comparison.checked = record?.checks[3] ?? false;
  const partial = el('p', { class: 'muted partial-check', hidden: !retry.indeterminate }, record?.checks[1]
    ? '이전 기록에 첫 피드백만 확인되어 있어요. 두 번째 스피치까지 마치면 이 항목을 체크하세요.'
    : '이전 기록에 두 번째 스피치만 확인되어 있어요. 첫 피드백까지 받았다면 이 항목을 체크하세요.');
  retry.setAttribute('aria-describedby', 'partial-check');
  partial.id = 'partial-check';
  const lesson = el('input', { name: 'lesson', maxlength: LIMITS.lesson, value: record?.lesson ?? '' });
  const satisfaction = scoreChoice('satisfaction', record?.satisfaction);
  const first = el('textarea', { name: 'firstFeedback', rows: 3, maxlength: LIMITS.feedback });
  const second = el('textarea', { name: 'secondFeedback', rows: 3, maxlength: LIMITS.feedback });
  first.value = record?.firstFeedback ?? '';
  second.value = record?.secondFeedback ?? '';
  const ratings = Object.entries(RATINGS).map(([key, label]) => inputField(label,
    scoreChoice(key, record?.ratings[key])));
  const error = el('p', { class: 'form-error', id: 'practice-error', role: 'alert', hidden: true });
  const completionInfo = el('p', { class: 'muted', id: 'completion-info', 'aria-live': 'polite' });
  const completeButton = button('연습 완료', 'primary', { type: 'submit', name: 'complete', 'aria-describedby': 'completion-info' });
  const save = button('기록 저장', completed ? 'primary' : 'secondary', { type: 'submit', name: 'save' });
  const cancel = button('회차 완료 취소', 'danger', { id: 'cancel-completion' });
  cancel.addEventListener('click', () => callbacks.cancel(row.day));
  const form = el('form', { id: 'practice-form' },
    el('fieldset', { class: 'checks' }, el('legend', {}, '마친 연습에 체크하세요'), checkboxes, partial),
    inputField('오늘의 핵심 배움 한 문장', lesson),
    inputField('말하기 만족도 · 선택', satisfaction),
    completionInfo, error, el('div', { class: 'actions record-actions' }, completed ? save : completeButton, completed ? cancel : save),
    el('details', { class: 'record-detail' }, el('summary', {}, '날짜·피드백·자기평가 상세 기록 · 선택'),
      inputField('연습 날짜', date), questionField,
      inputField('첫 번째 피드백', first), inputField('두 번째 스피치 비교 피드백', second),
      el('fieldset', {}, el('legend', {}, '자기평가 1~5점'), el('div', { class: 'ratings-grid' }, ratings)),
      el('div', { class: 'actions' }, el('a', { class: 'button secondary', href: '#coach/docs' }, '구글 문서 연결 방법 보기'))));

  function readForm(markLesson = false) {
    const selected = selection();
    const learning = lesson.value.trim();
    const [feedback, secondSpeech] = retry.indeterminate ? record.checks.slice(1, 3) : [retry.checked, retry.checked];
    return {
      date: date.value, level: record?.level ?? selected.level, mode: record?.mode ?? selected.mode,
      question: record?.question || (questionField.hidden ? selected.question : recordQuestion.value.trim()),
      checks: [firstSpeech.checked, feedback, secondSpeech, comparison.checked,
        !markLesson && record && learning === record.lesson ? record.checks[4] : Boolean(learning)], lesson: learning,
      firstFeedback: first.value.trim(), secondFeedback: second.value.trim(),
      ratings: Object.fromEntries(ratings.map(({ lastElementChild: select }) => [select.name, select.value === '' ? null : Number(select.value)])),
      completedAt: record?.completedAt ?? null, satisfaction: satisfaction.value === '' ? null : Number(satisfaction.value),
    };
  }

  function updateCompletion() {
    const allowed = canComplete(readForm(true));
    completeButton.disabled = !allowed;
    partial.hidden = !retry.indeterminate;
    completionInfo.textContent = completed
      ? '직접 확인해 완료한 회차예요. 체크를 바꾸려면 먼저 회차 완료를 취소해 주세요.'
      : allowed ? '연습 완료를 누르면 이 회차가 완료됩니다.' : '세 항목을 체크하고 핵심 배움 한 문장을 적으면 완료할 수 있어요.';
  }

  form.addEventListener('input', updateCompletion);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const finishing = event.submitter === completeButton;
    const next = readForm(finishing);
    if (!validDate(next.date) || ((completed || finishing) && !canComplete(next))) {
      error.textContent = '연습 날짜와 완료 조건을 확인해 주세요.';
      error.hidden = false;
      if (!validDate(next.date)) {
        date.closest('details').open = true;
        date.focus();
      }
      return;
    }
    if (finishing) next.completedAt = new Date().toISOString();
    if (callbacks.save(row.day, next)) {
      callbacks.notify(finishing ? `${dayLabel(row.day)} 완료를 저장했어요.` : '연습 기록을 저장했어요.');
      return;
    }
    error.textContent = '기록이 저장되지 않았어요. 입력한 내용을 복사한 뒤 저장 공간을 확인해 주세요.';
    error.hidden = false;
  });
  if (record?.question) recordQuestion.readOnly = true;
  level.addEventListener('change', () => { callbacks.remember({ level: level.value }); updateQuestion(); });
  mode.addEventListener('change', () => { callbacks.remember({ mode: mode.value }); updateQuestion(); });
  method.addEventListener('change', () => { callbacks.remember({ method: method.value }); updateQuestion(); });
  updateQuestion();
  updateCompletion();
  root.replaceChildren(intro, el('section', { class: 'panel', 'aria-labelledby': 'practice-record-title' },
    el('h2', { id: 'practice-record-title', tabindex: '-1' }, '오늘의 성장 기록'), form));
}
