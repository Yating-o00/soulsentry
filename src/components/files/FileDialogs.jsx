import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useFileSession } from './FileSession';

const root = '/api/my-files';
const urlFor = file => root + '/' + encodeURIComponent(file.id);
const maxBytes = 10 * 1024 * 1024;

export function fileError(error, fallback) {
  return ({
    400: '请检查文件格式、名称和分类。',
    401: '请重新登录后再试。',
    403: '你已没有访问权限。',
    404: '文件已移除或不再可用，请刷新目录。',
    409: '另一处已更新这份文件。请先复制尚未保存的内容，再关闭并刷新目录。',
    413: '文件超过 10 MB，请选择较小的文件。',
    415: '暂不支持这种文件格式。'
  })[error.status] || fallback;
}

export function Modal({ label, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return createPortal(<dialog className="mf-modal"
    aria-label={label} ref={ref} onCancel={e => { if (e.target !== e.currentTarget) return; e.preventDefault(); e.stopPropagation(); onClose?.(); }}>
    <div className="mf-modal-title"><h2>{label}</h2>
      <button type="button" disabled={!onClose} className="mf-icon" onClick={onClose} aria-label="关闭"><X/></button></div>
    {children}
  </dialog>, document.body);
}

export function FileTextReader({ file, status, content, message, onClose }) {
  return <Modal label={file.name} onClose={onClose}>
    {status === 'loading' && <p role="status">正在读取文档…</p>}
    {status === 'error' && <p role="alert">{message}</p>}
    {status === 'ready' && (content === ''
      ? <p role="status">这份文档没有正文。</p>
      : <pre aria-label="文档正文" className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words font-sans">{content}</pre>)}
  </Modal>;
}

export function FileEditor({ mode, file, categories, selected, onClose, onDone }) {
  const { request: httpRequest } = useFileSession();
  const requestId = useRef(null);
  const saving = useRef(false);
  const upload = mode === 'upload';
  const text = mode === 'text';
  const [name, setName] = useState(file?.name || '');
  const [category, setCategory] = useState(file?.category || selected);
  const [body, setBody] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const initial = useRef({ name, category });
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [unknownSave, setUnknownSave] = useState(false);
  const lastField = useRef(null);
  const restoreField = useRef(null);
  const continueButton = useRef(null);

  useLayoutEffect(() => {
    if (confirmDiscard) {
      continueButton.current?.focus();
      return;
    }
    const snapshot = restoreField.current;
    if (!snapshot) return;
    restoreField.current = null;
    const { field, start, end, direction } = snapshot;
    field.focus();
    field.setSelectionRange(start, end, direction);
  }, [confirmDiscard]);

  function requestClose() {
    if (saving.current || confirmDiscard) return;
    const changed = name !== initial.current.name || category !== initial.current.category || body !== '';
    if (!text || (!changed && !unknownSave)) {
      onClose();
      return;
    }
    const field = lastField.current;
    if (field) {
      restoreField.current = { field, start: field.selectionStart, end: field.selectionEnd,
        direction: field.selectionDirection };
    }
    setConfirmDiscard(true);
  }
  const title = { text:'新建文档', upload:'上传文件', organize:'整理文件' }[mode];
  async function save(event) {
    event.preventDefault();
    if (saving.current || confirmDiscard) return;
    if (!name.trim() || !category.trim()) return setError('请填写文件名和分类。');
    if (upload && (!attachment || attachment.size > maxBytes)) return setError('请选择一个不超过 10 MB 的文件。');
    const data = { name:name.trim(), category:category.trim() };
    if (file) data.version = file.version;
    else {
      requestId.current ??= crypto.randomUUID();
      data.request_id = requestId.current;
    }
    if (text) data.content = body;
    let payload = data;
    if (upload) {
      payload = new FormData();
      payload.append('file', attachment);
      payload.append('request_id', data.request_id);
      payload.append('category', data.category);
      payload.append('name', data.name);
    }
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await httpRequest(file ? urlFor(file) : root, {
        method: file ? 'PATCH' : 'POST',
        body: payload
      });
      if (text) {
        const receipt = result?.file;
        if (receipt?.kind !== 'text' || typeof receipt.id !== 'string' || !/^text:.+$/u.test(receipt.id)
          || typeof receipt.name !== 'string' || !receipt.name.trim()
          || typeof receipt.category !== 'string' || !receipt.category.trim()) {
          throw new Error('Unconfirmed document save');
        }
      }
      onDone(result.file);
    } catch (err) {
      // JSON parsing failures retain the HTTP status, including a successful status.
      const uncertain = !err.status || err.status >= 500 || [408, 409].includes(err.status)
        || (err.status >= 200 && err.status < 300);
      if (text && uncertain) {
        setUnknownSave(true);
      }
      setError(!file && err.status === 409 ? '这次保存的内容已变化。请先刷新核对，如需另存请重新新建。'
        : text && uncertain ? '暂未收到结果。请保留当前窗口，先核对是否已保存，或用原内容重试。'
          : fileError(err, '暂未收到结果。请保留当前窗口并重试保存。'));
      saving.current = false;
      setBusy(false);
    }
  }
  return <Modal label={title} onClose={busy || confirmDiscard ? undefined : requestClose}>
    <form onSubmit={save} className="mf-edit">
      <fieldset disabled={busy || confirmDiscard} className="mf-edit border-0 p-0" onFocusCapture={event => {
        if (text && event.target.matches('input[type="text"], input:not([type]), textarea')) lastField.current = event.target;
      }}>
        {upload && <label>选择文档或图片（不超过 10 MB）
          <input required type="file" onChange={e => {
            const f = e.target.files?.[0];
            setAttachment(f);
            if (f && (!name || name === attachment?.name)) setName(f.name.slice(0,200));
            setError(f?.size > maxBytes ? '文件超过 10 MB。' : '');
          }}/>
        </label>}
        <label>文件名<input required value={name} maxLength={200} placeholder="例如，年度体检报告"
          onChange={e => setName(e.target.value)}/></label>
        <label>分类<input required value={category} onChange={e => setCategory(e.target.value)}
          placeholder="选择下方分类，或输入新分类" maxLength={80}/></label>
        <div className="mf-chips">{categories.map(cat => <button key={cat} type="button"
          aria-pressed={cat === category} onClick={() => setCategory(cat)}>{cat}</button>)}</div>
        <small>可直接输入新分类，保存后会出现在文件目录中。</small>
        {text && <label>正文<textarea rows={7} value={body} maxLength={250000} placeholder="写下需要留存的内容…"
          onChange={e => setBody(e.target.value)}/></label>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {confirmDiscard
        ? <div role="group" aria-label="放弃修改确认">
            <p role="status">{unknownSave
              ? '保存结果未确认。请先核对是否已保存，再决定是否放弃稿件。'
              : '关闭会放弃未保存的修改。'}</p>
            <div className="mf-actions">
              <button type="button" ref={continueButton} className="mf-btn mf-primary"
                onClick={() => setConfirmDiscard(false)}>继续写</button>
              <button type="button" className="mf-btn" onClick={onClose}>放弃修改</button>
            </div>
          </div>
        : <div className="mf-actions">
            <button type="button" disabled={busy} className="mf-btn" onClick={requestClose}>取消</button>
            <button type="submit" disabled={busy} className="mf-btn mf-primary">
              {busy ? '处理中…' : '保存'}
            </button>
          </div>}
    </form>
  </Modal>;
}
