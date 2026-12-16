import { BADGES, RATINGS, dayLabel, koreanDate, progress, safeHttps } from './model.js';
import { button, download, el, external, icon } from './ui.js';

const SYMBOLS = ['●', '■', '◆', '▲'];
const COLORS = ['#865e20', '#325840', '#67488a', '#215d72'];
const SVG_NS = 'http://www.w3.org/2000/svg';

function svgNode(name, attributes) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function ratingsChart(records) {
  const series = [...Object.entries(RATINGS), ['satisfaction', '말하기 만족도']];
  function score(row, key) {
    return (key === 'satisfaction' ? row?.satisfaction : row?.ratings[key]) ?? null;
  }
  const points = Object.entries(records).filter(([, row]) => series.some(([key]) => score(row, key) !== null));
  if (!points.length) return el('p', { class: 'notice' }, '아직 점수 기록이 없어요. 연습 후 말하기 만족도나 자기평가를 남길 수 있어요.');

  const svg = svgNode('svg', { viewBox: '0 0 580 180', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  for (const y of [6, 48, 90, 132, 174]) svg.append(svgNode('line', { x1: 0, x2: 580, y1: y, y2: y, stroke: '#e7ddca', 'vector-effect': 'non-scaling-stroke' }));
  const chart = el('div', { class: 'chart' },
    el('div', { class: 'chart-scale', 'aria-hidden': 'true' }, [5, 4, 3, 2, 1].map((rating) => el('span', {}, String(rating)))),
    svg, el('div', { class: 'chart-days', 'aria-hidden': 'true' }, [1, 7, 14, 21, 28, 30].map((day) => el('span', {}, String(day)))));

  series.forEach(([key], index) => {
    const color = COLORS[index];
    let previous;
    const markers = [];
    for (let day = 1; day <= 30; day++) {
      const rating = score(records[day], key);
      if (!rating) { previous = undefined; continue; }
      const x = (day - 1) * 20;
      const y = 6 + (5 - rating) * 42;
      if (previous) svg.append(svgNode('line', { x1: previous.x, y1: previous.y, x2: x, y2: y, stroke: color, 'stroke-width': 2, 'stroke-dasharray': ['none', '5 3', '2 3', '8 3 2 3'][index], 'vector-effect': 'non-scaling-stroke' }));
      const shape = [
        ['circle', { cx: x, cy: y, r: 6 }],
        ['rect', { x: x - 5.5, y: y - 5.5, width: 11, height: 11 }],
        ['path', { d: `M${x} ${y - 8}l8 8-8 8-8-8z` }],
        ['path', { d: `M${x} ${y - 8}l7 13h-14z` }],
      ][index];
      markers.push(svgNode(shape[0], { ...shape[1], fill: color, opacity: 0.84, stroke: 'white', 'vector-effect': 'non-scaling-stroke' }));
      previous = { x, y };
    }
    svg.append(...markers);
  });

  const legend = el('ul', { class: 'chart-key' }, series.map(([, label], index) =>
    el('li', {}, el('span', { 'aria-hidden': 'true' }, SYMBOLS[index]), label)));
  const table = el('table', { 'aria-label': '회차별 자기평가 점수' },
    el('thead', {}, el('tr', {}, ['회차', ...series.map(([, label]) => label)].map((value) => el('th', { scope: 'col' }, value)))),
    el('tbody', {}, points.map(([day, row]) => el('tr', {}, el('th', { scope: 'row' }, dayLabel(day)),
      series.map(([key]) => el('td', {}, String(score(row, key) ?? '미입력')))))));
  return el('div', {}, chart, legend, el('details', {}, el('summary', {}, '자기평가 점수표 보기'), el('div', { class: 'table-scroll' }, table)));
}

export async function certificate(nickname, finishDate) {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 1100;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('인증서를 그릴 수 없는 브라우저입니다.');
  const family = '"Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  function line(text, y, size, color = '#594326', weight = '600') {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.fillText(text, 800, y, 1320);
  }
  ctx.fillStyle = '#f8f4e9';
  ctx.fillRect(0, 0, 1600, 1100);
  ctx.strokeStyle = '#b48b3e';
  ctx.lineWidth = 9;
  ctx.strokeRect(47, 47, 1506, 1006);
  ctx.lineWidth = 2;
  ctx.strokeRect(68, 68, 1464, 964);
  ctx.textAlign = 'center';
  line('KKULSSAM SPEECH LAB', 181, 34, '#7b5519', '800');
  line('자기주도형 참여 인증서', 317, 86, '#342a1d', '800');
  line('꿀쌤의 30일 AI 스피치 성장 챌린지', 402, 46);
  line(nickname, 572, 90, '#342a1d', '800');
  ctx.beginPath();
  ctx.moveTo(450, 610);
  ctx.lineTo(1150, 610);
  ctx.stroke();
  line(`${koreanDate(finishDate)}  ·  30회 완료`, 691, 41);
  line('당신의 목소리에는 세상을 움직이는 힘이 있습니다.', 820, 37);
  line('제작자 꿀쌤 김은정', 935, 32);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('인증서 PNG를 만들 수 없어요. 다시 시도해 주세요.');
  return blob;
}

export function renderAchievements(root, state, config, notify, openSettings) {
  const stats = progress(state);
  const nickname = state.profile?.nickname.trim();
  const needsName = stats.finishDate && !nickname;
  const chart = el('section', { class: 'panel' }, el('h2', {}, '자기평가 그래프'),
    el('p', { class: 'muted' }, '회차별 1~5점 · 입력한 점수만 표시해요.'), ratingsChart(state.records));
  const badges = el('section', { class: 'panel' }, el('h2', {}, '성장 배지'), el('div', { class: 'badge-grid' },
    BADGES.map(([threshold, name, text]) => {
      const earned = stats.completed >= threshold;
      return el('article', { class: `badge-card${earned ? ' earned' : ''}`, 'data-threshold': threshold },
        icon('award'), el('h3', {}, name), el('p', { class: 'tag' }, `${threshold}회 · ${earned ? '획득' : '잠김'}`), el('p', {}, text));
    })));
  const certificateButton = button('인증서 PNG 다운로드', 'primary', { id: 'certificate-download', disabled: !stats.finishDate || needsName });
  certificateButton.addEventListener('click', async () => {
    certificateButton.disabled = true;
    try {
      const blob = await certificate(nickname, stats.finishDate);
      download(blob, '꿀쌤-30회-완주-인증서.png');
    } catch (error) {
      notify(error.message);
    } finally {
      certificateButton.disabled = false;
    }
  });
  const nameButton = button('인증서에 넣을 닉네임 입력', 'secondary');
  nameButton.addEventListener('click', openSettings);
  const certificateCard = el('section', { class: 'panel' }, el('h2', {}, '완주 인증서'),
    el('p', {}, stats.finishDate ? `${nickname ? `${nickname}님, ` : ''}${koreanDate(stats.finishDate)}에 30회를 완주했어요.` : `${stats.completed}/30회 완료 · 30회를 모두 완료하면 열려요.`),
    el('p', { class: 'muted' }, needsName ? '인증서에 표시할 닉네임을 입력하면 내려받을 수 있어요.' : '직접 기록한 연습에 대한 자기주도형 참여 인증서입니다.'),
    el('div', { class: 'actions' }, certificateButton, needsName ? nameButton : null));
  const webinarUrl = safeHttps(config.webinarUrl);
  const webinarCard = el('section', { class: 'panel sage' }, el('h2', {}, '꿀쌤 무료 스피치 웨비나'),
    el('p', {}, `분기별 1회 무료 운영 · ${typeof config.webinarSchedule === 'string' && config.webinarSchedule.trim() ? config.webinarSchedule : '일정 미정'}`),
    el('p', {}, stats.finishDate ? '30회 완주자는 초청을 신청할 수 있어요. 신청 후 초청 확정은 운영자가 안내합니다.' : '30회 완료 후 초청 신청 자격이 열려요.'),
    el('div', { class: 'actions', id: 'webinar-action' }, stats.finishDate && webinarUrl
      ? external('외부 신청 양식 열기 ↗', webinarUrl.href)
      : button(stats.finishDate ? '신청 링크 준비 중' : '완주 후 신청 가능', 'secondary', { disabled: true })));
  root.replaceChildren(chart, badges, el('div', { class: 'two-columns' }, certificateCard, webinarCard));
}
