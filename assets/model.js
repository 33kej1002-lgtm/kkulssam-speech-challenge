export const KEY = 'kkulssam-speech-challenge:v1';
export const LEVELS = { beginner: '초급', intermediate: '중급', advanced: '고급' };
export const MODES = { basic: '기본 질문', custom: 'AI 맞춤 질문' };
export const RATINGS = { confidence: '자신감', logic: '논리', voice: '보이스' };
export const CHECKS = [
  '첫 번째 스피치를 했어요', '첫 피드백을 받았어요', '같은 질문으로 다시 말했어요',
  '두 답변의 비교 피드백을 받았어요', '핵심 배움 한 문장을 기록했어요',
];
export const BADGES = [
  [7, '용기의 시작', '잘 말하는 것보다 중요한 것은 말하기 시작하는 거예요. 첫 번째 도전을 완수한 당신을 응원합니다.'],
  [14, '논리의 발견', '이제 생각에 길을 만들어 주고 있네요. 결론과 이유, 경험을 연결하는 힘을 계속 키워보세요.'],
  [21, '이야기의 힘', '당신의 평범한 일상이 누군가에게는 특별한 이야기가 될 수 있어요. 자신의 경험을 믿으세요.'],
  [28, '목소리의 발견', '말의 내용만큼 전달하는 목소리도 중요하답니다. 당신만의 자연스러운 목소리를 발견해 보세요.'],
  [30, '스피치 성장 완주', '30번의 도전, 60번의 스피치. 정말 수고하셨어요. 이제 당신의 이야기를 더 넓은 세상에 전해보세요. 꿀쌤이 응원합니다!'],
];
export const COMMANDS = [
  '오늘 스피치 연습 시작해 줘.', '오늘은 AI 맞춤 질문으로 해 줘.', '이상입니다.',
  '같은 질문으로 다시 한번 말해 볼게.', '두 답변을 비교해 줘.', '보이스 중심으로 피드백해 줘.',
  '오늘 스피치 일지 정리해 줘.', '오늘 스피치 학습일지 저장해 줘.',
  '나의 성장 과정을 분석해 줘.', '오늘은 여기까지.',
];
export const MAX_BACKUP_BYTES = 1_048_576;
export const LIMITS = { nickname: 40, goal: 2000, docUrl: 2048, question: 1000, lesson: 500, feedback: 1800 };
export const countChars = (value) => Array.from(value).length;
export const dayLabel = (day) => `DAY ${String(day).padStart(2, '0')}`;
export const localDate = (date = new Date()) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((part) => String(part).padStart(2, '0')).join('-');
export const koreanDate = (value) => {
  const [year, month, day] = value.split('-').map(Number);
  return `${year}년 ${month}월 ${day}일`;
};
export const emptyState = () => ({ version: 1, profile: null, records: {} });
export const defaultProfile = () => ({ nickname: '', level: 'beginner', goal: '', startDate: localDate(), mode: 'basic', docUrl: '' });
export const isComplete = (record) => Boolean(record?.completedAt && canComplete(record));
export const canComplete = (record) => record.checks.every(Boolean) && Boolean(record.lesson.trim());

export function safeHttps(value) {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value) || /[\s\\\u0000-\u001f\u007f]/u.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function docsUrl(value) {
  const url = safeHttps(value);
  return url?.host === 'docs.google.com' && /^\/document\/d\/[\w-]+(?:\/|$)/u.test(url.pathname) ? url.href : '';
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function keys(value, expected) {
  return object(value) && Object.keys(value).length === expected.length && expected.every((key) => Object.hasOwn(value, key));
}

const bounded = (value, max) => typeof value === 'string' && countChars(value) <= max && !value.includes('\0');
const oneLine = (value, max) => bounded(value, max) && !/[\r\n]/u.test(value);
const option = (choices, value) => typeof value === 'string' && Object.hasOwn(choices, value);

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function validTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString() === value && validDate(value.slice(0, 10));
}

export function validProfile(profile) {
  return keys(profile, ['nickname', 'level', 'goal', 'startDate', 'mode', 'docUrl']) &&
    oneLine(profile.nickname, LIMITS.nickname) && Boolean(profile.nickname.trim()) && option(LEVELS, profile.level) &&
    bounded(profile.goal, LIMITS.goal) && validDate(profile.startDate) && option(MODES, profile.mode) &&
    oneLine(profile.docUrl, LIMITS.docUrl) && (profile.docUrl === '' || Boolean(docsUrl(profile.docUrl)));
}

function validRecord(record) {
  return keys(record, ['date', 'level', 'mode', 'question', 'checks', 'lesson', 'firstFeedback', 'secondFeedback', 'ratings', 'completedAt']) &&
    validDate(record.date) && option(LEVELS, record.level) && option(MODES, record.mode) &&
    bounded(record.question, LIMITS.question) && (record.mode === 'custom' || Boolean(record.question.trim())) &&
    Array.isArray(record.checks) && record.checks.length === CHECKS.length && [...record.checks].every((check) => typeof check === 'boolean') &&
    oneLine(record.lesson, LIMITS.lesson) && bounded(record.firstFeedback, LIMITS.feedback) && bounded(record.secondFeedback, LIMITS.feedback) &&
    keys(record.ratings, Object.keys(RATINGS)) && Object.values(record.ratings).every((rating) => rating === null || (Number.isInteger(rating) && rating >= 1 && rating <= 5)) &&
    (record.completedAt === null || (validTimestamp(record.completedAt) && canComplete(record)));
}

export function parseBackup(raw) {
  if (new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) throw new Error('백업 파일은 1MB까지 불러올 수 있어요.');
  let state;
  try { state = JSON.parse(raw.trimStart()); } catch { throw new Error('읽을 수 있는 JSON 파일을 선택해 주세요.'); }
  if (!object(state) || state.version !== 1) throw new Error('지원하는 V1 백업 버전인지 확인해 주세요.');
  if (!keys(state, ['version', 'profile', 'records']) || !object(state.records) ||
    (state.profile !== null && !validProfile(state.profile)) || (state.profile === null && Object.keys(state.records).length)) {
    throw new Error('백업 파일의 설정 또는 기록 구조가 올바르지 않아요.');
  }
  for (const [day, record] of Object.entries(state.records)) {
    if (!/^(?:[1-9]|[12]\d|30)$/.test(day) || !validRecord(record)) throw new Error('백업에 잘못된 회차 또는 기록값이 있어요.');
  }
  return state;
}

export function validateCurriculum(data) {
  if (data.version !== '1.0' || !Array.isArray(data.lessons) || data.lessons.length !== 30 ||
    !data.lessons.every((row, index) => row.day === index + 1 && keys(row.questions, Object.keys(LEVELS)) &&
      [row.title, row.phase, row.tip, row.mission, ...Object.values(row.questions)].every((value) => typeof value === 'string' && value.trim()))) {
    throw new Error('교육 커리큘럼 원본을 확인해 주세요.');
  }
  return data.lessons;
}

export function progress(state) {
  const records = Object.values(state.records);
  const completions = records.filter(isComplete).map((record) => record.completedAt).sort();
  const completed = completions.length;
  return {
    completed,
    percent: Math.round(completed * 100 / 30),
    speeches: records.reduce((sum, record) => sum + Number(record.checks[0]) + Number(record.checks[2]), 0),
    journals: records.filter(({ lesson }) => lesson.trim()).length,
    badges: BADGES.filter(([threshold]) => completed >= threshold).length,
    next: Array.from({ length: 30 }, (_, index) => index + 1).find((day) => !isComplete(state.records[day])),
    finishDate: completed === 30 ? localDate(new Date(completions.at(-1))) : null,
  };
}

export function coachInstructions(source, profile) {
  const replacements = new Map([
    ['[닉네임]', profile.nickname], ['[초급/중급/고급]', LEVELS[profile.level]],
    ['[개인 목표]', profile.goal || '미설정'], ['[기본 질문/AI 맞춤 질문]', MODES[profile.mode]],
    ['[개인 문서 URL 또는 미설정]', docsUrl(profile.docUrl) || '미설정'],
  ]);
  const text = source.replace(/\[[^\]\n]+\]/gu, (token) => replacements.get(token) ?? token);
  return { text, length: countChars(text) };
}

export function practiceCommand(row, { level, mode, question }, goal = '') {
  const prompt = mode === 'basic'
    ? `기본 질문: ${question || row.questions[level]}`
    : `AI 맞춤 질문: ${question ? `재연습에 사용할 질문을 전달합니다. ${question}` : '아래 수준과 오늘의 훈련 기술, 개인 목표에 맞는 1분 질문 하나를 만들어 주세요.'} 질문 변경을 요청하면 오늘의 기술을 유지해 주세요.`;
  return [
    `${dayLabel(row.day)} 스피치 연습을 시작해 주세요.`, `수준: ${LEVELS[level]}`, `단계: ${row.phase}`,
    `오늘의 훈련 기술: ${row.title}`, prompt, ...(goal ? [`개인 목표: ${goal}`] : []),
    `실천 미션: ${row.mission}`, `꿀팁: ${row.tip}`,
    '1분 첫 스피치 → 피드백과 핵심 개선점 한 가지 → 같은 질문으로 1분 재도전 → 두 답변 비교 → 핵심 배움 한 문장 정리 순서로 진행해 주세요.',
    '발표 끝에 “이상입니다” 또는 “스피치 끝”이라고 말할 때까지 기다려 주세요. 피드백은 오늘의 훈련 기술을 우선해 주세요. 실제 음성 특징을 확인할 수 없다면 보이스 평가의 한계를 알려 주세요.',
  ].join('\n');
}
