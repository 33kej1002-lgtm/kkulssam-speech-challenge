import { CHECKS, LEVELS, LIMITS, MODES, RATINGS, canComplete, dayLabel, isComplete, localDate, practiceCommand, validDate } from './model.js';
import { button, el, external } from './ui.js';

function inputField(label, control, full = false) {
  return el('label', { class: `field${full ? ' full' : ''}` }, label, control);
}

function choice(name, options, value) {
  const select = el('select', { name }, Object.entries(options).map(([key, label]) => el('option', { value: key }, label)));
  select.value = value;
  return select;
}

export function renderPractice(root, lessons, row, state, callbacks) {
  const record = state.records[row.day];
  const profile = state.profile;
  const completed = isComplete(record);
  const day = choice('day', Object.fromEntries(lessons.map(({ day, title }) => [day, `${dayLabel(day)} · ${title}`])), row.day);
  day.addEventListener('change', () => callbacks.selectDay(Number(day.value)));
  const level = choice('practiceLevel', LEVELS, record?.level ?? profile?.level ?? 'beginner');
  const mode = choice('practiceMode', MODES, record?.mode ?? profile?.mode ?? 'basic');
  const question = el('dd', { id: 'practice-question', 'aria-live': 'polite' });
  const questionLabel = el('dt', {}, '오늘의 질문');
  const command = el('textarea', { id: 'practice-command', rows: 7, readonly: true, spellcheck: 'false' });
  const recordQuestion = el('textarea', { name: 'question', rows: 2, maxlength: LIMITS.question });
  recordQuestion.value = record?.mode === 'custom' ? record.question : '';
  const questionField = inputField('실제 AI 질문 · 선택', recordQuestion, true);

  function selection() {
    const sameSettings = level.value === record?.level && mode.value === record?.mode;
    const currentQuestion = mode.value === 'basic' ? (sameSettings ? record.question : row.questions[level.value]) : '';
    return { level: level.value, mode: mode.value, question: currentQuestion };
  }

  function updateQuestion() {
    const selected = selection();
    questionLabel.textContent = selected.mode === 'basic' ? `오늘의 질문 · ${LEVELS[selected.level]}` : 'AI 맞춤 질문';
    question.textContent = selected.mode === 'basic' ? selected.question : '명령어를 ChatGPT에 보내면 AI 코치에게 맞춤 질문 하나를 요청할 수 있어요.';
    questionField.hidden = (record?.mode ?? selected.mode) !== 'custom';
    command.value = practiceCommand(row, selected, profile?.goal);
  }
  const copy = button('연습 명령어 복사', 'primary', { id: 'copy-practice' });
  copy.addEventListener('click', () => callbacks.copy(command.value));
  const repeat = button('저장한 질문으로 재연습', 'secondary', { id: 'repeat-practice' });
  repeat.addEventListener('click', () => callbacks.copy(practiceCommand(row, record, profile?.goal)));

  const intro = el('section', { class: 'panel', 'aria-labelledby': 'practice-title' },
    el('div', { class: 'split' }, el('span', { class: 'tag' }, `${dayLabel(row.day)} · ${row.phase}`),
      el('span', { class: completed ? 'tag done' : 'tag' }, completed ? '완료' : record ? '진행 중' : '연습 전')),
    el('h2', { class: 'practice-heading', id: 'practice-title', tabindex: '-1' }, row.title),
    inputField('회차 바로 선택', day),
    el('div', { class: 'form-grid' }, inputField('연습 수준', level), inputField('질문 방식', mode)),
    el('dl', { class: 'practice-info' }, el('div', {}, questionLabel, question),
      el('div', {}, el('dt', {}, '오늘의 꿀팁'), el('dd', {}, row.tip)),
      el('div', {}, el('dt', {}, '실천 미션'), el('dd', {}, row.mission))),
    el('label', { class: 'field', for: 'practice-command' }, 'ChatGPT에 보낼 연습 명령어'), command,
    el('div', { class: 'actions' }, copy, external('ChatGPT 열기 ↗', 'https://chatgpt.com/'), record ? repeat : null),
    record ? el('p', { class: 'muted' }, '위 수준·질문 방식은 이번 연습 명령어에 적용돼요. 아래 기록을 수정해도 저장된 질문은 유지됩니다.') : null);

  if (!profile) {
    const setup = button('개인 설정 열기', 'primary');
    setup.addEventListener('click', callbacks.settings);
    root.replaceChildren(intro, el('section', { class: 'panel' }, el('h2', {}, '연습 기록'),
      el('p', {}, '닉네임을 설정하면 이 브라우저에 연습 기록을 남길 수 있어요.'), el('div', { class: 'actions' }, setup)));
    level.addEventListener('change', updateQuestion);
    mode.addEventListener('change', updateQuestion);
    updateQuestion();
    return;
  }

  const date = el('input', { type: 'date', required: true, name: 'date', value: record?.date ?? localDate() });
  const checkboxes = CHECKS.map((label, index) => {
    const check = el('input', { type: 'checkbox', name: `check${index}` });
    check.checked = record?.checks[index] ?? false;
    return el('label', {}, check, label);
  });
  const lesson = el('input', { name: 'lesson', maxlength: LIMITS.lesson, value: record?.lesson ?? '' });
  const first = el('textarea', { name: 'firstFeedback', rows: 3, maxlength: LIMITS.feedback });
  const second = el('textarea', { name: 'secondFeedback', rows: 3, maxlength: LIMITS.feedback });
  first.value = record?.firstFeedback ?? '';
  second.value = record?.secondFeedback ?? '';
  const ratings = Object.entries(RATINGS).map(([key, label]) => inputField(label,
    choice(key, { '': '미입력', 1: '1점', 2: '2점', 3: '3점', 4: '4점', 5: '5점' }, record?.ratings[key] ?? '')));
  for (const label of ratings) label.lastElementChild.prepend(label.lastElementChild.querySelector('[value=""]'));
  const error = el('p', { class: 'form-error', id: 'practice-error', role: 'alert', hidden: true });
  const completionInfo = el('p', { class: 'muted', id: 'completion-info', 'aria-live': 'polite' });
  const completeButton = button('회차 완료', 'primary', { type: 'submit', name: 'complete', 'aria-describedby': 'completion-info' });
  const save = button('기록 저장', completed ? 'primary' : 'secondary', { type: 'submit', name: 'save' });
  const cancel = button('회차 완료 취소', 'danger', { id: 'cancel-completion' });
  cancel.addEventListener('click', () => callbacks.cancel(row.day));
  const form = el('form', { id: 'practice-form' },
    inputField('연습 날짜', date), questionField,
    el('fieldset', { class: 'checks' }, el('legend', {}, '연습 체크리스트'), checkboxes),
    inputField('핵심 배움 한 문장', lesson),
    el('details', {}, el('summary', {}, '피드백과 자기평가 · 선택'),
      inputField('첫 번째 피드백', first), inputField('두 번째 스피치 비교 피드백', second),
      el('fieldset', {}, el('legend', {}, '자기평가 1~5점'), el('div', { class: 'ratings-grid' }, ratings))),
    completionInfo, error, el('div', { class: 'actions' }, save, completed ? cancel : completeButton));

  function readForm() {
    const selected = selection();
    const previousQuestion = record?.question;
    return {
      date: date.value, level: record?.level ?? selected.level, mode: record?.mode ?? selected.mode,
      question: previousQuestion || (questionField.hidden ? selected.question : recordQuestion.value.trim()),
      checks: checkboxes.map((label) => label.firstChild.checked), lesson: lesson.value.trim(),
      firstFeedback: first.value.trim(), secondFeedback: second.value.trim(),
      ratings: Object.fromEntries(ratings.map(({ lastElementChild: select }) => [select.name, select.value === '' ? null : Number(select.value)])),
      completedAt: record?.completedAt ?? null,
    };
  }

  function updateCompletion() {
    const allowed = canComplete(readForm());
    completeButton.disabled = !allowed;
    completionInfo.textContent = completed
      ? '자기보고로 완료한 회차입니다. 완료 조건을 바꾸려면 회차 완료를 먼저 취소해 주세요.'
      : allowed ? '완료 조건을 충족했어요. 회차 완료를 누르면 자기보고 기록으로 저장됩니다.' : '완료하려면 다섯 항목을 모두 체크하고 핵심 배움 한 문장을 입력하세요.';
  }

  form.addEventListener('input', updateCompletion);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const next = readForm();
    if (!validDate(next.date) || ((completed || event.submitter === completeButton) && !canComplete(next))) {
      error.textContent = '연습 날짜와 완료 조건을 확인해 주세요.';
      error.hidden = false;
      return;
    }
    if (event.submitter === completeButton) next.completedAt = new Date().toISOString();
    if (callbacks.save(row.day, next)) {
      callbacks.notify(event.submitter === completeButton ? `${dayLabel(row.day)} 완료를 저장했어요.` : '연습 기록을 저장했어요.');
      return;
    }
    error.textContent = '기록이 저장되지 않았어요. 입력한 내용을 복사한 뒤 저장 공간을 확인해 주세요.';
    error.hidden = false;
  });
  if (record?.question) recordQuestion.readOnly = true;
  level.addEventListener('change', updateQuestion);
  mode.addEventListener('change', updateQuestion);
  updateQuestion();
  updateCompletion();
  root.replaceChildren(intro, el('section', { class: 'panel', 'aria-labelledby': 'practice-record-title' },
    el('h2', { id: 'practice-record-title', tabindex: '-1' }, '연습 기록'), el('p', { class: 'muted' }, '날짜가 달라도 이어서 기록할 수 있어요. 연습 시간은 미측정입니다.'), form));
}
