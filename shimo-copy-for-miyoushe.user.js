// ==UserScript==
// @name         石墨文档 · 复制为米游社格式
// @namespace    local.shimo-copy-for-miyoushe
// @version      1.2.0
// @license      MIT
// @icon         data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2264%22%20height%3D%2264%22%20viewBox%3D%220%200%2064%2064%22%3E%3Crect%20width%3D%2264%22%20height%3D%2264%22%20rx%3D%2216%22%20fill%3D%22%23424d8e%22%2F%3E%3Cg%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Crect%20x%3D%2213%22%20y%3D%2213%22%20width%3D%2238%22%20height%3D%2238%22%20rx%3D%226%22%2F%3E%3Ccircle%20cx%3D%2224%22%20cy%3D%2224%22%20r%3D%223%22%2F%3E%3Cpath%20d%3D%22m13%2043%2011-11%209%209%208-13%2010%2015%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E
// @description  在石墨选中正文后，从浮窗选择普通复制或复制为米游社格式。
// @match        https://shimo.im/docs/*
// @run-at       document-idle
// @sandbox      raw
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  const originPattern = /^https:\/\/(?:[\w-]+\.)?shimo\.im\/?$/i;
  const literalColor = /^(?:#[\da-f]{3}|#[\da-f]{6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/i;
  const blockTags = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE']);
  const ignoredTags = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'OBJECT', 'SVG', 'MATH']);

  function imageSource(node) {
    for (const value of [node.getAttribute('src'), node.getAttribute('data-hk-image-src')]) {
      if (!value) continue;
      try {
        const url = new URL(value.startsWith('//') ? `https:${value}` : value);
        if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
      } catch {
        // The editor can also provide the image address in data-hk-image-src.
      }
    }
    return '';
  }

  function normalizeShimoHtml(html) {
    const source = document.createElement('template');
    source.innerHTML = html;
    const root = source.content.querySelector('[data-docs-delta][data-copy-origin]');
    if (!root || !originPattern.test(root.getAttribute('data-copy-origin'))) return '';

    // Nodes created in the template's inert document cannot load the copied image URLs.
    const inert = source.content.ownerDocument;
    const output = inert.createElement('div');

    function append(node, parent) {
      if (node.nodeType === Node.TEXT_NODE) {
        parent.append(node.data);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || ignoredTags.has(node.tagName)) return;

      if (node.tagName === 'IMG') {
        const src = imageSource(node);
        if (src) {
          const image = inert.createElement('img');
          image.setAttribute('src', src);
          parent.append(image);
        }
        return;
      }
      if (node.tagName === 'BR') {
        parent.append(inert.createElement('br'));
        return;
      }

      const heading = node.getAttribute('data-hk-heading');
      const isHeading = Boolean(heading) || /^H[1-6]$/.test(node.tagName);
      const isBlock = isHeading || blockTags.has(node.tagName);
      const contents = isHeading && node.childElementCount === 1 && node.firstElementChild.tagName === 'P'
        ? node.firstElementChild : node;
      const tag = isHeading ? (/^(?:title|h?1|heading-?1)$/i.test(heading || node.tagName) ? 'h1' : 'h2')
        : isBlock ? 'p' : 'span';
      const element = inert.createElement(tag);

      let inline = element;
      function wrap(tagName) {
        const wrapper = inert.createElement(tagName);
        inline.append(wrapper);
        inline = wrapper;
      }

      const alignment = contents.getAttribute('data-hk-alignment') || contents.style?.textAlign;
      if (isBlock && ['center', 'right', 'end'].includes(alignment)) {
        element.style.textAlign = alignment === 'end' ? 'right' : alignment;
      }
      const color = node.getAttribute('data-hk-font-color') || node.getAttribute('data-font-color')
        || node.style?.getPropertyValue('--hawk-font-color') || node.style?.color;
      if (color && literalColor.test(color.trim())) {
        if (isBlock) wrap('span');
        inline.style.color = color.trim();
      }
      if (/^(B|STRONG)$/.test(node.tagName) || node.getAttribute('data-hk-font-bold') === 'true'
          || node.getAttribute('data-font-bold') === 'true' || /^(bold|bolder|[6-9]00)$/.test(node.style?.fontWeight)) {
        wrap('strong');
      }
      if (/^(I|EM)$/.test(node.tagName) || node.getAttribute('data-hk-font-italic') === 'true'
          || node.getAttribute('data-font-italic') === 'true' || /^(italic|oblique)$/.test(node.style?.fontStyle)) {
        wrap('em');
      }
      const href = node.tagName === 'A' && node.getAttribute('href')?.trim();
      if (href && /^(https?:\/\/|mailto:|tel:)/i.test(href)) {
        wrap('a');
        inline.setAttribute('href', href);
      }

      for (const child of contents.childNodes) append(child, inline);
      if (isBlock && !inline.hasChildNodes()) inline.append(inert.createElement('br'));
      if (!isBlock && inline === element && !element.hasAttributes()) {
        parent.append(...element.childNodes);
      } else {
        parent.append(element);
      }
    }

    for (const child of root.childNodes) append(child, output);
    if (output.textContent !== root.textContent
        || output.querySelectorAll('img').length !== root.querySelectorAll('img').length) return '';
    return output.innerHTML;
  }

  let notice;

  function showStatus(message) {
    notice?.remove();
    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    status.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;'
      + 'background:#222;color:white;border-radius:8px;padding:10px 16px;pointer-events:none;font:14px system-ui;';
    status.textContent = message;
    document.body.append(status);
    notice = status;
    setTimeout(() => {
      status.remove();
      if (notice === status) notice = undefined;
    }, 2600);
  }

  function copySelection(formatted) {
    let converted = false;
    let copied = false;
    let restoreClipboard;

    function onCopy(copyEvent) {
      const clipboard = copyEvent.clipboardData;
      if (!copyEvent.isTrusted || !clipboard) return;

      // Use Shimo's own selection serializer. Only this copy event's HTML write is changed.
      const descriptor = Object.getOwnPropertyDescriptor(clipboard, 'setData');
      const setData = clipboard.setData;
      try {
        Object.defineProperty(clipboard, 'setData', {
          configurable: true,
          writable: true,
          value(type, value) {
            if (this === clipboard && type === 'text/html') {
              let normalized;
              try {
                normalized = normalizeShimoHtml(value);
              } catch {
                // Keep Shimo's original clipboard entry on conversion failure.
              }
              converted = Boolean(normalized);
              if (normalized) value = normalized;
            }
            return setData.call(this, type, value);
          },
        });
        restoreClipboard = () => {
          if (descriptor) Object.defineProperty(clipboard, 'setData', descriptor);
          else delete clipboard.setData;
        };
      } catch {
        // A browser that does not allow an instance override can still copy normally.
      }
    }

    if (formatted) window.addEventListener('copy', onCopy, { capture: true, once: true });
    try {
      // Runs synchronously inside the button click, preserving Shimo's copy handler.
      copied = document.execCommand('copy');
    } catch {
      // Report a blocked copy command without leaving an event handler installed.
    } finally {
      window.removeEventListener('copy', onCopy, true);
      restoreClipboard?.();
    }
    if (!copied) showStatus('浏览器未完成复制，可按 Ctrl+C 重试');
    else if (!formatted) showStatus('已复制');
    else if (converted) showStatus('已复制为米游社格式');
    else showStatus('未能转换，已按石墨原格式复制');
  }

  const popup = document.createElement('div');
  popup.style.cssText = 'position:fixed;z-index:2147483646;display:none;';
  const panel = popup.attachShadow({ mode: 'open' });
  panel.innerHTML = `
    <style>
      :host { color-scheme: light dark; }
      [role=group] {
        display: flex; gap: 3px; padding: 4px;
        border: 1px solid light-dark(#dce2ea, #43474e); border-radius: 9px;
        background: light-dark(#fff, #24272b); box-shadow: 0 3px 14px #0002;
        user-select: none;
      }
      button {
        cursor: pointer; white-space: nowrap; border: 0; border-radius: 5px;
        padding: 6px 9px; font: 13px/1.4 system-ui, sans-serif;
        color: light-dark(#20262e, #edf0f5); background: transparent;
      }
      button:hover { background: light-dark(#edf1f6, #393d43); }
      button[data-format] { color: light-dark(#1857bc, #a9c9ff); }
      button:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
    </style>
    <div role="group" aria-label="选区复制选项">
      <button type="button">复制</button>
      <button type="button" data-format>复制为米游社格式</button>
    </div>`;
  document.body.append(popup);

  let snapshot;
  let selecting = false;
  let frame = 0;

  function editableAncestor(node) {
    const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    return element?.closest('#core-container [contenteditable="true"]');
  }

  function hidePopup() {
    popup.style.display = 'none';
    snapshot = undefined;
  }

  function updatePopup() {
    frame = 0;
    if (selecting) return;

    const selection = document.getSelection();
    const editor = editableAncestor(selection?.anchorNode);
    if (!selection?.rangeCount || selection.isCollapsed || !editor
        || editor !== editableAncestor(selection.focusNode)) {
      if (!panel.activeElement) hidePopup();
      return;
    }

    const range = selection.getRangeAt(0);
    const forward = selection.focusNode === range.endContainer && selection.focusOffset === range.endOffset;
    const visible = rect => rect.width > 0 && rect.height > 0 && rect.bottom > 0
      && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
    const rects = Array.from(range.getClientRects());
    const anchor = forward ? rects.findLast(visible) : rects.find(visible);
    if (!anchor) {
      hidePopup();
      return;
    }

    const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
    snapshot = { editor, anchorNode, anchorOffset, focusNode, focusOffset };
    popup.style.display = 'block';
    const { offsetWidth: width, offsetHeight: height } = popup;
    const margin = 8;
    const center = (Math.max(0, anchor.left) + Math.min(window.innerWidth, anchor.right)) / 2;
    const above = anchor.top - height - margin;
    const top = above >= margin ? above : anchor.bottom + margin;
    popup.style.left = `${Math.max(margin, Math.min(center - width / 2, window.innerWidth - width - margin))}px`;
    popup.style.top = `${Math.max(margin, Math.min(top, window.innerHeight - height - margin))}px`;
  }

  function schedulePopup() {
    if (!frame) frame = window.requestAnimationFrame(updatePopup);
  }

  panel.addEventListener('mousedown', event => {
    if (event.button === 0 && event.target.closest('button')) event.preventDefault();
  });
  panel.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!event.isTrusted || !button || !snapshot) return;

    const { editor, anchorNode, anchorOffset, focusNode, focusOffset } = snapshot;
    const selection = document.getSelection();
    if (!selection || !editor.isConnected || !editor.contains(anchorNode) || !editor.contains(focusNode)) {
      hidePopup();
      showStatus('请重新选中要复制的内容');
      return;
    }

    // Mouse clicks preserve focus. Restore it if the button was reached with the keyboard.
    if (!editor.contains(document.activeElement)) editor.focus({ preventScroll: true });
    if (selection.anchorNode !== anchorNode || selection.anchorOffset !== anchorOffset
        || selection.focusNode !== focusNode || selection.focusOffset !== focusOffset) {
      try {
        selection.setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset);
      } catch {
        hidePopup();
        showStatus('请重新选中要复制的内容');
        return;
      }
    }
    copySelection(button.hasAttribute('data-format'));
  });

  document.addEventListener('selectionchange', schedulePopup);
  window.addEventListener('scroll', schedulePopup, true);
  window.addEventListener('resize', schedulePopup);
  window.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.composedPath().includes(popup)) return;
    selecting = true;
    hidePopup();
  }, true);
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, () => {
      selecting = false;
      schedulePopup();
    }, true);
  }
  schedulePopup();
})();
