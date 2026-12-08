/* ============================================================
   lecture/screens.js — 강의 화면 콘텐츠 단일 출처

   원본: 블록체인_강의자료_v2.1 (28페이지)
          이 저장소의 materials/lecture.pdf 는 이제 아래 37화면을 그대로 뽑은 PDF 다.
          (수강생 배포용 겸 강사 백업) 원본 교재 PDF 는 커밋 3456109 에 남아 있다.
   화면: L01 ~ L37
          원본 p14 / p16 / p17 / p20 은 가독성을 위해 2화면으로 나눴고,
          L01(들어본 말들)·L03(강사 포지셔닝)·L08(Hash 회수)·L22(과거 재작성)·L35~L37(에필로그)는
          원본에 없는 신규 화면이다.
          번호(number)는 아래 SCREENS 순서에서 자동으로 매긴다. 손으로 적지 않는다.

   각 화면 객체는 다음을 가진다.
     id         화면의 고정 ID. 번호가 바뀌어도 이 값은 바뀌지 않는다 ('pow-challenge')
                체험 복귀·내부 이동은 전부 이 값을 기준으로 연결한다.
     number     화면에 표시하고 주소로 쓰는 번호 ('L14' → lecture/index.html#/L14)
                파일 끝에서 순서대로 매긴다. 화면 객체에는 적지 않는다.
                #/pow-challenge 로 들어와도 같은 화면이 열린다.
     sourcePage 원본 PDF 페이지 — 원본 대비 추적용 (신규 화면에는 없다)
     section    목차 Section ID
     type       title | question | concept | experience-entry | summary
     concept    상단 진행 표시기에서 강조할 개념 키 ('intro' | 'all' | key | key[])
     eyebrow    작은 라벨
     title      화면 제목
     kicker     제목 아래 보조 한 줄 (선택)
     body       화면 본문 HTML (아래 helper 로 구성)
     note       화면 하단 원본 마무리 문장 (선택)
     experience 체험도구 연결 정보 (선택)

   원본 문구는 이 파일 안에서만 관리한다.
   화면 컴포넌트 안에 문구를 흩어 두지 않는다.
   ============================================================ */

/* ------------------------------------------------------------
   진행 표시기 — 두 개의 노선

   오늘 강의는 하나의 직선이 아니라 서로 다른 질문에 답하는
   두 개의 연결된 노선이다. 상단 표시기도 그렇게 보여야
   'PoW 다음 기술이 Ethereum' 처럼 읽히지 않는다.

   LINE 1  여러 참여자가 어떻게 믿을 수 있는 장부를 만들고 이어갈까?
   환승     공유된 장부 → 공유된 State
   LINE 2  그 공유된 시스템에서 Program 까지 실행할 수 있다면?
   ------------------------------------------------------------ */
const LINES = [
  {
    id: 1,
    label: 'LINE 1 · 공유된 장부',
    question: '여러 참여자가 어떻게 믿을 수 있는 장부를 만들고 이어갈까?',
    stops: [
      { key: 'hash',      label: 'Hash',               short: 'Hash' },
      { key: 'block',     label: 'Block',              short: 'Block' },
      { key: 'chain',     label: 'Chain',              short: 'Chain' },
      { key: 'ledger',    label: 'Distributed Ledger', short: 'Ledger' },
      { key: 'consensus', label: 'Consensus',          short: 'Consensus' },
      { key: 'pow',       label: 'PoW',                short: 'PoW' }
    ]
  },
  {
    id: 2,
    label: 'LINE 2 · 공유된 State',
    question: '그 공유된 시스템에서 Program 까지 실행할 수 있다면?',
    stops: [
      { key: 'state',      label: 'State',            short: 'State' },
      { key: 'program',    label: 'Input · Program',  short: 'Program' },
      { key: 'transition', label: 'State Transition', short: 'Transition' },
      { key: 'verify',     label: '노드 검증',         short: '검증' },
      { key: 'world',      label: 'World Computer',   short: 'World' },
      { key: 'contract',   label: 'Smart Contract',   short: 'Contract' },
      { key: 'dapp',       label: 'DApp',             short: 'DApp' },
      /* EVM 은 노선의 핵심 역이 아니다. 오늘 잠깐 들여다보는 심화영역 입구로 둔다 */
      { key: 'evm',        label: 'EVM',              short: 'EVM', edge: true }
    ]
  }
];

const TRANSFER_LABEL = '환승 · 공유된 장부 → 공유된 State';

/* ------------------------------------------------------------
   목차 Section — 37개를 한 번에 나열하지 않고 9개 Section 을 먼저 보여준다
   범위(from/to)는 파일 끝에서 화면에서 뽑는다
   ------------------------------------------------------------ */
const SECTIONS = [
  { id: 'A', label: '도입' },
  { id: 'B', label: '장부에 대한 믿음' },
  { id: 'C', label: 'Hash → Block → Chain' },
  { id: 'D', label: 'Distributed Ledger → Consensus' },
  { id: 'E', label: 'Proof of Work' },
  { id: 'F', label: '첫 번째 노선 회수 · 환승' },
  { id: 'G', label: 'Ethereum · World Computer' },
  { id: 'H', label: '두 개의 노선도' },
  { id: 'I', label: '에필로그 · 배우고, 해보고, 다시 배우기' }
];

/* ------------------------------------------------------------
   Body helper — 화면 데이터가 마크업을 직접 쓰지 않도록 감싼다.
   여기서 만들어지는 class 는 lecture.css 가 담당한다.
   ------------------------------------------------------------ */

/** 큰 리드 문장 */
const lead = text => `<p class="s-lead">${text}</p>`;

/** 파란 강조 핵심 문장 */
const key = text => `<p class="s-key">${text}</p>`;

/** 화면 한가운데 놓는 큰 질문 */
const bigQuestion = text => `<p class="s-question">${text}</p>`;

/** 작은 회색 보조 문장 */
const sub = text => `<p class="s-sub">${text}</p>`;

/**
 * 2열 대비 구조. 모바일에서는 세로로 쌓인다.
 * side: { tag, title, lines[], tone: 'neutral'|'primary'|'warn'|'ok' }
 */
function duo(left, right, middle, variant) {
  const side = (s, pos) => `
    <div class="duo-card duo-${pos} tone-${s.tone || 'neutral'}">
      ${s.tag ? `<p class="duo-tag">${s.tag}</p>` : ''}
      ${s.title ? `<p class="duo-title">${s.title}</p>` : ''}
      ${(s.lines || []).map(l => `<p class="duo-line">${l}</p>`).join('')}
      ${s.html || ''}
      ${s.foot ? `<p class="duo-foot">${s.foot}</p>` : ''}
    </div>`;
  return `
    <div class="duo${variant ? ' duo-' + variant : ''}">
      ${side(left, 'left')}
      ${middle ? `<div class="duo-mid" aria-hidden="true">${middle}</div>` : '<div class="duo-mid duo-mid-plain" aria-hidden="true">vs</div>'}
      ${side(right, 'right')}
    </div>`;
}

/** 번호가 붙은 질문 카드 목록 — 원본 p4 의 5개 질문 */
function numberedCards(items, layout) {
  return `
    <ol class="num-list${layout === 'row' ? ' num-row' : ''}">
      ${items.map(i => `
        <li class="num-item">
          <span class="num-badge" aria-hidden="true">${i.num}</span>
          <p class="num-question">${i.question}</p>
          <span class="num-answer">${i.answer}</span>
        </li>`).join('')}
    </ol>`;
}

/**
 * Block / Chain 도식.
 * blocks: { name, prev, txs[], hash, altTx, altHash, state: 'ok'|'broken' }
 * 모바일에서는 가로 스크롤 대신 세로로 재배치된다.
 */
function chainDiagram(blocks, options) {
  const opt = options || {};
  const one = (b, index) => `
    ${index > 0 ? `<div class="blk-link ${b.state === 'broken' ? 'broken' : ''}" aria-hidden="true">→</div>` : ''}
    <div class="blk ${b.state ? 'blk-' + b.state : ''}">
      <p class="blk-name">${b.name}</p>
      ${b.prev ? `<p class="blk-prev">Previous Hash = <strong>${b.prev}</strong></p>` : ''}
      <ul class="blk-tx">${(b.txs || []).map(t => `<li>${t}</li>`).join('')}</ul>
      ${b.altTx ? `<p class="blk-alt">${b.altTx}</p>` : ''}
      ${b.hash ? `<p class="blk-hash">Hash = <strong>${b.hash}</strong></p>` : ''}
      ${b.altHash ? `<p class="blk-hash blk-hash-alt">Hash = <strong>${b.altHash}</strong></p>` : ''}
      ${b.badge ? `<p class="blk-badge">${b.badge}</p>` : ''}
    </div>`;
  return `<div class="blk-row ${opt.frame ? 'blk-framed' : ''} ${opt.size === 'lg' ? 'blk-lg' : ''}">
    ${opt.frame ? `<p class="blk-frame-label">${opt.frame}</p>` : ''}
    <div class="blk-track">${blocks.map(one).join('')}</div>
  </div>`;
}

/** 가로 흐름 — 제안 → 검증 → 장부 반영 등 */
function flow(steps) {
  return `
    <ol class="flow">
      ${steps.map((s, i) => `
        ${i > 0 ? '<li class="flow-arrow" aria-hidden="true">→</li>' : ''}
        <li class="flow-step${s.tone ? ' tone-' + s.tone : ''}">
          <span class="flow-text">${s.text}</span>
          ${s.desc ? `<span class="flow-desc">${s.desc}</span>` : ''}
        </li>`).join('')}
    </ol>`;
}

/** 참여 노드 목록 — A / B / C / D */
function nodes(items) {
  return `
    <ul class="node-row">
      ${items.map(n => `
        <li class="node tone-${n.tone || 'neutral'}">
          <span class="node-name">${n.name}</span>
          ${n.hash ? `<span class="node-hash">${n.hash}</span>` : ''}
          <span class="node-state">${n.state}</span>
        </li>`).join('')}
    </ul>`;
}

/** 층으로 쌓이는 구조 — DApp / Smart Contract / 실행 기반 */
function stack(layers) {
  return `
    <ol class="stack">
      ${layers.map(l => `
        <li class="stack-layer tone-${l.tone || 'neutral'}">
          <p class="stack-title">${l.title}</p>
          <p class="stack-desc">${l.desc}</p>
        </li>`).join('')}
    </ol>`;
}

/** 질문 ↔ 답 묶음 — 원본 p20 정리 */
function qaList(items) {
  return `
    <dl class="qa-grid">
      ${items.map(i => `
        <div class="qa">
          <dt>${i.q}</dt>
          <dd>${i.a}</dd>
        </div>`).join('')}
    </dl>`;
}

/** 노선도 — 정리 화면에서 개념열을 크게 보여준다 */
function routeMap(activeKeys) {
  const active = new Set(activeKeys);
  return `
    <ol class="route-map">
      ${CONCEPTS.map(c => `
        <li class="route-stop${active.has(c.key) ? ' on' : ''}">
          <span class="route-dot" aria-hidden="true"></span>
          <span class="route-label">${c.label}</span>
        </li>`).join('')}
    </ol>`;
}


/* ------------------------------------------------------------
   2차 고도화 helper
   원본 PDF 의 비교·인과·공간 관계를 되살리기 위한 표현들.
   카드로 평탄화하지 않고 의미에 맞는 구조를 쓴다.
   ------------------------------------------------------------ */

/**
 * ConclusionStrip — 원본 하단 한 줄 결론을 본문급으로 올린다.
 * 이 문장들은 장표의 핵심인 경우가 많아 작은 note 로 두지 않는다.
 */
const conclusion = (text, tag) => `
  <div class="s-conclusion">
    ${tag ? `<span class="s-conclusion-tag">${tag}</span>` : ''}
    <p class="s-conclusion-text">${text}</p>
  </div>`;

/**
 * RecallStrip — 앞 화면의 맥락을 작게 회수한다.
 * 원본 한 장을 두 화면으로 나누면서 끊긴 인과를 잇는 용도.
 */
const recall = (label, text) => `
  <div class="recall">
    <span class="recall-tag">${label}</span>
    <span class="recall-text">${text}</span>
  </div>`;

/**
 * Converge — 두 갈래가 하나의 결과로 모이는 구조.
 * A/B 계산 속도가 같은 결론으로 수렴하는 L14 에서 쓴다.
 */
const converge = ({ question, via, result }) => `
  <div class="converge">
    <div class="converge-arms" aria-hidden="true"></div>
    ${question ? `<p class="converge-question">${question}</p>` : ''}
    <p class="converge-via">${via}</p>
    <p class="converge-drop" aria-hidden="true">↓</p>
    <p class="converge-result">${result}</p>
  </div>`;

/**
 * LoopFlow — 조건을 만족할 때까지 되돌아가는 반복 구조.
 * 되돌아가는 선을 실제로 그려서 ‘반복’이 보이게 한다.
 */
function loopFlow({ steps, decision, noLabel, yes }) {
  const body = [
    ...steps.map(t => `<li class="loop-step">${t}</li>`),
    `<li class="loop-step loop-decide">
       <span class="loop-decide-q">${decision.text}</span>
       ${decision.desc ? `<span class="loop-decide-desc">${decision.desc}</span>` : ''}
     </li>`,
    `<li class="loop-yes"><span class="loop-yes-tag">예</span>${yes}</li>`
  ];
  /* 되돌아가는 괄호는 ‘숫자 변경 ~ 조건 확인’ 행만 덮는다.
     암시적 그리드에서는 음수 행 번호가 해석되지 않으므로 span 으로 지정한다. */
  const backSpan = steps.length + 1;
  return `
    <ol class="loop">
      <li class="loop-back" style="grid-row: 1 / span ${backSpan};">
        <span class="loop-back-label">${noLabel}</span>
      </li>
      ${body.join('')}
    </ol>`;
}

/**
 * CausalFlow — 입력 → 검사 → 결과를 하나의 세로 흐름으로 연결한다.
 * stage: { tag, tone: 'in'|'check'|'out', html }
 */
function causalFlow(stages, options) {
  const opt = options || {};
  return `
    <ol class="causal${opt.row ? ' causal-row' : ''}">
      ${stages.map((stage, i) => `
        ${i > 0 ? '<li class="causal-arrow" aria-hidden="true">↓</li>' : ''}
        <li class="causal-stage tone-${stage.tone || 'in'}">
          ${stage.tag ? `<p class="causal-tag">${stage.tag}</p>` : ''}
          ${stage.html}
        </li>`).join('')}
    </ol>`;
}

/** 검증 항목 — 체크박스 형태로 ‘검사한다’는 동작을 보이게 한다 */
const checkList = (items, options) => {
  const done = options && options.done;
  return `
  <ul class="check-list${done ? ' check-done' : ''}">
    ${items.map(t => `<li><span class="check-box" aria-hidden="true">${done ? '✓' : ''}</span>${t}</li>`).join('')}
  </ul>`;
};

/**
 * LedgerCopies — 같은 Block 이 각자의 장부에 똑같이 추가되는 모습.
 * ‘장부 반영’을 문장이 아니라 그림으로 보여준다.
 */
const ledgerCopies = (owners, entry) => `
  <ul class="ledgers">
    ${owners.map(o => `
      <li class="ledger">
        <p class="ledger-name">${o} 장부</p>
        <p class="ledger-old">… 이전 Block</p>
        <p class="ledger-add">+ ${entry}</p>
      </li>`).join('')}
  </ul>`;

/**
 * RouteWithRoles — 개념열을 노선으로 잇고 각 역의 역할을 함께 보여준다.
 * 개념이 독립 카드가 아니라 ‘하나의 문제를 푸는 연결선’으로 읽히게 한다.
 */
const routeWithRoles = items => `
  <ol class="route-roles">
    ${items.map((i, n) => `
      ${n > 0 ? '<li class="route-roles-link" aria-hidden="true"></li>' : ''}
      <li class="route-roles-stop">
        <span class="route-roles-dot" aria-hidden="true"></span>
        <span class="route-roles-name">${i.name}</span>
        <span class="route-roles-role">${i.role}</span>
      </li>`).join('')}
  </ol>`;

/**
 * TreeOrg — 중앙 관리 구조(한 주체 → 여러 서버)
 * children 수에 맞춰 가로 연결선이 자동으로 맞춰진다.
 */
const treeOrg = ({ tag, root, rootNote, children, foot }) => `
  <div class="org org-tree">
    ${tag ? `<p class="org-tag">${tag}</p>` : ''}
    <p class="tree-root">
      <span class="tree-root-name">${root}</span>
      ${rootNote ? `<span class="tree-root-note">${rootNote}</span>` : ''}
    </p>
    <ul class="tree-leaves" style="--n:${children.length}">
      ${children.map(c => `
        <li>
          <span class="tree-leaf-name">${c.name}</span>
          ${c.note ? `<span class="tree-leaf-note">${c.note}</span>` : ''}
        </li>`).join('')}
    </ul>
    ${foot ? `<p class="org-foot">${foot}</p>` : ''}
  </div>`;

/**
 * MeshOrg — 분산 구조(참여자끼리 서로 연결)
 * 노드 사이 연결선을 SVG 로 그려 ‘서로 보유·검증’ 관계를 남긴다.
 */
const meshOrg = ({ tag, nodes: list, foot }) => `
  <div class="org org-mesh">
    ${tag ? `<p class="org-tag">${tag}</p>` : ''}
    <div class="mesh">
      <svg class="mesh-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line x1="25" y1="25" x2="75" y2="25" /><line x1="25" y1="75" x2="75" y2="75" />
        <line x1="25" y1="25" x2="25" y2="75" /><line x1="75" y1="25" x2="75" y2="75" />
        <line x1="25" y1="25" x2="75" y2="75" /><line x1="75" y1="25" x2="25" y2="75" />
      </svg>
      <ul class="mesh-grid">${list.map(n => `<li class="mesh-node">${n}</li>`).join('')}</ul>
    </div>
    ${foot ? `<p class="org-foot">${foot}</p>` : ''}
  </div>`;

/** 두 조직 구조를 나란히 놓고 비교한다 */
const orgCompare = (left, right, middle) => `
  <div class="org-compare">
    ${left}
    <div class="org-vs" aria-hidden="true">${middle || '≠'}</div>
    ${right}
  </div>`;

/**
 * Gather — 흩어진 기록이 하나의 Block 안으로 모이는 공간 변화.
 * 2개 카드 비교가 아니라 ‘들어간다’가 보이게 한다.
 */
const gather = ({ looseTag, items, actionLabel, blockName, blockHash }) => `
  <div class="gather">
    <div class="gather-loose">
      <p class="gather-tag">${looseTag}</p>
      <ul class="gather-tickets">${items.map(t => `<li>${t}</li>`).join('')}</ul>
    </div>
    <p class="gather-action" aria-hidden="true">${actionLabel}</p>
    <div class="gather-block">
      <p class="gather-block-name">${blockName}</p>
      <ul class="gather-inside">${items.map(t => `<li>${t}</li>`).join('')}</ul>
      <p class="gather-hash">${blockHash}</p>
    </div>
  </div>`;

/**
 * BranchTree — 상위 개념에서 하위 방식으로 뻗는 구조.
 * Consensus 아래에 여러 합의 방식이 있다는 상하 관계를 살린다.
 */
const branchTree = ({ root, branches }) => `
  <div class="branch">
    <p class="branch-root">${root}</p>
    <div class="branch-body">
      <div class="branch-spine" aria-hidden="true"></div>
      <ul class="branch-list">
        ${branches.map(b => `
          <li class="branch-item${b.accent ? ' accent' : ''}">
            <span class="branch-owner">${b.owner}</span>
            <span class="branch-arrow" aria-hidden="true">→</span>
            <span class="branch-name">${b.name}</span>
            ${b.flag ? `<span class="branch-flag">${b.flag}</span>` : ''}
          </li>`).join('')}
      </ul>
    </div>
  </div>`;

/**
 * SharedNodes — 여러 노드가 같은 것을 공유한다는 연결 구조.
 * 노드 사이를 실제 선으로 잇고 각 노드 안에 같은 표시를 둔다.
 */
const sharedNodes = ({ items, chip, label, tone }) => {
  const row = items.map((n, i) =>
    (i > 0 ? '<li class="shared-link" aria-hidden="true"></li>' : '') +
    `<li class="shared-node"><span class="shared-name">${n}</span><span class="shared-chip">${chip}</span></li>`
  ).join('');
  return `
    <div class="shared tone-${tone || 'share'}">
      <ul class="shared-row">${row}</ul>
      ${label ? `<p class="shared-label">${label}</p>` : ''}
    </div>`;
};

/**
 * ChangeTrail — 변경이 어디까지 번지는지 단계로 보여준다.
 * L08 의 ‘거래 변경 → Hash 변경 → 앞뒤 연결 불일치’ 전파용.
 */
const changeTrail = steps => `
  <ol class="trail">
    ${steps.map((s, i) => `
      ${i > 0 ? '<li class="trail-arrow" aria-hidden="true">→</li>' : ''}
      <li class="trail-step tone-${s.tone || 'neutral'}">
        <span class="trail-order" aria-hidden="true">${i + 1}</span>
        <span class="trail-text">${s.text}</span>
        <span class="trail-value">${s.value}</span>
      </li>`).join('')}
  </ol>`;

/* ------------------------------------------------------------
   MapCompare — 실제 지도 ↔ 지하철 노선도

   같은 역(망원·합정·상수·광흥창·대흥·공덕 / 홍대입구·신촌·이대·충정로)을
   두 번 그린다. 왼쪽은 실제 위치대로 구부러지게, 오른쪽은 직선과 45°로.
   역이 같다는 것을 보여야 ‘무엇을 버렸는가’가 드러난다.
   외부 이미지를 쓰지 않고 SVG 로 그려 정적 사이트에서 그대로 동작한다.
   ------------------------------------------------------------ */

const LINE_GREEN = '#3aa14a';   /* 2호선 */
const LINE_BROWN = '#9a5b28';   /* 6호선 */

/** 역 표시 + 이름 */
function mapStop(x, y, name, color, place) {
  const pos = {
    up:    { dx: 0,   dy: -3.4, anchor: 'middle' },
    down:  { dx: 0,   dy: 5.4,  anchor: 'middle' },
    left:  { dx: -3,  dy: 1.2,  anchor: 'end' },
    right: { dx: 3,   dy: 1.2,  anchor: 'start' }
  }[place];
  return `
    <circle cx="${x}" cy="${y}" r="1.7" fill="#fff" stroke="${color}" stroke-width="1.2" />
    <text x="${x + pos.dx}" y="${y + pos.dy}" text-anchor="${pos.anchor}" class="map-label">${name}</text>`;
}

/** 환승역 — 두 색 점을 가진 흰 캡슐 */
function mapTransfer(x, y, name, place) {
  const pos = place === 'left'
    ? { dx: -6, dy: 1.2, anchor: 'end' }
    : { dx: 0, dy: 7, anchor: 'middle' };
  return `
    <rect x="${x - 4.6}" y="${y - 2.6}" width="9.2" height="5.2" rx="2.6"
          fill="#fff" stroke="#1f2937" stroke-width="0.9" />
    <circle cx="${x - 1.9}" cy="${y}" r="1.05" fill="${LINE_GREEN}" />
    <circle cx="${x + 1.9}" cy="${y}" r="1.05" fill="${LINE_BROWN}" />
    <text x="${x + pos.dx}" y="${y + pos.dy}" text-anchor="${pos.anchor}" class="map-label map-label-strong">${name}</text>`;
}

/** 왼쪽 — 실제 지도. 강과 길이 있고 노선이 구부러진다. */
const realMapSvg = () => `
  <svg class="map-svg" viewBox="0 0 100 54" role="img"
       aria-label="실제 지도: 한강과 도로 위에 망원·합정·상수·광흥창·대흥·공덕, 홍대입구·신촌·이대·충정로가 실제 위치대로 구부러진 선으로 이어져 있다">
    <rect width="100" height="54" fill="#fbfaf7" />
    <path d="M -2 37 Q 18 42 34 48.6 Q 48 54 64 56.3 L 64 60 L -2 60 Z" fill="#dbe7f3" />
    <g stroke="#e7e3dc" stroke-width="1.3" fill="none" stroke-linecap="round">
      <path d="M 0 23 Q 26 18.5 44 24 T 100 21" />
      <path d="M 22 0 Q 26 15.4 20 30.8 T 26 54" />
      <path d="M 60 0 Q 56 17 64 29.3 T 58 54" />
      <path d="M 0 44.7 Q 30 38.6 52 43.2 T 100 35.5" />
      <path d="M 84 0 Q 80 20 88 33.9" />
    </g>
    <path d="M 16 29.3 Q 22 17 33 9.3 Q 43 9.3 52 17 Q 60 18.5 67 13.9 Q 78 12.3 88 7.7"
          fill="none" stroke="${LINE_GREEN}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M 6 15.4 Q 10 23 16 29.3 Q 22 33.2 29 33.9 Q 36 36.2 43 36.2 Q 50 36.2 57 35.5 Q 66 36.2 72 40.1"
          fill="none" stroke="${LINE_BROWN}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
    ${mapStop(6, 15.4, '망원', LINE_BROWN, 'up')}
    ${mapStop(29, 33.9, '상수', LINE_BROWN, 'down')}
    ${mapStop(43, 36.2, '광흥창', LINE_BROWN, 'down')}
    ${mapStop(57, 35.5, '대흥', LINE_BROWN, 'down')}
    ${mapStop(72, 40.1, '공덕', LINE_BROWN, 'down')}
    ${mapStop(33, 9.3, '홍대입구', LINE_GREEN, 'up')}
    ${mapStop(52, 17, '신촌', LINE_GREEN, 'down')}
    ${mapStop(67, 13.9, '이대', LINE_GREEN, 'up')}
    ${mapStop(88, 7.7, '충정로', LINE_GREEN, 'up')}
    ${mapTransfer(16, 29.3, '합정', 'left')}
    <text x="8" y="50.9" class="map-caption">한강</text>
  </svg>`;

/** 오른쪽 — 지하철 노선도. 지형을 버리고 직선과 등간격만 남긴다. */
const schematicMapSvg = () => `
  <svg class="map-svg" viewBox="0 0 100 54" role="img"
       aria-label="지하철 노선도: 같은 역들이 직선과 등간격으로 정리되어, 합정에서 갈아탈 수 있다는 연결만 남아 있다">
    <rect width="100" height="54" fill="#ffffff" />
    <path d="M 20 40.1 L 20 20 Q 20 13.9 26 13.9 L 88 13.9"
          fill="none" stroke="${LINE_GREEN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M 8 40.1 L 76 40.1"
          fill="none" stroke="${LINE_BROWN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    ${mapStop(8, 40.1, '망원', LINE_BROWN, 'down')}
    ${mapStop(34, 40.1, '상수', LINE_BROWN, 'down')}
    ${mapStop(48, 40.1, '광흥창', LINE_BROWN, 'down')}
    ${mapStop(62, 40.1, '대흥', LINE_BROWN, 'down')}
    ${mapStop(76, 40.1, '공덕', LINE_BROWN, 'down')}
    ${mapStop(20, 27.8, '홍대입구', LINE_GREEN, 'right')}
    ${mapStop(40, 13.9, '신촌', LINE_GREEN, 'up')}
    ${mapStop(58, 13.9, '이대', LINE_GREEN, 'up')}
    ${mapStop(84, 13.9, '충정로', LINE_GREEN, 'up')}
    ${mapTransfer(20, 40.1, '합정', 'down')}
  </svg>`;

const mapCompare = (left, right) => `
  <div class="map-compare">
    <figure class="map-panel">
      <figcaption class="map-tag">${left.tag}</figcaption>
      ${realMapSvg()}
      <p class="map-title">${left.title}</p>
      <p class="map-note">${left.note}</p>
    </figure>
    <p class="map-arrow" aria-hidden="true">→</p>
    <figure class="map-panel is-schematic">
      <figcaption class="map-tag">${right.tag}</figcaption>
      ${schematicMapSvg()}
      <p class="map-title">${right.title}</p>
      <p class="map-note">${right.note}</p>
    </figure>
  </div>`;

/**
 * SimplifyExample — ‘단순화란 무엇인가’를 여는 예시.
 * 원본에서 한 줄로 지나가지만 강의에서는 질문을 던지는 자리라 크게 잡는다.
 */
const simplifyExample = (tag, statement, ask) => `
  <div class="simplify">
    <p class="simplify-tag">${tag}</p>
    <p class="simplify-statement">${statement}</p>
    <p class="simplify-ask">${ask}</p>
  </div>`;

/**
 * ClosingMessage — 마지막 화면의 키워드와 당부를 한 흐름으로 읽히게 한다.
 * 키워드 나열과 문장이 따로 놓이면 연결이 끊긴다.
 */
const closingMessage = (items, text) => `
  <div class="closing-message">
    <ul class="tag-cloud">${items.map(t => `<li>${t}</li>`).join('')}</ul>
    <p class="closing-text">${text}</p>
  </div>`;

/* ------------------------------------------------------------
   Ethereum · 공유된 State 파트 helper
   ------------------------------------------------------------ */

/** IF / THEN 규칙 블록 — 티켓 판매 프로그램 */
const ruleBlock = ({ tag, ifLines, thenLines }) => `
  <div class="rule">
    ${tag ? `<p class="rule-tag">${tag}</p>` : ''}
    <div class="rule-body">
      <p class="rule-kw">IF</p>
      <ul class="rule-lines">${ifLines.map(l => `<li>${l}</li>`).join('')}</ul>
      <p class="rule-kw rule-kw-then">THEN</p>
      <ul class="rule-lines">${thenLines.map(l => `<li>${l}</li>`).join('')}</ul>
    </div>
  </div>`;

/** State 상자 — 가격 / 남은 티켓 / 판매량 */
const stateBox = ({ tag, rows, tone }) => `
  <div class="statebox tone-${tone || 'neutral'}">
    <p class="statebox-tag">${tag}</p>
    <dl class="statebox-rows">
      ${rows.map(r => `<div class="statebox-row"><dt>${r.k}</dt><dd>${r.v}</dd></div>`).join('')}
    </dl>
  </div>`;

/**
 * StateFlow — 현재 State + Input → Program → 새로운 State
 * 강의 전체에서 이 네 칸의 순서를 똑같이 반복해 같은 Mental Model 을 유지한다.
 */
const stateFlow = ({ current, input, program, next }) => `
  <div class="stateflow">
    ${stateBox(current)}
    <div class="stateflow-mid">
      <div class="stateflow-cell">
        <p class="stateflow-tag">INPUT</p>
        <p class="stateflow-input">${input}</p>
      </div>
      <p class="stateflow-arrow" aria-hidden="true">↓</p>
      <div class="stateflow-cell">
        <p class="stateflow-tag">PROGRAM</p>
        <ul class="stateflow-checks">${program.map(l => `<li>${l}</li>`).join('')}</ul>
      </div>
    </div>
    ${stateBox(next)}
  </div>`;

/**
 * IpsPanels — INPUT | PROGRAM | STATE 세 영역.
 * 체험도구와 같은 구조로 보여 화면이 바뀌어도 같은 Mental Model 을 유지한다.
 */
const ipsPanels = ({ input, program, state }) => `
  <div class="ips">
    <div class="ips-panel">
      <p class="ips-tag">INPUT</p>
      ${input}
    </div>
    <div class="ips-panel ips-program">
      <p class="ips-tag">PROGRAM</p>
      ${program}
    </div>
    <div class="ips-panel ips-state">
      <p class="ips-tag">STATE</p>
      ${state}
    </div>
  </div>`;

/** 실행 순서 — 학생이 직접 눌러볼 순서 */
const runOrder = (tag, items) => `
  <div class="runorder">
    <p class="runorder-tag">${tag}</p>
    <ol class="runorder-list">
      ${items.map((t, i) => `<li><span class="runorder-num">${i + 1}</span>${t}</li>`).join('')}
    </ol>
  </div>`;

/** 네 번의 실행 결과 표 — 같은 Input 도 State 에 따라 결과가 달라진다 */
const runTable = (tag, rows) => `
  <div class="runtable">
    <p class="runtable-tag">${tag}</p>
    <ol class="runtable-rows">
      ${rows.map((r, i) => `
        <li class="runtable-row tone-${r.ok ? 'ok' : 'fail'}">
          <span class="runtable-num">${i + 1}</span>
          <span class="runtable-call">${r.call}</span>
          <span class="runtable-why">${r.why}</span>
          <span class="runtable-result">${r.result}</span>
        </li>`).join('')}
    </ol>
  </div>`;

/* EVM 내부 실행 예시(evmSteps)는 강의 범위 밖이라 화면과 함께 뺐다.
   lecture.css 의 .evm* 규칙은 남아 있지만 지금은 아무 화면도 쓰지 않는다. */

/** 환승 표시 — 노선이 바뀌는 지점 */
const transferMark = (from, to, note) => `
  <div class="transfer">
    <p class="transfer-tag">환승</p>
    <p class="transfer-line">
      <span class="transfer-from">${from}</span>
      <span class="transfer-arrow" aria-hidden="true">→</span>
      <span class="transfer-to">${to}</span>
    </p>
    ${note ? `<p class="transfer-note">${note}</p>` : ''}
  </div>`;

/**
 * TwoLines — 오늘 만든 두 개의 노선도.
 * 하나의 직선으로 보이지 않도록 두 Line 을 나누고 사이에 환승역을 둔다.
 */
const twoLines = ({ line1, transfer, line2 }) => `
  <div class="lines">
    <section class="line line-1">
      <p class="line-badge">LINE 1</p>
      <p class="line-question">${line1.question}</p>
      ${routeWithRoles(line1.stops)}
    </section>

    <div class="line-transfer">
      <p class="line-transfer-badge">환승</p>
      <p class="line-transfer-title">${transfer.title}</p>
      <p class="line-transfer-note">${transfer.note}</p>
      <p class="line-transfer-warn">${transfer.warn}</p>
    </div>

    <section class="line line-2">
      <p class="line-badge line-badge-2">LINE 2</p>
      <p class="line-question">${line2.question}</p>
      ${routeWithRoles(line2.stops)}
    </section>
  </div>`;

/* ------------------------------------------------------------
   학생 체험 참여

   학생은 QR 을 오늘 한 번만 찍는다. 첫 체험이 나오는 L06 에서만 보여주고,
   그 뒤 화면에서는 다시 만들지 않는다. 이미 열어둔 체험 페이지를 가리킬 뿐이다.
   주소는 배포 도메인(CNAME)의 학생용 체험 페이지다.
   ------------------------------------------------------------ */
const SITE_ORIGIN = 'https://blockchain.mrdion.kim';      // CNAME
const STUDENT_EXPERIENCE_URL = `${SITE_ORIGIN}/experience/#hash`;

/** QR 한 번 — 오늘 쓸 체험을 한 곳에서 열어준다 */
const studentQr = (title, lines) => `
  <div class="qr-join">
    <img class="qr-image" src="./qr/experience.svg" alt="오늘의 체험 페이지 QR 코드" width="190" height="190" />
    <div class="qr-guide">
      <p class="qr-title">${title}</p>
      ${lines.map(line => `<p class="qr-line">${line}</p>`).join('')}
      <p class="qr-url">${STUDENT_EXPERIENCE_URL.replace(/^https:\/\//, '')}</p>
    </div>
  </div>`;

/** 이미 접속해둔 체험 페이지를 가리키는 짧은 안내. QR 을 다시 띄우지 않는다 */
const joinedHint = text => `<p class="joined-hint"><span class="joined-tag">체험 페이지</span> ${text}</p>`;

/** 짧은 설명 항목 */
const bullets = items => `<ul class="bullet-list">${items.map(t => `<li>${t}</li>`).join('')}</ul>`;

/** 다음 화면으로 넘어갈 질문을 미리 걸어둔다 — 분할된 화면 사이의 연결 */
const nextHint = text => `<p class="next-hint"><span>다음 화면</span> ${text}</p>`;

/**
 * SubwayMap — 마지막 화면의 기억점.
 * 오늘 지나온 9개 개념을 실제 노선 모양으로 되돌려준다.
 */
const subwayMap = () => `
  <div class="subway" role="img" aria-label="오늘 지나온 개념 노선: ${CONCEPTS.map(c => c.label).join(' · ')}">
    <ol class="subway-line">
      ${CONCEPTS.map(c => `
        <li class="subway-stop">
          <span class="subway-dot" aria-hidden="true"></span>
          <span class="subway-name">${c.short}</span>
        </li>`).join('')}
    </ol>
  </div>`;

/* ------------------------------------------------------------
   37개 화면
   ------------------------------------------------------------ */
/* ------------------------------------------------------------
   도입 · 에필로그 helper
   강사 소개(L02)와 실제 분산원장 회수(L36)는 원본 PDF 에 없는 화면이다.
   ------------------------------------------------------------ */

/** 강사 카드 — 누가 이 이야기를 하는가 */
const presenterCard = ({ name, role, tags, points }) => `
  <div class="presenter">
    <div class="presenter-who">
      <p class="presenter-name">${name}</p>
      <p class="presenter-role">${role}</p>
      <ul class="presenter-tags">${tags.map(t => `<li>${t}</li>`).join('')}</ul>
    </div>
    <ul class="presenter-points">
      ${points.map(pt => `<li><strong>${pt.title}</strong><span>${pt.desc}</span></li>`).join('')}
    </ul>
  </div>`;

/**
 * NetworkPreview — 실제로 돌아가고 있는 분산원장 화면(dlt.mrdion.kim/lecture).
 *
 * 실제 Dashboard 의 구성을 그대로 옮겨 그린다.
 *   LIVE DISTRIBUTED LEDGER · Hyperledger Besu · Consensus/Validators/Quorum
 *   큰 BLOCK HEIGHT · 최근 5개 블록이 이어진 모습 · 마지막 블록의 Hash/Parent/Tx
 * 캡처 이미지 대신 화면으로 그리는 이유는 프로젝터에서 글자가 살아 있어야 하기 때문이다.
 * 실시간 조회(RPC)는 하지 않는다. 아래 숫자는 멈춰 있는 한 장면이다.
 * L02(강의 처음)와 L36(강의 끝)이 같은 화면을 써야 회수가 된다. 두 곳 모두 이 helper 를 쓴다.
 * 숫자를 바꾸려면 아래 NETWORK_SNAPSHOT 하나만 고치면 두 화면에 함께 반영된다.
 * blocks 는 오래된 것 → 최신 순이고, 각 블록의 parent 는 바로 앞 블록의 hash 다.
 * 그 연결이 L36 에서 ‘Chain’ 을 짚는 자리이므로 값을 바꿀 때도 이 관계는 지킨다.
 */
const NETWORK_SNAPSHOT = {
  url: 'dlt.mrdion.kim/lecture',
  title: 'LIVE DISTRIBUTED LEDGER',
  engine: 'Hyperledger Besu',
  meta: [
    { k: 'Consensus',  v: 'QBFT' },
    { k: 'Validators', v: '4' },
    { k: 'Quorum',     v: '3' }
  ],
  heightLabel: 'BLOCK HEIGHT',
  height: '128,944',
  /* 가장 오래된 블록의 parent. 화면 밖(앞쪽)으로 이어진다는 표시다 */
  parentOfFirst: '0x3f8c21a9…7d41',
  blocks: [
    { n: '128,940', hash: '0x9a4e01c7…b8f2', tx: '0' },
    { n: '128,941', hash: '0x51d7bb30…2c6a', tx: '0' },
    { n: '128,942', hash: '0xc08f4e12…9d33', tx: '0' },
    { n: '128,943', hash: '0x2b61a7d4…ef08', tx: '0' },
    { n: '128,944', hash: '0x7e3309b5…41ac', tx: '0' }
  ]
};

/* 블록마다 parent 를 앞 블록 hash 에서 끌어온다. 두 값을 따로 적어두면 어긋날 수 있다 */
const NETWORK_BLOCKS = NETWORK_SNAPSHOT.blocks.map((b, i) => ({
  ...b,
  parent: i ? NETWORK_SNAPSHOT.blocks[i - 1].hash : NETWORK_SNAPSHOT.parentOfFirst,
  latest: i === NETWORK_SNAPSHOT.blocks.length - 1
}));
const NETWORK_LATEST = NETWORK_BLOCKS[NETWORK_BLOCKS.length - 1];

/* 실제로 돌아가는 Dashboard 의 주소. 사람이 열어 보는 전체 화면이다. */
const NETWORK_DASHBOARD_URL = `https://${NETWORK_SNAPSHOT.url}`;

/* L36 이 실시간 값을 받아 오는 곳 — 읽기 전용 Cloudflare Worker (lecture-live/).
   원장(RPC)을 이 페이지가 직접 부르지 않는다. Worker 가 2초에 한 번 원장을 보고 정리해 둔
   상태를 받아 올 뿐이라, 시청자가 몇 명이든 원장이 받는 부하는 Worker 조회기 1개다.
   주소는 Custom Domain 승인 뒤 확정된다(lecture-live/README.md). 로컬 확인은 ?live-api= 로 덮어쓴다. */
const NETWORK_LIVE_API = 'https://lecture-live.mrdion.kim/v1/chain-status';

/**
 * 분산원장 Dashboard 미리보기.
 *
 * 기본은 **정적 재현**이다. 위의 NETWORK_SNAPSHOT 을 그대로 그린다. 인터넷이 없어도,
 * 원장이 멈춰 있어도, PDF 로 뽑아도 같은 그림이 나온다 — 강의 자료로서 그게 맞다.
 *
 * `live: true` 를 주면 **그 자리에 실제 값을 채울 수 있는 상태**로만 만든다 — 각 칸에
 * `data-np` 이름표를 붙이고 상태 표시·안내 문구 자리를 깔아 둔다. 실제로 채우는 일은
 * `live-dashboard.js` 가 하고, 채우지 못하면 정적 재현이 그대로 남는다.
 * 같은 DOM 의 글자만 바뀌므로 칸 높이가 흔들리지 않고, 되돌리기도 글자만 되돌리면 된다.
 */
const networkPreview = ({ tag, callouts = [], foot, live = false }) => `
  <figure class="np${live ? ' np-live' : ''}"${live ? ` data-live-api="${NETWORK_LIVE_API}"` : ''}>
    ${tag ? `<figcaption class="np-tag">${tag}</figcaption>` : ''}
    <div class="np-shot" role="img" aria-label="${NETWORK_SNAPSHOT.title} 화면 — 블록 높이 ${NETWORK_SNAPSHOT.height} 와 최근 블록 ${NETWORK_BLOCKS.length}개가 이어진 모습">
      <div class="np-bar">
        <span class="np-dots" aria-hidden="true"></span>
        <span class="np-url">${NETWORK_SNAPSHOT.url}</span>${live ? '<span class="np-live-state" data-np="state" hidden></span>' : ''}
      </div>
      <div class="np-page">
        <div class="np-head">
          <p class="np-title">${NETWORK_SNAPSHOT.title}</p>
          <p class="np-badge">${NETWORK_SNAPSHOT.engine}</p>
          <ul class="np-meta">
            ${NETWORK_SNAPSHOT.meta.map(m => `
              <li><span class="np-k">${m.k}</span><strong class="np-v"${live ? ` data-np="${m.k.toLowerCase()}"` : ''}>${m.v}</strong></li>`).join('')}
          </ul>
        </div>

        <div class="np-height">
          <p class="np-height-k">${NETWORK_SNAPSHOT.heightLabel}</p>
          <p class="np-height-v"${live ? ' data-np="height"' : ''}>${NETWORK_SNAPSHOT.height}</p>
        </div>

        <ol class="np-chain">
          ${NETWORK_BLOCKS.map(b => `
            <li class="np-block${b.latest ? ' np-block-latest' : ''}"${live ? ' data-np="block"' : ''}>
              <span class="np-block-n">#${b.n}</span>
              <span class="np-block-h">${b.hash}</span>
              <span class="np-block-p">parent ${b.parent}</span>
            </li>`).join('')}
        </ol>

        <dl class="np-latest">
          <div><dt>Hash</dt><dd${live ? ' data-np="latest-hash"' : ''}>${NETWORK_LATEST.hash}</dd></div>
          <div><dt>Parent</dt><dd${live ? ' data-np="latest-parent"' : ''}>${NETWORK_LATEST.parent}</dd></div>
          <div><dt>Tx</dt><dd${live ? ' data-np="latest-tx"' : ''}>${NETWORK_LATEST.tx}</dd></div>
        </dl>
      </div>
    </div>${live ? `
    <p class="np-live-note" hidden>정적 예시 · 실시간 조회 불가</p>
    <p class="np-live-open" hidden>
      <a href="${NETWORK_DASHBOARD_URL}" target="_blank" rel="noopener noreferrer">전체 Dashboard 열기 ↗</a>
    </p>` : ''}
    ${callouts.length ? `<ul class="np-callouts">${callouts.map(c => `<li><strong>${c.name}</strong><span>${c.desc}</span></li>`).join('')}</ul>` : ''}
    ${foot ? `<p class="np-foot">${foot}</p>` : ''}
  </figure>`;

/**
 * WordCloud — 강의를 시작하기 전에 ‘어디선가 들어본 말’을 한 화면에 띄워 둔다.
 *
 * 설명하는 화면이 아니다. 정렬하지 않고 연결선도 긋지 않는다.
 * 머릿속에 떠다니는 조각처럼 보이는 것이 목적이라 자리는 백분율로 흩어 둔다.
 * 무게는 네 단계뿐이다.
 *   lead   오늘의 질문으로 이어질 말 — 크고 또렷하게
 *   mid    오늘 직접 만들어 볼 말
 *   faint  들어는 봤을 말 — 주변부에 작고 흐리게
 *   ghost  오늘의 중심이 아닌 말 — 배경처럼
 * 이미지가 아니라 글자로 그린다. 프로젝터에서 선명해야 하고 문구도 고칠 수 있어야 한다.
 * x/y 는 화면(cloudfield) 안에서의 중심 위치다. 좁은 화면에서는 CSS 가 흐름 배치로 바꾼다.
 */
const FAMILIAR_WORDS = [
  /* 오늘의 질문으로 이어지는 말 */
  { size: 'lead',  tone: 'red',    x: 24, y: 63, main: '채굴', sub: 'Mining', note: '채굴은 수학문제를 푸는 것', hero: true },
  { size: 'lead',  tone: 'purple', x: 64, y: 19, main: 'Ethereum', sub: '이더리움' },
  { size: 'lead',  tone: 'purple', x: 87, y: 16, main: '이더리움은<br />컴퓨터다?' },
  { size: 'lead',  tone: 'purple', x: 79, y: 38, main: 'World Computer', sub: '월드 컴퓨터' },
  { size: 'lead',  tone: 'blue',   x: 77, y: 56, main: 'Smart Contract', sub: '스마트 계약' },
  { size: 'lead',  tone: 'blue',   x: 80, y: 74, main: '계약이 자동으로<br />실행된다?' },

  /* 오늘 직접 만들어 볼 말 */
  { size: 'mid',   tone: 'blue',   x: 26, y: 20, main: 'Blockchain', sub: '블록체인' },
  { size: 'mid',   tone: 'blue',   x: 40, y: 31, main: 'Block', sub: '블록' },
  { size: 'mid',   tone: 'blue',   x: 52, y: 38, main: 'Chain', sub: '체인' },
  { size: 'mid',   tone: 'green',  x: 43, y: 51, main: 'Hash', sub: '해시함수' },
  { size: 'mid',   tone: 'red',    x:  9, y: 44, main: 'Proof of Work', sub: '(PoW)' },
  { size: 'mid',   tone: 'blue',   x: 49, y: 67, main: 'Consensus', sub: '합의' },
  { size: 'mid',   tone: 'blue',   x: 42, y: 81, main: 'Distributed Ledger', sub: '분산원장' },

  /* 들어는 봤을 말 */
  { size: 'faint', tone: 'amber',  x: 10, y: 25, main: 'Bitcoin', sub: '비트코인' },
  { size: 'faint', tone: 'green',  x: 62, y: 81, main: 'DApp', sub: '탈중앙화 앱' },
  { size: 'faint', x: 74, y:  6, main: '지갑' },
  { size: 'faint', x:  7, y: 36, main: '탈중앙화' },
  { size: 'faint', x: 58, y: 53, main: '위변조가 어렵다' },
  { size: 'faint', x: 95, y: 52, main: '토큰' },
  { size: 'faint', x:  9, y: 83, main: '여러 컴퓨터가<br />함께 기록한다' },
  { size: 'faint', x: 27, y: 90, main: '중앙관리자가 없다' },

  /* 오늘의 중심이 아닌 말. 배경으로만 둔다 */
  { size: 'ghost', x: 70, y: 92, main: 'NFT' },
  { size: 'ghost', x: 92, y: 90, main: 'STO' },
  { size: 'ghost', x: 84, y: 94, main: 'Stablecoin' }
];

const wordCloud = items => `
  <div class="cloudfield">
    ${items.map(w => `
      <span class="cw cw-${w.size}${w.tone ? ` cw-${w.tone}` : ''}${w.hero ? ' cw-hero' : ''}${w.tight ? ' cw-tight' : ''}" style="--x: ${w.x}%; --y: ${w.y}%;">
        <b class="cw-main">${w.main}</b>
        ${w.sub ? `<i class="cw-sub">${w.sub}</i>` : ''}
        ${w.note ? `<i class="cw-note">${w.note}</i>` : ''}
      </span>`).join('')}
  </div>`;

/**
 * Observations — 체험에서 ‘본 것’을 네 칸으로 늘어놓는다.
 * 설명을 길게 쓰지 않는다. 왼쪽은 관찰, 오른쪽은 그래서 무엇인지 한 줄.
 */
const observations = items => `
  <ol class="obs">
    ${items.map((o, i) => `
      <li class="obs-item">
        <span class="obs-num" aria-hidden="true">${'①②③④⑤⑥'[i]}</span>
        <p class="obs-head">${o.head}</p>
        <p class="obs-note">${o.note}</p>
      </li>`).join('')}
  </ol>`;

/** 작은 대비 두 칸. 문장을 늘리지 않고 차이만 보이게 한다 */
const miniContrast = (left, right) => `
  <ul class="mini-contrast">
    <li><span class="mc-k">${left.k}</span><strong class="mc-v">${left.v}</strong></li>
    <li><span class="mc-k">${right.k}</span><strong class="mc-v">${right.v}</strong></li>
  </ul>`;

/**
 * RewriteRace — 과거를 다시 쓰는 쪽과 계속 앞으로 가는 쪽을 위아래로 둔다.
 * 두 줄을 같은 가로축에 그려야 ‘따라잡아야 한다’가 눈에 들어온다.
 */
const rewriteRace = ({ attack, honest }) => `
  <div class="race">
    ${[attack, honest].map(row => `
      <div class="race-row race-${row.kind}">
        <p class="race-tag">${row.tag}</p>
        <ol class="race-chain">
          ${row.blocks.map(b => `
            <li class="race-block${b.tone ? ` is-${b.tone}` : ''}">
              <span class="race-name">${b.name}</span>
              ${b.note ? `<span class="race-note">${b.note}</span>` : ''}
            </li>`).join('')}
        </ol>
      </div>`).join('')}
  </div>`;

/** 오늘 쓴 체험도구를 작게 늘어놓는다 */
const toolThumbs = (tag, items) => `
  <div class="thumbs">
    <p class="thumbs-tag">${tag}</p>
    <ul class="thumb-list">
      ${items.map(i => `<li class="thumb"><span class="thumb-name">${i.name}</span><span class="thumb-desc">${i.desc}</span></li>`).join('')}
    </ul>
  </div>`;

/** 배운다 → 해본다 → 막힌다 → 다시 배운다. 끝나지 않고 돌아오는 고리 */
const cycleFlow = (steps, note) => `
  <div class="cycle">
    <ol class="cycle-list">
      ${steps.map((t, i) => `
        ${i > 0 ? '<li class="cycle-arrow" aria-hidden="true"></li>' : ''}
        <li class="cycle-step">${t}</li>`).join('')}
      <li class="cycle-back" aria-hidden="true">↺</li>
    </ol>
    ${note ? `<p class="cycle-note">${note}</p>` : ''}
  </div>`;

/**
 * BoundaryStack — 층을 쌓다가 오늘 강의의 경계에서 멈춘다.
 * EVM 화면(L29)은 EVM 을 설명하는 자리가 아니라 여기까지라고 말하는 자리다.
 */
const boundaryStack = ({ layers, edgeLabel, beyond }) => `
  <div class="boundary">
    ${stack(layers)}
    <p class="boundary-edge"><span>${edgeLabel}</span></p>
    <p class="boundary-beyond">${beyond}</p>
  </div>`;

const SCREENS = [
  /* ===== Section A. 도입 ===== */
  {
    /* 신규 — 강의의 실제 첫 화면. 개념을 설명하거나 정리하는 화면이 아니다.
       들어는 본 말들을 한 번 꺼내 보게 하는 자리이므로 정의도 정답도 여기서 꺼내지 않는다.
       마지막 질문(‘왜 Block 이고 왜 Chain 일까?’)이 다음 화면 제목으로 그대로 이어진다 */
    id: 'familiar-words', section: 'A', type: 'concept', concept: 'intro',
    eyebrow: 'FAMILIAR WORDS',
    title: '어디선가 한 번쯤 들어본 이야기들 …',
    body: [
      wordCloud(FAMILIAR_WORDS),
      sub('지금 다 아실 필요는 없습니다. ‘들어는 봤다’ 정도면 충분합니다.')
    ].join('')
  },
  {
    id: 'lecture-title', sourcePage: 1, section: 'A', type: 'title', concept: 'intro',
    eyebrow: 'BLOCKCHAIN LECTURE',
    title: '블록체인은 왜<br /><em class="accent-block">‘블록</em><em class="accent-chain">체인’</em>일까?',
    body: [
      chainDiagram([
        { name: 'GENESIS', hash: 'A72F…' },
        { name: 'PREV ✓',  hash: '93B1…' },
        { name: 'PREV ✓',  hash: 'E04C…' }
      ]),
      `<p class="s-title-sub">왜 Block인가? &nbsp; 왜 Chain인가? &nbsp; 왜 여러 곳에 나눠 가질까?</p>`
    ].join('')
    /* 발표자 표기는 잠시 가려둔다. PDF v2.1 에서도 p1 에서 빠졌다.
       다시 띄우려면 아래 한 줄의 주석만 풀면 된다.
       (발표자 표기는 강의 내용이 아니므로 화면 맨 아래에 둔다)
    , note: '김동규 · 서강대학교 블록체인 과정 이전 기수 강의'
    */
  },
  {
    /* 신규 — 강사 포지셔닝. 원본 PDF 에는 없는 화면이다.
       L36(real-network)에서 같은 Dashboard 를 다시 꺼내 회수한다 */
    id: 'why-me', section: 'A', type: 'concept', concept: 'intro',
    eyebrow: 'WHY ME',
    title: '제가 오늘 이 이야기를 드리는 이유',
    body: [
      presenterCard({
        name: '김동규',
        role: '한국증권금융 디지털혁신팀장',
        tags: ['AI', '디지털자산'],
        points: [
          { title: '금융 현업',           desc: '제도와 실무가 맞물리는 자리에서 일합니다' },
          { title: 'AI · 디지털자산 업무', desc: '새로 들어오는 기술을 업무에 붙여 봅니다' },
          { title: '분산원장 직접 구축',   desc: '문서로만 읽지 않고 직접 만들어 돌려 봤습니다' }
        ]
      }),
      networkPreview({
        tag: '직접 구축해 운영 중인 분산원장',
        foot: '“지금은 조금 복잡해 보이실 수 있습니다. 강의가 끝날 때쯤에는 이 화면에서 지금보다 훨씬 많은 것이 보이실 겁니다.”'
      }),
      sub('오늘의 역할 · 어려운 기술을 조금 먼저 걸어본 사람이 지도를 보여드리는 것'),
      conclusion('먼저 걸어본 사람이 보여드리는 지도')
    ].join('')
  },
  {
    id: 'simplify-first', sourcePage: 2, section: 'A', type: 'concept', concept: 'intro',
    eyebrow: 'INTRO',
    title: '오늘은 조금 단순하게 설명하겠습니다',
    body: [
      /* 물 예시는 ‘단순화란 무엇인가’를 여는 질문이다. 한 줄로 흘리지 않고 자리를 준다 */
      simplifyExample('단순화의 예', '물은 100℃ 에서 끓는다', '“항상?”'),
      /* 같은 역을 두 번 그려 ‘무엇을 버렸는가’를 보이게 한다 */
      mapCompare(
        { tag: '실제 지도', title: '있는 그대로', note: '모든 것이 정확하다 · 그래서 복잡하다' },
        { tag: '지하철 노선도', title: '단순하게', note: '필요한 연결만 남긴다 · 그래도 목적지에는 도착한다' }
      ),
      conclusion('먼저, 이해하는 데 필요한 만큼 단순하게 보겠습니다.')
    ].join('')
  },

  /* ===== Section B. 장부에 대한 믿음 ===== */
  {
    id: 'ledger-trust', sourcePage: 3, section: 'B', type: 'question', concept: 'intro',
    eyebrow: 'QUESTION',
    title: '장부에 대한 믿음은 어디에서 오는가?',
    kicker: '왜 은행 장부의 100만원은 믿을까?',
    body: [
      duo(
        { tag: '은행 장부', title: '잔액', lines: ['1,000,000 원'], tone: 'primary' },
        { tag: '내 노트',   title: '잔액', lines: ['2,000,000 원'], tone: 'warn' },
        '?',
        'ledger'
      ),
      key('왜 왼쪽은 믿고 오른쪽은 믿지 않을까?'),
      /* 이 화면의 결론이다. 작은 note 로 두지 않는다 */
      conclusion('중앙화된 장부 = 공식 장부를 관리하고 최종 판단하는 주체가 있다')
    ].join('')
  },
  {
    id: 'no-central-authority', sourcePage: 4, section: 'B', type: 'concept', concept: 'intro',
    eyebrow: 'ROADMAP',
    title: '“이게 공식 장부입니다”라고 말할 수 있는 신뢰있는 존재가 없다면?',
    body: [
      lead('크게 세 가지 문제가 생깁니다'),
      /* 기술 다섯 개를 동급으로 늘어놓지 않는다. 각 기술이 어떤 문제에 답하는지로 묶는다.
         세 묶음 자체가 구조를 설명하므로 아래에 요약 문장을 더 붙이지 않는다 */
      numberedCards([
        { num: 1, question: '기록이 바뀌었는지 어떻게 알까?',                          answer: 'Hash' },
        { num: 2, question: '수많은 기록을 어떻게 하나의 역사로 남길까?',               answer: 'Block + Chain' },
        { num: 3, question: '여러 참여자가 서로 다른 기록을 가지고 있다면 무엇을 인정할까?', answer: 'Distributed Ledger + Consensus' }
      ], 'row')
    ].join('')
  },

  /* ===== Section C. Hash → Block → Chain ===== */
  {
    id: 'hash-question', sourcePage: 5, section: 'C', type: 'experience-entry', concept: 'hash',
    eyebrow: 'HASH',
    title: 'Hash — 기록의 지문',
    kicker: '첫 번째 실습 · 스마트폰으로 QR을 스캔해 직접 해시를 계산해 보세요',
    body: [
      `<div class="hash-rows">
        <p class="hash-row"><span class="hash-in">철수가 영희에게 <strong>10000</strong>원을 보냄</span><span class="hash-op">HASH →</span><span class="hash-out">?</span></p>
        <p class="hash-row"><span class="hash-in">철수가 영희에게 <strong>10001</strong>원을 보냄</span><span class="hash-op">HASH →</span><span class="hash-out">?</span></p>
      </div>`,
      key('숫자 하나만 바꾸면?'),
      lead('Hash = 데이터의 디지털 지문'),
      /* 오늘 QR 은 여기 한 번뿐이다. 이후 체험은 이 페이지에서 학생이 직접 고른다 */
      /* 화면에는 한 줄만 둔다. 나머지 안내는 Presenter 대본에 있다 */
      studentQr('QR 은 지금 한 번만', ['오늘 사용할 체험을 한 곳에서 자유롭게 이용할 수 있습니다.'])
    ].join(''),
    note: 'Hash는 암호화(숨기기)가 아니라 변경을 쉽게 확인하기 위한 도구',
    experience: { kind: 'hash', returnTo: 'hash-meaning', label: 'Hash 직접 체험하기' }
  },
  {
    /* 신규 — Hash 체험에서 본 것을 회수하는 화면. 체험이 보여준 성질을 강의 본편이 받는다.
       ④ 한 방향성은 여기서 끝내지 않고 PoW(pow-interpret)에서 다시 꺼낸다 */
    id: 'hash-meaning', section: 'C', type: 'concept', concept: 'hash',
    eyebrow: 'HASH',
    title: '방금 Hash에서 무엇을 본 걸까?',
    bridge: { tag: '방금 한 일', text: '입력을 바꿔 가며 Hash 를 직접 계산해 봤습니다. 거기서 성질 네 가지가 보입니다.' },
    body: [
      observations([
        { head: '어떤 길이의 입력도 → 정해진 길이', note: 'SHA-256 은 결과를 256bit 로 만든다' },
        { head: '같은 입력 → 같은 Hash',            note: '다시 계산해서 비교할 수 있다' },
        { head: '조금만 달라져도 → 크게 다른 Hash',  note: '작은 변경을 알아차리기 쉽다' },
        { head: '입력 → Hash &nbsp;/&nbsp; Hash → 입력?', note: '앞으로 계산은 쉽지만, 결과에서 원래 입력을 거꾸로 찾기는 현실적으로 어렵다' }
      ]),
      /* 이 강의 전체를 관통하는 구분이다. ‘진짜인가’와 ‘바뀌었는가’를 섞지 않는다 */
      conclusion('Hash 는 기록이 ‘진짜인지’를 알려주지는 않는다. 대신 기록이 ‘바뀌었는지’를 확인하게 해준다.'),
      nextHint('이 한 방향성은 조금 뒤 PoW 에서 다시 사용합니다.')
    ].join('')
  },
  {
    id: 'block', sourcePage: 6, section: 'C', type: 'experience-entry', concept: 'block',
    eyebrow: 'BLOCK',
    /* 이 화면은 Why 가 아니라 What 이다. Block 을 깊게 논증하지 않고
       Hash 체험을 여러 기록의 묶음으로 넓히는 데서 멈춘다. Why 는 다음 Chain 화면이 맡는다 */
    title: 'Block이란 무엇일까?',
    /* Hash 체험 직후 복귀 화면 */
    bridge: { tag: '방금 한 일', text: '하나의 입력에 Hash 를 만들었습니다. 이번에는 여러 기록을 하나의 묶음으로 다뤄봅니다.' },
    body: [
      /* 카드 2개 비교가 아니라 거래가 Block 안으로 ‘들어가는’ 구조로 보여준다 */
      gather({
        looseTag: '흩어진 거래',
        items: ['A → B &nbsp; 10만원', 'C → D &nbsp; 5만원', 'E → F &nbsp; 20만원', 'G → H &nbsp; 3만원'],
        actionLabel: '묶기 →',
        blockName: 'BLOCK',
        blockHash: 'Hash: 8F3A…'
      }),
      conclusion('여러 기록을 하나의 단위로 묶고, 그 묶음 전체에 하나의 Hash 를 만든다'),
      joinedHint('궁금하신 분은 <strong>BLOCK</strong> 을 눌러 같이 보셔도 됩니다.')
    ].join(''),
    experience: { kind: 'block', returnTo: 'chain', label: 'Block 직접 체험하기' }
  },
  {
    id: 'chain', sourcePage: 7, section: 'C', type: 'concept', concept: 'chain',
    eyebrow: 'CHAIN',
    title: '왜 Chain 일까?',
    /* Block 체험 직후 복귀 화면 */
    bridge: { tag: '방금 한 일', text: '여러 거래를 하나의 Block으로 묶었습니다. 이제 Block과 Block을 연결해 봅니다.' },
    body: [
      chainDiagram([
        { name: 'BLOCK 1', txs: ['A → B : 10만원', 'C → D : 5만원'], hash: 'A72F…' },
        { name: 'BLOCK 2', prev: 'A72F…', txs: ['E → F : 20만원'],   hash: '93B1…' },
        { name: 'BLOCK 3', prev: '93B1…', txs: ['G → H : 3만원'],    hash: 'E04C…' }
      ], { size: 'lg' }),
      conclusion('각 Block 이 이전 Block 의 Hash 를 기억한다 → Block 들이 순서 있는 기록의 역사가 된다')
    ].join(''),
    note: '다음 Block이 이전 Block의 Hash를 기억한다'
  },
  {
    id: 'tamper', sourcePage: 8, section: 'C', type: 'experience-entry', concept: 'chain',
    eyebrow: 'CHAIN',
    title: '하나를 바꾸면?',
    body: [
      chainDiagram([
        {
          name: 'BLOCK 1',
          txs: ['<s>A → B : 10만원</s>'],
          altTx: 'A → B : <strong>100만원</strong>',
          hash: '<s>A72F…</s>',
          altHash: 'C819…',
          state: 'broken'
        },
        { name: 'BLOCK 2', prev: 'A72F…', txs: ['E → F : 20만원'], hash: '93B1…', badge: '✕ &nbsp;Mismatch<br />C819… ≠ A72F…', state: 'broken' },
        { name: 'BLOCK 3', prev: '93B1…', txs: ['G → H : 3만원'],  hash: 'E04C…' }
      ]),
      /* 거래 변경이 Hash 를 바꾸고, 그 Hash 가 다음 Block 과 어긋나는 순서를 드러낸다 */
      changeTrail([
        { text: '거래를 바꾼다',            value: '10만원 → 100만원',  tone: 'warn' },
        { text: 'Block 1 의 Hash 가 바뀐다', value: 'A72F… → C819…',    tone: 'warn' },
        { text: 'Block 2 의 Previous Hash 와 어긋난다', value: 'C819… ≠ A72F…', tone: 'bad' }
      ]),
      conclusion('바꿀 수 없는 것이 아니라, 바꾸면 연결이 깨진다'),
      joinedHint('궁금하신 분은 <strong>CHAIN</strong> 을 눌러 같이 보셔도 됩니다.')
    ].join(''),
    experience: { kind: 'chain', returnTo: 'centralized-chain', label: 'Chain 직접 체험하기' }
  },
  {
    id: 'centralized-chain', sourcePage: 9, section: 'C', type: 'question', concept: 'ledger',
    eyebrow: 'TRANSITION',
    title: '그런데 여기까지만이라면?',
    /* Chain 체험 직후 복귀 화면 */
    bridge: { tag: '방금 확인한 것', text: '기록을 바꾸면 연결이 깨집니다. 하지만 이것만으로 분산원장이 되는 것은 아닙니다.' },
    body: [
      chainDiagram([
        { name: 'BLOCK 1', hash: 'A72F…' },
        { name: 'BLOCK 2', hash: '93B1…' },
        { name: 'BLOCK 3', hash: 'E04C…' }
      ], { frame: '은행 서버', size: 'lg' }),
      bigQuestion('“이것도 은행 서버에서<br />만들 수 있지 않을까?”')
    ].join(''),
    note: '다시 질문: 누가 이 장부를 가지고, 누가 공식 기록을 결정하는가?'
  },

  /* ===== Section D. Distributed Ledger → Consensus ===== */
  {
    id: 'distributed-vs-servers', sourcePage: 10, section: 'D', type: 'concept', concept: 'ledger',
    eyebrow: 'DISTRIBUTED LEDGER',
    title: '서버가 여러 대면 분산원장일까?',
    body: [
      /* 평면 카드 비교 대신 두 조직 구조 자체를 나란히 보여준다 */
      orgCompare(
        treeOrg({
          tag: '분산된 서버',
          root: '은행',
          rootNote: '한 주체가 결정한다',
          children: [
            { name: '서울 서버', note: '같은 장부' },
            { name: '부산 서버', note: '같은 장부' },
            { name: '백업 서버', note: '같은 장부' }
          ],
          foot: '관리자 = 은행'
        }),
        meshOrg({
          tag: '분산원장',
          nodes: ['기관 A', '기관 B', '기관 C', '기관 D'],
          foot: '공통 규칙으로 보유·검증·인정'
        }),
        '≠'
      ),
      conclusion('서버가 어디에 있는가 &nbsp;≠&nbsp; 누가 장부를 결정하는가')
    ].join('')
  },
  {
    id: 'consensus-question', sourcePage: 11, section: 'D', type: 'question', concept: 'consensus',
    eyebrow: 'CONSENSUS',
    title: '장부가 서로 다르면?',
    body: [
      duo(
        { tag: 'A의 장부', title: '철수 → 영희', lines: ['1만원'], tone: 'neutral' },
        { tag: 'B의 장부', title: '철수 → 영희', lines: ['2만원'], tone: 'warn' },
        '누가 맞을까?',
        'ledger'
      ),
      conclusion('Consensus')
    ].join(''),
    note: '한 참여자가 단독으로 정답을 선언하지 않는다면, 공통 규칙이 필요하다'
  },
  {
    id: 'consensus-methods', sourcePage: 12, section: 'D', type: 'concept', concept: 'consensus',
    eyebrow: 'CONSENSUS',
    title: 'Consensus 에는 여러 방법이 있습니다',
    body: [
      /* 병렬 카드 3개가 아니라 Consensus 아래로 뻗는 상하 관계로 둔다 */
      branchTree({
        root: 'Consensus',
        branches: [
          { owner: 'Bitcoin',      name: 'Proof of Work',  flag: '오늘 체험할 것 →', accent: true },
          { owner: 'Ethereum',     name: 'Proof of Stake' },
          { owner: '그 밖의 방식', name: '…' }
        ]
      }),
      conclusion('오늘 체험할 것은 Bitcoin 의 Proof of Work 입니다'),
      /* PoW 체험(L14)으로 넘어가는 질문. ‘어려운 수학문제’라는 말에서 출발한다 */
      sub('비트코인 채굴을 설명할 때 “컴퓨터가 어려운 수학문제를 푼다”고 많이 이야기합니다.'),
      bigQuestion('대체 무슨 문제를 푼다는 걸까요?')
    ].join('')
  },

  /* ===== Section E. Proof of Work ===== */
  {
    id: 'pow-challenge', sourcePage: 13, section: 'E', type: 'experience-entry', concept: 'pow',
    eyebrow: 'PROOF OF WORK',
    title: '‘00’ 을 먼저 찾아라',
    body: [
      `<div class="target-line"><span class="target-badge">00</span><span class="target-desc">으로 시작하는 Hash</span></div>`,
      `<ul class="candidate-list"><li>Blockchain 1</li><li>Blockchain 2</li><li>Blockchain 3</li><li>…</li></ul>`,
      key('Hash 앞 두 자리가 00 인 숫자를 먼저 찾으세요.'),
      /* 오늘 유일하게 다 같이 하는 체험이다. QR 은 다시 띄우지 않는다 */
      joinedHint('아까 접속해둔 화면에서 <strong>PoW</strong> 를 눌러주세요. 이번에는 다 같이 해보겠습니다.')
    ].join(''),
    note: '먼저 찾은 사람은 손을 들어 주세요 · “그 느낌을 직접 한번 확인해보겠습니다.”',
    experience: { kind: 'pow', returnTo: 'pow-interpret', label: 'PoW 직접 체험하기' }
  },
  {
    id: 'pow-interpret', sourcePage: 14, section: 'E', type: 'concept', concept: 'pow',
    eyebrow: 'PROOF OF WORK',
    title: '방금 ‘어려운 수학문제’를 풀었을까?',
    kicker: '채굴 = 어려운 수학문제를 푼다?',
    /* PoW 체험 직후 복귀 화면. 방금 한 조작을 한 줄로 회수한다.
       반복 루프 도식은 다음 화면(L16)이 맡는다. 두 화면이 같은 그림을 두 번 그리지 않는다. */
    bridge: { tag: '방금 한 일', text: '숫자 변경 → Hash 계산 → 조건 확인 → 실패하면 다시. 이것을 반복했습니다.' },
    body: [
      conclusion('어려운 방정식을 푼 것이 아니라, 조건을 만족하는 값이 나올 때까지 반복해서 계산한 것이다'),
      duo(
        { tag: 'A', title: '초당 10회',        lines: ['1초에 시도하는 Hash 계산 횟수'], tone: 'neutral' },
        { tag: 'B', title: '초당 1,000,000회', lines: ['1초에 시도하는 Hash 계산 횟수'], tone: 'primary' },
        'vs'
      ),
      /* 이 화면은 답하지 않고 질문으로 끝낸다. 답은 다음 화면이다 */
      bigQuestion('누가 먼저 찾을 가능성이 높을까?')
    ].join('')
  },
  {
    id: 'pow-repeat', sourcePage: 14, section: 'E', type: 'concept', concept: 'pow',
    eyebrow: 'PROOF OF WORK',
    title: '조건을 만족할 때까지 반복해서 시도한다',
    body: [
      /* 앞 화면이 던진 질문을 그대로 받아 답한다 */
      recall('앞 화면의 질문', 'A 초당 10회 &nbsp;·&nbsp; B 초당 1,000,000회 — 누가 먼저 찾을 가능성이 높을까?'),
      loopFlow({
        steps: ['숫자 변경', 'Hash 계산'],
        decision: { text: '00인가?', desc: 'Hash 앞 두 자리가 00 으로 시작하는가' },
        noLabel: '아니오 · 숫자를 바꿔 다시',
        yes: '성공'
      }),
      sub('원하는 Hash 를 역으로 계산하는 것이 아니라, 많은 후보를 반복해서 시도한다'),
      conclusion('컴퓨팅 파워는 어려운 공식을 푸는 힘이 아니라, 같은 계산을 더 많이 반복하는 능력이다'),
      /* 방금 교실에서 일어난 일(한 사람이 찾고 → 모두가 같은 값을 넣어 확인)을 두 칸으로만 회수한다.
         이 대비가 다음 화면(먼저 찾으면 무엇을 하나?)으로 넘어가는 발판이 된다 */
      miniContrast({ k: '찾기', v: '많은 시도' }, { k: '검증', v: '한 번 계산' })
    ].join(''),
    note: '실제 Bitcoin에서는 ‘00’의 개수가 아니라 Hash가 Target보다 작은지를 판단'
  },
  {
    id: 'pow-proposal', sourcePage: 15, section: 'E', type: 'concept', concept: 'pow',
    eyebrow: 'PROOF OF WORK',
    title: '그래서 먼저 찾으면 무엇을 하나?',
    kicker: '“00 을 찾았습니다. 그래서요?”',
    body: [
      nodes([
        { name: 'A', hash: 'a1c7…', state: '…계산 중' },
        { name: 'B', hash: '',      state: '성공!', tone: 'ok' },
        { name: 'C', hash: 'f09e…', state: '…계산 중' },
        { name: 'D', hash: '7b22…', state: '…계산 중' }
      ]),
      chainDiagram([
        { name: 'NEW BLOCK', prev: 'E04C…', hash: '00A7…', state: 'new' }
      ]),
      key('“이 Block을 다음 Block으로 제안합니다.”')
    ].join(''),
    note: 'PoW → 다음 Block을 ‘제안’할 기회와 연결'
  },
  {
    id: 'pow-verification', sourcePage: 16, section: 'E', type: 'concept', concept: 'pow',
    eyebrow: 'PROOF OF WORK',
    title: '제안했다고 끝이 아니다',
    body: [
      /* 후보 Block → 다른 노드의 검사 → 결과 를 하나의 세로 인과로 잇는다 */
      causalFlow([
        {
          tag: '제안된 Block',
          tone: 'in',
          html: chainDiagram([
            { name: 'B가 제안한 BLOCK', prev: 'E04C…', hash: '00A7…', state: 'new' }
          ])
        },
        {
          tag: '다른 노드가 무엇을 보는가',
          tone: 'check',
          html: nodes([
            { name: 'A', state: '✓', tone: 'ok' },
            { name: 'C', state: '✓', tone: 'ok' },
            { name: 'D', state: '✓', tone: 'ok' }
          ]) + checkList([
            '거래가 규칙에 맞는가?',
            'Previous Hash가 맞는가?',
            'PoW 조건을 만족했는가?'
          ])
        },
        { tag: '결과', tone: 'out', html: conclusion('다른 노드가 공통 규칙으로 검증한다') }
      ]),
      nextHint('검증을 통과하면 무엇이 달라질까?')
    ].join('')
  },
  {
    id: 'pow-ledger-commit', sourcePage: 16, section: 'E', type: 'concept', concept: 'pow',
    eyebrow: 'PROOF OF WORK',
    title: '제안 &nbsp;≠&nbsp; 인정',
    body: [
      /* L17 의 후보 Block 과 검증 결과를 이어받는다 */
      recall('앞 화면', 'B가 제안한 Block <strong>00A7…</strong> → A · C · D 가 공통 규칙으로 검증 ✓'),
      /* 같은 Block 이 각자의 장부에 똑같이 들어간다는 것을 그림으로 보여준다 */
      ledgerCopies(['A', 'B', 'C', 'D'], 'Block 00A7…'),
      flow([
        { text: '제안' },
        { text: '검증', desc: '공통 규칙으로 검증 · A B C D' },
        { text: '장부 반영', desc: '각자의 장부에 동일한 Block 추가', tone: 'ok' }
      ]),
      conclusion('먼저 찾았다고 마음대로 장부를 쓸 수 없다')
    ].join('')
  },

  {
    /* 신규 — tamper 에서 남겨둔 질문(“뒤를 다시 계산하면 되지 않나?”)에 이제 답한다.
       PoW 하나로 조작이 불가능해진다고 말하지 않는다. 51% 같은 심화로도 넓히지 않는다 */
    id: 'pow-chain-security', section: 'E', type: 'concept', concept: 'pow',
    eyebrow: 'PROOF OF WORK',
    title: '그렇다면 과거 Block 을 바꾸려면?',
    body: [
      /* L11 tamper 에서 일부러 남겨둔 질문을 여기서 받는다 */
      recall('Chain 에서 남겨둔 질문', '연결이 깨졌다면, 뒤 Block 도 전부 다시 계산하면 되지 않을까?'),
      rewriteRace({
        attack: {
          kind: 'attack', tag: '과거를 바꾸려는 쪽',
          blocks: [
            { name: 'Block 1', note: '거래를 바꾼다', tone: 'changed' },
            { name: 'Block 2', note: 'PoW 다시',      tone: 'redo' },
            { name: 'Block 3', note: 'PoW 다시',      tone: 'redo' },
            { name: 'Block 4', note: 'PoW 다시',      tone: 'redo' }
          ]
        },
        honest: {
          kind: 'honest', tag: '그 사이 정상 Network',
          blocks: [
            { name: 'Block 4', note: '여기까지 같다' },
            { name: 'Block 5', note: '새로 쌓인다', tone: 'new' },
            { name: 'Block 6', note: '새로 쌓인다', tone: 'new' },
            { name: '…',       note: '계속 앞으로', tone: 'more' }
          ]
        }
      }),
      conclusion('과거를 바꾸려면 그 이후의 작업도 다시 해야 한다. 그 사이 정상 Chain 은 계속 앞으로 나아간다.'),
      sub('Chain 이라는 모양 자체가 조작을 막는 것이 아니라, Hash 로 이어진 역사에 Consensus 와 PoW 가 결합되면서 과거를 다시 쓰는 일이 어려워진다.')
    ].join('')
  },

  /* ===== Section F. 첫 번째 노선 회수 · 환승 ===== */
  {
    id: 'ledger-line-recap', sourcePage: 17, section: 'F', type: 'summary',
    concept: ['hash', 'block', 'chain', 'ledger', 'consensus', 'pow'],
    eyebrow: 'SUMMARY',
    title: '장부에 대한 믿음은 어디에서 올까?',
    body: [
      duo(
        { tag: '중앙화된 장부', title: '관리주체가 공식 장부를 결정', lines: [], tone: 'neutral' },
        { tag: '분산원장',     title: '공통 규칙에 따라 보유·검증·합의', lines: [], tone: 'primary' },
        '↔'
      ),
      /* 여섯 개념을 독립 카드가 아니라 하나의 노선으로 잇고 역할을 함께 둔다 */
      /* 동급으로 줄 세우지 않는다. 역할이 서로 다르다는 것이 이 화면의 요점이다 */
      routeWithRoles([
        { name: 'Hash',               role: '기록의 변경 확인' },
        { name: 'Block',              role: '여러 기록을 다루는 단위' },
        { name: 'Chain',              role: '순서 있는 기록의 역사' },
        { name: 'Distributed Ledger', role: '여러 참여자가 보유·검증' },
        { name: 'Consensus',          role: '어떤 기록과 순서를 인정할 것인가' },
        { name: 'PoW',                role: 'Bitcoin 에서 작업을 요구하는 방식' }
      ]),
      conclusion('각각 역할은 다르지만, 함께 작동하며 분산된 장부의 역사를 이어간다.')
    ].join('')
  },
  {
    /* PDF p18 — Bitcoin 중심의 ‘공유된 장부’에서 ‘공유된 State’로 시야를 넓히는 환승 */
    id: 'ethereum-transition', sourcePage: 18, section: 'F', type: 'concept', line: 'transfer',
    eyebrow: 'TRANSFER',
    title: '이 장부에는 송금 기록만 적어야 할까?',
    body: [
      key('“이 장부에는 기록만 적어야 할까?”'),
      duo(
        { tag: '지금까지의 장부', title: 'A → B : 1만원', lines: [], tone: 'neutral' },
        {
          tag: '“기록 말고 규칙도 넣을 수 있다면?”',
          html: ruleBlock({
            ifLines: ['결제금액 ≥ 1,000원', '재고 > 0'],
            thenLines: ['재고 -1', '판매량 +1']
          }),
          tone: 'primary'
        },
        '→'
      ),
      transferMark('LINE 1 · 공유된 장부 (Shared Ledger)', 'LINE 2 · 공유된 State (Shared State)'),
      conclusion('블록체인은 기록을 저장하는 것보다 더 많은 일을 할 수도 있다')
    ].join('')
  },

  /* ===== Section G. Ethereum · World Computer ===== */
  {
    /* PDF p19 */
    id: 'state-model', sourcePage: 19, section: 'G', type: 'concept', line: 2, concept: 'state',
    eyebrow: 'STATE',
    title: '컴퓨터가 하는 일을 아주 단순하게 보면',
    body: [
      stateFlow({
        current: {
          tag: 'CURRENT STATE',
          rows: [{ k: '가격', v: '1,000원' }, { k: '남은 티켓', v: '2장' }, { k: '판매량', v: '0장' }]
        },
        input: 'buy(1000)',
        program: ['금액 ≥ 가격 ?', '남은 티켓 > 0 ?'],
        next: {
          tag: 'NEW STATE',
          tone: 'ok',
          rows: [{ k: '가격', v: '1,000원' }, { k: '남은 티켓', v: '1장' }, { k: '판매량', v: '1장' }]
        }
      }),
      conclusion('현재 State + Input &nbsp;→&nbsp; Program &nbsp;→&nbsp; 새로운 State')
    ].join(''),
    note: 'State = 지금 시스템이 기억하고 있는 현재 상태'
  },
  {
    /* PDF p20 — Ethereum 파트의 메인 체험. 설명하기 전에 먼저 실행한다 */
    id: 'state-experience', sourcePage: 20, section: 'G', type: 'experience-entry', line: 2, concept: 'program',
    eyebrow: 'EXPERIENCE',
    title: '실습 ③ &nbsp;디지털 티켓 판매기',
    body: [
      ipsPanels({
        input: `
          <p class="ips-choice">결제금액 선택 &nbsp;<strong>500원</strong> / <strong>1,000원</strong></p>
          <p class="ips-call">buy(1000)</p>`,
        program: ruleBlock({
          ifLines: ['결제금액 ≥ 가격 ?', '남은 티켓 > 0 ?'],
          thenLines: ['남은 티켓 -1', '판매량 +1', '티켓 발급']
        }),
        state: stateBox({
          tag: '',
          rows: [{ k: '가격', v: '1,000원' }, { k: '남은 티켓', v: '2장' }, { k: '판매량', v: '0장' }]
        })
      }),
      runOrder('직접 할 순서', ['buy(500)', 'buy(1000)', 'buy(1000)', 'buy(1000)']),
      joinedHint('원하시는 분은 <strong>STATE</strong> 를 눌러 같이 해보셔도 됩니다.')
    ].join(''),
    note: '“지금 본 State + Input → Program → New State 구조를 실제로 한번 실행해보겠습니다.”',
    experience: { module: 'world-computer', returnTo: 'state-interpret', label: '디지털 티켓 판매기 직접 실행해보기' }
  },
  {
    /* PDF p21 — 체험 직후 복귀 화면. 단순 Before/After 가 아니라 실행 과정을 해석한다 */
    id: 'state-interpret', sourcePage: 21, section: 'G', type: 'concept', line: 2, concept: 'transition',
    eyebrow: 'STATE TRANSITION',
    title: '방금 무엇이 실행되었을까?',
    bridge: {
      tag: '방금 한 일',
      text: '단순히 기록 한 줄만 추가한 것이 아니라, 프로그램을 실행했고 그 결과 State가 바뀌었습니다.'
    },
    body: [
      causalFlow([
        { tag: 'INPUT', tone: 'in', html: `<p class="ips-call">buy(1000)</p>` },
        { tag: 'PROGRAM', tone: 'check', html: checkList(['가격 조건 확인', '재고 조건 확인'], { done: true }) },
        {
          tag: 'STATE TRANSITION',
          tone: 'out',
          html: `<p class="transition-line">남은 티켓 <strong>2 → 1</strong><br />판매량 <strong>0 → 1</strong></p>`
        }
      ], { row: true }),
      runTable('4번의 실행 결과', [
        { call: 'buy(500)',  why: '금액 부족',   result: 'State 변화 없음',        ok: false },
        { call: 'buy(1000)', why: '조건 만족',   result: '재고 2→1 · 판매량 0→1', ok: true },
        { call: 'buy(1000)', why: '조건 만족',   result: '재고 1→0 · 판매량 1→2', ok: true },
        { call: 'buy(1000)', why: '재고 없음',   result: 'State 변화 없음',        ok: false }
      ]),
      conclusion('Program이 현재 State를 읽고, 실행 결과에 따라 State를 바꾼다')
    ].join(''),
    note: '같은 buy(1000)인데 결과가 다르다 → 현재 State가 다르기 때문'
  },
  {
    /* PDF p22 — Consensus 가 State 값을 직접 투표로 정하는 것처럼 보이지 않게 한다 */
    id: 'multi-node-execution', sourcePage: 22, section: 'G', type: 'concept', line: 2, concept: 'verify',
    eyebrow: 'NODES',
    title: '한 컴퓨터에서 여러 노드로',
    body: [
      causalFlow([
        {
          tag: '① Consensus',
          tone: 'in',
          html: `<p class="node-note">어떤 Block 을 이어갈지 합의<br />합의된 Block 안에는 실행할 Transaction 과 그 순서가 들어 있다</p>`
        },
        {
          tag: '② Transaction 순서',
          tone: 'in',
          html: `<ol class="txlist"><li>buy(1000)</li><li>…</li><li>…</li></ol>
                 <p class="node-note">실행 노드는 Block 에 정해진 순서대로 실행</p>`
        },
        {
          tag: '③ 같은 실행 규칙으로 실행·검증',
          tone: 'check',
          html: nodes([
            { name: 'A', state: '✓', tone: 'ok' },
            { name: 'B', state: '✓', tone: 'ok' },
            { name: 'C', state: '✓', tone: 'ok' },
            { name: 'D', state: '✓', tone: 'ok' }
          ]) + `<p class="transition-line">남은 티켓 / 판매량<br /><strong>2 / 0 → 1 / 1</strong></p>
                <p class="node-note">각 Node 가 같은 실행 규칙으로 Transaction 을 실행하고 State Transition 을 검증</p>`
        },
        {
          tag: '④ Ethereum State',
          tone: 'out',
          html: stateBox({ tag: 'SHARED STATE', tone: 'ok', rows: [{ k: '남은 티켓', v: '1' }, { k: '판매량', v: '1' }] })
                + `<p class="node-note">같은 유효한 Chain 을 따르는 노드는 같은 State 를 이어간다</p>`
        }
      ], { row: true }),
      /* EVM 이라는 이름은 L29 에서 처음 나온다. 여기서는 ‘같은 실행 규칙’ 까지만 말한다 */
      conclusion('합의된 Block·Transaction 순서 + 공통 실행 규칙 &nbsp;→&nbsp; 같은 State Transition &nbsp;→&nbsp; 같은 Ethereum State')
    ].join('')
  },
  {
    /* PDF p23 — World Computer 를 먼저 정의하지 않고 체험 결과에서 회수한다 */
    id: 'world-computer', sourcePage: 23, section: 'G', type: 'concept', line: 2, concept: 'world',
    eyebrow: 'WORLD COMPUTER',
    title: '그래서 World Computer',
    body: [
      flow([
        { text: 'Program' },
        { text: 'Transaction / Input' },
        { text: 'Execution' },
        { text: 'State → New State' },
        { text: 'Many Nodes Verify', tone: 'ok' }
      ]),
      `<p class="brandline"><span>Ethereum</span><strong>World Computer</strong></p>`,
      conclusion('프로그램과 상태를 여러 참여자가 공통된 규칙으로 검증하며 공유할 수 있는 ‘프로그래밍 가능한 분산 상태 시스템’'),
      sub('“전 세계 컴퓨터가 하나의 거대한 CPU처럼 병렬 계산한다”는 뜻은 아니다')
    ].join('')
  },
  {
    /* PDF p25 — 새 개념을 정의하는 것이 아니라 방금 실행한 그 프로그램에 이름을 붙인다 */
    id: 'smart-contract-name', sourcePage: 25, section: 'G', type: 'concept', line: 2, concept: 'contract',
    eyebrow: 'SMART CONTRACT',
    title: '방금 본 것이 Smart Contract 입니다',
    body: [
      ruleBlock({
        tag: '체험에서 실행한 프로그램',
        ifLines: ['결제금액 ≥ 가격', '남은 티켓 > 0'],
        thenLines: ['남은 티켓 -1', '판매량 +1']
      }),
      /* 설명을 더하는 것이 아니라 이름을 붙이는 과정을 그대로 보여준다 */
      flow([
        { text: '아까 실행했던 티켓 판매 프로그램' },
        { text: '이 프로그램에 이름을 붙이면' },
        { text: 'Smart Contract', tone: 'ok' }
      ]),
      conclusion('Smart Contract = Ethereum 위에서 실행되는 프로그램')
    ].join(''),
    note: '새로운 개념을 하나 더 배우는 것이 아니라, 아까부터 직접 실행해본 이 프로그램에 이름을 붙이는 것'
  },
  {
    /* PDF p26 — 학생이 본 티켓 구매 화면에서 출발한다 */
    id: 'dapp-reveal', sourcePage: 26, section: 'G', type: 'concept', line: 2, concept: 'dapp',
    eyebrow: 'DAPP',
    title: '그렇다면 DApp 은?',
    body: [
      duo(
        {
          tag: '학생이 본 화면',
          html: `
            <div class="mockapp">
              <p class="mockapp-title">디지털 티켓 판매기</p>
              <p class="mockapp-field">구매금액 입력 <strong>1000</strong></p>
              <p class="mockapp-button">BUY</p>
              <p class="mockapp-state">남은 티켓 2장</p>
            </div>`,
          tone: 'neutral'
        },
        {
          tag: '그 뒤의 구조',
          html: `<div class="stack-sm">${stack([
            { title: '사용자', desc: '화면을 보고 값을 입력한다', tone: 'primary' },
            { title: 'DApp', desc: '입력창 · 버튼 · 결과 표시' },
            { title: 'Smart Contract', desc: '실행할 Program' },
            { title: 'Ethereum', desc: 'Program 이 실행되고 State 가 바뀌는 곳' }
          ])}</div>`,
          tone: 'primary'
        },
        '↓'
      ),
      bullets([
        'DApp = 사용자가 Smart Contract 등 블록체인 기능과 상호작용하도록 만든 애플리케이션',
        '모든 로직이 Smart Contract 안에만 있어야 하는 것은 아님'
      ]),
      conclusion('내가 누른 화면은 DApp이고, 뒤에서 Smart Contract가 실행될 수 있다')
    ].join('')
  },
  {
    /* PDF p24 자리 — 그러나 EVM 을 설명하는 화면이 아니라 오늘 강의의 경계선을 긋는 화면이다.
       Opcode / Stack / PUSH·ADD 예시는 강의 범위 밖이라 전부 뺐다 */
    id: 'evm-boundary', sourcePage: 24, section: 'G', type: 'concept', line: 2, concept: 'evm',
    eyebrow: 'EVM · ETHEREUM VIRTUAL MACHINE',
    title: '여기서 지도를 조금 더 확대하면…',
    body: [
      /* 강의 처음의 ‘노선도를 만들겠습니다’를 여기서 회수한다 */
      recall('강의 처음', '“오늘은 실제 지도가 아니라 지하철 노선도를 만들겠습니다.”'),
      boundaryStack({
        layers: [
          { title: 'DApp',           desc: '사용자가 보는 화면' },
          { title: 'Smart Contract', desc: '실행되는 Program' },
          /* EVM 을 정의하지 않는다. 여기부터가 안쪽이라는 표시만 한다 */
          { title: 'EVM',            desc: 'Ethereum Virtual Machine · Smart Contract 실행과 관련된 Ethereum 의 더 안쪽 구조', tone: 'primary' }
        ],
        edgeLabel: '오늘 강의의 경계',
        beyond: '오늘 강의에서 다루지 않는 영역'
      }),
      conclusion('오늘은 여기까지만 보겠습니다.'),
      sub('여기부터는 ‘노선도’보다 역 내부 구조에 가까운 이야기입니다.')
    ].join('')
  },

  /* ===== Section H. 두 개의 노선도 ===== */
  {
    /* PDF p27 — 하나의 직선으로 보이면 안 된다. 두 Line 과 환승역 */
    id: 'two-lines-map', sourcePage: 27, section: 'H', type: 'summary', line: 'both',
    eyebrow: 'TWO LINES',
    title: '오늘 만든 두 개의 블록체인 노선도',
    body: [
      twoLines({
        line1: {
          question: '여러 참여자가 어떻게 믿을 수 있는 장부를 만들고 이어갈까?',
          stops: [
            { name: 'Hash',               role: '기록의 변경 확인' },
            { name: 'Block',              role: '여러 기록을 다루는 단위' },
            { name: 'Chain',              role: '순서 있는 기록의 역사' },
            { name: 'Distributed Ledger', role: '여러 참여자가 보유·검증' },
            { name: 'Consensus',          role: '유효한 기록과 순서 인정' },
            { name: 'PoW',                role: 'Bitcoin 예시 · 작업을 요구하는 방식' }
          ]
        },
        transfer: {
          title: '공유된 장부 → 공유된 State',
          note: '“기록을 공유하는 것에서, 현재 State 와 Program Execution 까지 시야를 넓혀보면?”',
          warn: '새 기술 세대로 ‘넘어가는’ 것이 아니다. Ethereum도 Block·Chain·Consensus를 쓴다.'
        },
        line2: {
          question: '그 공유된 시스템에서 Program까지 실행할 수 있다면? &nbsp;·&nbsp; Ethereum · World Computer',
          /* 오늘 강의에서 실제로 걸어온 순서 그대로 적는다.
             EVM 은 이 노선의 핵심 역이 아니라 마지막에 잠깐 들여다본 심화영역 입구다 */
          /* 역이 8개다. 역할 설명은 한 줄로 읽히도록 짧게 쓴다 */
          stops: [
            { name: 'State',            role: '지금 기억하는 상태' },
            { name: 'Input',            role: '실행을 요청하는 Input' },
            { name: 'Program',          role: '실행되는 규칙' },
            { name: 'State Transition', role: 'State 가 바뀌는 과정' },
            { name: '여러 Node',         role: '같은 규칙으로 검증' },
            { name: 'World Computer',   role: '공유되는 상태 시스템' },
            { name: 'Smart Contract',   role: 'Program 의 이름' },
            { name: 'DApp',             role: '사용자 화면' }
          ]
        }
      })
    ].join(''),
    note: '하나의 직선이 아니라, 서로 다른 질문에 답하는 두 개의 연결된 노선 · EVM 은 방금 잠깐 들여다본 심화영역 입구'
  },
  {
    /* PDF p28 */
    id: 'blockchain-close', sourcePage: 28, section: 'H', type: 'summary', line: 'both',
    eyebrow: 'CLOSING',
    title: '오늘 만든 것은 블록체인의 ‘지하철 노선도’입니다',
    body: [
      lead('중요한 것은 기술의 순서를 외우는 것이 아니라, 각각이 어떤 질문에 답하기 위해 등장했는지를 이해하는 것입니다.'),
      closingMessage(
        ['Bitcoin', 'Ethereum', 'Stablecoin', 'NFT', 'STO', 'RWA', 'DeFi', 'CBDC', 'Web3', '…'],
        '“이건 어느 노선의 어떤 질문에 답하는 이야기일까?”'
      ),
      /* 여기서 블록체인 강의는 한 번 완전히 끝난다. 다음 화면부터는 에필로그다 */
      conclusion('여기까지가 오늘 준비한 블록체인 이야기입니다.')
    ].join('')
  },

  /* ===== Section I. 에필로그 — 배우고, 해보고, 다시 배우기 ===== */
  {
    /* 신규 — 블록체인 강의는 앞 화면에서 한 번 끝났다. 여기서부터는 에필로그다 */
    id: 'learning-to-building', section: 'I', type: 'concept', line: 'epilogue',
    eyebrow: 'FROM LEARNING TO BUILDING',
    title: 'From Learning to Building',
    kicker: '배우는 것과 해보는 것 사이',
    body: [
      toolThumbs('오늘 사용한 체험도구', [
        { name: 'Hash',  desc: '지문 계산' },
        { name: 'Block', desc: '기록 묶기' },
        { name: 'Chain', desc: '앞뒤 연결' },
        { name: 'PoW',   desc: '00 찾기' },
        { name: 'State', desc: '티켓 판매기' }
      ]),
      cycleFlow(['배운다', '해본다', '막힌다', '다시 배운다'], '막히는 지점이 다음에 무엇을 배워야 하는지 알려준다'),
      conclusion('오늘 사용한 체험도구도 AI와 함께 만들었습니다'),
      sub('AI는 배우는 것과 해보는 것 사이를 훨씬 빠르게 오갈 수 있게 해주는 도구다.')
    ].join('')
  },
  {
    /* 신규 — L02 에서 보여준 그 화면을 강의 끝에서 다시 본다.
       강사용 [실제 Network 보기] 는 Presenter 쪽에서 붙인다. 화면에는 강사용 control 을 두지 않는다 */
    id: 'real-network', section: 'I', type: 'question', line: 'epilogue',
    eyebrow: 'REAL NETWORK',
    title: '처음보다 뭐가 좀 보이시나요?',
    bridge: { tag: '처음 화면', text: '강의를 시작할 때 보여드린 그 분산원장 화면입니다.' },
    body: [
      networkPreview({
        tag: '실제로 돌아가고 있는 분산원장',
        /* 이 화면에서만 실시간 Dashboard 를 끼울 수 있게 한다.
           L02 는 강의를 여는 화면이라 정적 재현 그대로 둔다 — 거기서까지 원장을 조회할
           이유가 없고, 시작하자마자 네트워크에 기대면 실패할 자리만 늘어난다. */
        live: true,
        /* 화면에 실제로 보이는 자리에만 이름을 붙인다.
           오늘 만든 두 노선의 단어가 그대로 하나씩 대응된다 */
        callouts: [
          { name: 'Block · 블록',     desc: 'BLOCK HEIGHT · 기록 단위가 계속 추가된다' },
          { name: 'Chain · 체인',     desc: 'parent 가 바로 앞 Block 의 Hash 를 가리킨다 · 순서 있는 역사가 이어진다' },
          { name: 'Consensus · 합의', desc: 'QBFT · Validator 들이 공통 규칙으로 다음 Block 을 인정한다' }
        ]
      }),
      conclusion('같은 화면인데, 이제 각각이 어떤 질문에 답하는 것인지 보입니다')
    ].join(''),
    /* Network Demo 연결 지점. 화면에는 강사용 버튼을 노출하지 않는다.
       Presenter 가 OPEN_NETWORK 를 보내면 url 로 나가고, RETURN_FROM_DEMO 면 returnTo 로 돌아온다.
       대본과 목표 시간은 presenter-notes.js 의 PRESENTER_MODES['network-demo'] 에 있다. */
    demo: { id: 'network-demo', label: '실제 Network 보기', url: 'https://dlt.mrdion.kim/lecture', returnTo: 'closing' }
  },
  {
    /* 신규 — 마지막 메시지. 요소를 더 넣지 않는다 */
    id: 'closing', section: 'I', type: 'title', line: 'epilogue',
    eyebrow: 'LAST MESSAGE',
    title: '배우고, 해보고,<br />다시 이해합니다.',
    body: [
      lead('그렇게 조금씩 더 정확해집니다.'),
      conclusion('지금은 그 과정을 AI와 함께 더 빠르게 오갈 수 있습니다.')
    ].join(''),
    closing: true
  }
];

/* 화면 번호는 순서에서 나온다. 중간에 화면을 끼워 넣어도 번호가 저절로 맞는다.
   stable id 는 번호와 무관하므로 체험 복귀·Presenter 연결은 흔들리지 않는다.
   화면에 적어 두던 number 를 손으로 고치다 어긋나는 일을 없애려고 여기서 한 번에 매긴다. */
SCREENS.forEach((screen, i) => {
  screen.number = `L${String(i + 1).padStart(2, '0')}`;
});

/* Section 범위도 화면에서 뽑는다. 손으로 적어두면 화면이 늘 때마다 어긋난다 */
SECTIONS.forEach(section => {
  const inSection = SCREENS.filter(s => s.section === section.id);
  section.from = inSection[0].number;
  section.to = inSection[inSection.length - 1].number;
});
