// 팝업 라이브러리: 브라우저 기본 alert / confirm 대신 사용
//   await Popup.alert({ title, message })
//   if (await Popup.confirm({ title, message, okText: '삭제', danger: true })) …
//   const { result, close } = Popup.custom({ title, content, buttons, bottomSheet })
// 회원 이름처럼 사용자가 입력한 값이 들어가므로 글자는 HTML이 아닌 텍스트로만 넣음
const BASE_Z = 100;
const stack = [];
let prevOverflow = '';
let prevPadding = '';

function lockScroll() {
  const { body, documentElement } = document;
  const scrollbar = window.innerWidth - documentElement.clientWidth;
  prevOverflow = body.style.overflow;
  prevPadding = body.style.paddingRight;
  body.style.overflow = 'hidden';
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
}

function unlockScroll() {
  document.body.style.overflow = prevOverflow;
  document.body.style.paddingRight = prevPadding;
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
};

const focusables = (root) =>
  [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
    (node) => !node.disabled,
  );

let nextId = 0;

// result: 누른 버튼의 value. 바깥 클릭·Esc·뒤로가기로 닫으면 'dismiss'
function mount({ title = '', message = '', content = null, buttons = [], dismissible = true, bottomSheet = false }) {
  const id = `popup-${(nextId += 1)}`;
  const opener = document.activeElement;
  const root = el('div', `popup${bottomSheet ? ' bottom-sheet' : ''}`);
  root.style.zIndex = BASE_Z + stack.length;
  const backdrop = el('div', 'popup-backdrop');
  const panel = el('div', 'popup-panel');
  panel.tabIndex = -1;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');

  if (title) {
    const head = el('h2', 'popup-title', title);
    head.id = `${id}-title`;
    panel.setAttribute('aria-labelledby', head.id);
    panel.append(head);
  }
  if (message || content) {
    const body = el('div', 'popup-body', message);
    body.id = `${id}-body`;
    panel.setAttribute(title ? 'aria-describedby' : 'aria-labelledby', body.id);
    if (content) body.append(content);
    panel.append(body);
  }

  let finish;
  const result = new Promise((resolve) => {
    finish = resolve;
  });
  let closed = false;
  const close = (value = 'dismiss') => {
    if (closed) return;
    closed = true;
    stack.splice(stack.indexOf(root), 1);
    document.removeEventListener('keydown', onKeydown, true);
    window.removeEventListener('popstate', onBack);
    if (!stack.length) unlockScroll();
    root.classList.remove('show');
    setTimeout(() => root.remove(), 200);
    if (opener?.isConnected) opener.focus?.({ preventScroll: true });
    finish(value);
  };

  if (buttons.length) {
    const foot = el('div', 'popup-footer');
    buttons.forEach(({ text, value, variant = '' }) => {
      const button = el('button', `popup-btn ${variant}`.trim(), text);
      button.type = 'button';
      button.addEventListener('click', () => close(value));
      foot.append(button);
    });
    panel.append(foot);
  }

  const isTop = () => stack.at(-1) === root;
  function onKeydown(e) {
    if (!isTop()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (dismissible) close();
    } else if (e.key === 'Tab') {
      // 포커스가 팝업 밖으로 나가지 않게
      const items = focusables(panel);
      const first = items[0] ?? panel;
      const last = items.at(-1) ?? panel;
      const outside = !panel.contains(document.activeElement) || document.activeElement === panel;
      if (e.shiftKey && (outside || document.activeElement === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    }
  }
  // 휴대폰 뒤로가기로 화면이 바뀌면 팝업도 닫음
  function onBack() {
    close();
  }

  backdrop.addEventListener('click', () => dismissible && close());
  document.addEventListener('keydown', onKeydown, true);
  window.addEventListener('popstate', onBack);

  if (!stack.length) lockScroll();
  stack.push(root);
  root.append(backdrop, panel);
  document.body.append(root);
  root.getBoundingClientRect(); // 시작 상태를 먼저 그려야 열리는 애니메이션이 보임
  root.classList.add('show');
  // 버튼이 아닌 팝업 자체에 포커스: 열자마자 버튼에 테두리가 보이지 않고, Tab을 누르면 첫 버튼부터
  panel.focus({ preventScroll: true });

  return { result, close };
}

const Popup = {
  // 확인 버튼 하나. 닫히면 끝나는 Promise
  alert: ({ okText = '확인', ...options }) =>
    mount({ ...options, buttons: [{ text: okText, value: 'ok' }] }).result.then(() => undefined),

  // 확인을 누르면 true, 취소하거나 그냥 닫으면 false.
  confirm: ({ okText = '확인', cancelText = '취소', danger = false, ...options }) =>
    mount({
      ...options,
      buttons: [
        { text: cancelText, value: 'cancel', variant: 'cancel' },
        { text: okText, value: 'ok', variant: danger ? 'danger' : '' },
      ],
    }).result.then((value) => value === 'ok'),

  // 직접 만든 내용(content: DOM 노드)과 버튼. { result, close } 를 돌려줌
  custom: mount,
};

export default Popup;
