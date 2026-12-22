/* =========================================================
 * src/ui/components/modal.js — 確認框 / 自訂內容彈窗
 * ---------------------------------------------------------
 * 樣式沿用 .modal-backdrop / .modal。支援 ESC 關閉、點背景關閉、
 * Promise 化的 confirm（回傳 true/false），以及帶表單內容的 open。
 * ========================================================= */

let activeModal = null;

function closeActive() {
  if (!activeModal) return;
  const { backdrop, resolve, onKey } = activeModal;
  document.removeEventListener('keydown', onKey);
  backdrop.classList.remove('show');
  setTimeout(() => { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); }, 180);
  activeModal = null;
  if (resolve) resolve(false);
}

/**
 * 開啟彈窗
 * @param {Object} options
 * @param {string} options.title
 * @param {string|Node} [options.body] 文字或 DOM 節點
 * @param {Array<{label:string,value?:string,variant?:string,primary?:boolean}>} [options.actions]
 * @param {Function} [options.onAction] 收到 value 後呼叫；回傳 false 可阻止關閉
 * @param {boolean} [options.dismissible] 點背景 / ESC 是否可關（預設 true）
 */
export function openModal(options = {}) {
  if (typeof document === 'undefined') return null;
  const {
    title = '',
    body = '',
    actions = [{ label: '關閉', value: 'close', primary: true }],
    onAction = null,
    dismissible = true,
    onClose = null,
  } = options;

  closeActive();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const panel = document.createElement('div');
  panel.className = 'modal';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', title || '對話框');

  const heading = document.createElement('h3');
  heading.textContent = title;
  panel.appendChild(heading);

  const bodyWrap = document.createElement('div');
  bodyWrap.className = 'modal-body';
  if (typeof body === 'string') bodyWrap.innerHTML = body;
  else if (body) bodyWrap.appendChild(body);
  panel.appendChild(bodyWrap);

  const footer = document.createElement('div');
  footer.className = 'modal-actions';
  actions.forEach((action) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn${action.primary ? ' btn-primary' : ''}${action.variant === 'danger' ? ' btn-danger' : ''}`;
    btn.textContent = action.label;
    btn.addEventListener('click', async () => {
      if (onAction) {
        const keep = await onAction(action.value, { panel, close: closeActive });
        if (keep === false) return;
      }
      closeActive();
    });
    footer.appendChild(btn);
  });
  panel.appendChild(footer);
  backdrop.appendChild(panel);

  const onKey = (event) => {
    if (event.key === 'Escape' && dismissible) closeActive();
  };
  document.addEventListener('keydown', onKey);

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop && dismissible) closeActive();
  });

  document.body.appendChild(backdrop);
  requestAnimationFrame(() => backdrop.classList.add('show'));

  activeModal = { backdrop, panel, resolve: null, onKey, onClose };
  if (onClose) activeModal.onClose = onClose;

  const firstButton = footer.querySelector('button');
  if (firstButton) firstButton.focus();

  return { backdrop, panel, close: closeActive };
}

/** Promise 版確認框，回傳 true / false */
export function confirmModal(options = {}) {
  if (typeof document === 'undefined') return Promise.resolve(false);
  const {
    title = '確認',
    message = '',
    confirmLabel = '確定',
    cancelLabel = '取消',
    danger = false,
  } = options;

  return new Promise((resolve) => {
    const handle = openModal({
      title,
      body: `<p>${message}</p>`,
      actions: [
        { label: cancelLabel, value: 'cancel' },
        { label: confirmLabel, value: 'confirm', primary: !danger, variant: danger ? 'danger' : '' },
      ],
      onAction: (value) => {
        resolve(value === 'confirm');
      },
      onClose: () => resolve(false),
    });
    if (handle && activeModal) activeModal.resolve = resolve;
  });
}

/** 簡易輸入框（沿用 prompt 的位置，但樣式統一） */
export function promptModal(options = {}) {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const { title = '請輸入', label = '', value = '', placeholder = '', type = 'text' } = options;

  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    wrap.innerHTML = `<label>${label}</label>`;
    const input = document.createElement('input');
    input.type = type;
    input.value = value;
    input.placeholder = placeholder;
    wrap.appendChild(input);

    openModal({
      title,
      body: wrap,
      actions: [
        { label: '取消', value: 'cancel' },
        { label: '確定', value: 'ok', primary: true },
      ],
      onAction: (action) => {
        resolve(action === 'ok' ? input.value : null);
      },
      onClose: () => resolve(null),
    });
    setTimeout(() => input.focus(), 30);
  });
}

export function closeModal() {
  closeActive();
}

export default { openModal, confirmModal, promptModal, closeModal };
