import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArrowDownAZ, Download, File, FilePlus2, FileText, Folder, FolderOpen, HeartPulse, LockKeyhole, Package, PencilLine, RefreshCw, Search, Upload } from 'lucide-react';
import FileSession, { useFileSession } from './FileSession';
import { FileEditor, FileTextReader, fileError } from './FileDialogs';

const defaults = ['生活用品', '医药健康', '学习工作', '个人文档', '其他'];
const icons = [Package, HeartPulse, FileText, Archive];
const kinds = { text: ['文档', FileText], upload: ['上传文件', File] };
const timestamp = value => Date.parse(value) || 0;
function dateLabel(value) {
  const date = new Date(value);
  return timestamp(value) > 0 ? date.toLocaleDateString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit'
  }) : '尚未更新';
}

function safeOriginalName(name) {
  const safe = name.replace(/[<>:"/\\|?*\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "_")
    .trim().replace(/^[. ]+|[. ]+$/g, "");
  return /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(safe) ? "_" + safe : safe;
}

function Library() {
  const { request: httpRequest, check: checkSession } = useFileSession();
  const [files, setFiles] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('recent');
  const [action, setAction] = useState(null);
  const [reader, setReader] = useState(null);
  const pendingRead = useRef(null);
  const pendingDownload = useRef(null);
  const [downloading, setDownloading] = useState(null);
  const [downloadMessage, setDownloadMessage] = useState(null);
  useEffect(() => () => {
    pendingRead.current?.abort();
    pendingDownload.current?.abort();
  }, []);

  function cancelDownload() {
    pendingDownload.current?.abort();
    pendingDownload.current = null;
    setDownloading(null);
    setDownloadMessage(null);
  }

  async function downloadOriginal(file) {
    if (pendingDownload.current || file.kind !== 'upload' || !checkSession()) return;
    const link = document.createElement('a');
    if (!('download' in link) || typeof URL.createObjectURL !== 'function'
      || typeof URL.revokeObjectURL !== 'function') {
      setDownloadMessage({ error: true, text: '当前浏览器无法保存原件，请换用支持下载的浏览器。' });
      return;
    }
    const controller = new AbortController();
    pendingDownload.current = controller;
    setDownloading(file.id);
    setDownloadMessage(null);
    const resource = '/api/my-files/' + encodeURIComponent(file.id);
    const options = { signal: controller.signal, cache: 'no-store' };
    try {
      if (typeof file.originalName !== 'string' || !Number.isSafeInteger(file.size) || file.size <= 0) {
        throw new Error('目录缺少原件信息');
      }
      const blob = await httpRequest(resource + '/download', { ...options, responseType: 'attachment' });
      const { file: current } = await httpRequest(resource, options);
      if (controller.signal.aborted || !checkSession()) return;
      const name = safeOriginalName(file.originalName);
      if (!name || blob.size !== file.size || current?.id !== file.id || current.kind !== 'upload'
        || current.originalName !== file.originalName || current.size !== file.size) {
        throw new Error('原件已变化');
      }

      const url = URL.createObjectURL(blob);
      try {
        link.href = url;
        link.download = name;
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        // Allow the browser to take ownership before releasing the temporary URL.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setDownloadMessage({ error: false, text: '请在浏览器中查看下载。如果未开始，请用支持下载的浏览器重试。' });
    } catch {
      if (!controller.signal.aborted && checkSession()) {
        setDownloadMessage({ error: true, text: '无法取回原件，请刷新目录后重试。若浏览器不支持保存，请换用其他浏览器。' });
      }
    } finally {
      if (pendingDownload.current === controller) {
        pendingDownload.current = null;
        setDownloading(null);
      }
    }
  }

  function closeReader() {
    pendingRead.current?.abort();
    pendingRead.current = null;
    setReader(null);
  }

  async function readText(file) {
    pendingRead.current?.abort();
    const controller = new AbortController();
    pendingRead.current = controller;
    setReader({ file, status: 'loading' });
    try {
      const result = await httpRequest('/api/my-files/' + encodeURIComponent(file.id), {
        signal: controller.signal, cache: 'no-store',
      });
      if (controller.signal.aborted) return;
      if (result?.file?.id !== file.id || result.file.kind !== 'text' || typeof result.content !== 'string') {
        setReader({ file, status: 'error', message: '这份文档已不再可用，请关闭并刷新目录。' });
        return;
      }
      setReader({ file: result.file, status: 'ready', content: result.content });
    } catch (error) {
      if (!controller.signal.aborted) {
        setReader({ file, status: 'error', message: fileError(error, '暂时无法读取文档，请关闭后重试。') });
      }
    } finally {
      if (pendingRead.current === controller) pendingRead.current = null;
    }
  }
  const refresh = () => {
    cancelDownload();
    setFiles(null);
    setRevision(n => n + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    httpRequest('/api/my-files', { signal: controller.signal, cache: 'no-store' })
      .then(data => {
        if (!Array.isArray(data?.files)) throw new Error('no file list');
        if (!controller.signal.aborted) setFiles(data.files.filter(file => file.kind === 'text' || file.kind === 'upload'));
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        setFiles(null);
        setError(fileError(err, '暂时无法打开文件列表。'));
      });
    return () => controller.abort();
  }, [revision]);

  const counts = useMemo(() => {
    const map = new Map(defaults.map(name => [name, 0]));
    for (const file of files || []) map.set(file.category, (map.get(file.category) || 0) + 1);
    return map;
  }, [files]);
  const current = counts.has(category) ? category : '';
  const visible = useMemo(() => {
    const key = query.trim().toLocaleLowerCase();
    return (files || []).filter(f => (!current || f.category === current) &&
      [f.name, f.category, kinds[f.kind]?.[0], f.originalName].some(s => s?.toLocaleLowerCase().includes(key)))
      .sort((a,b) => (sort === 'recent' && timestamp(b.updatedAt) - timestamp(a.updatedAt)) ||
        a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
  }, [current, files, sort, query]);

  function select(name) {
    setCategory(name);
    setQuery('');
    setNotice('');
  }
  function open(mode, file) {
    if (!files) return;
    setNotice('');
    setAction({mode, file});
  }
  function done(file) {
    setAction(null);
    select(file && current ? file.category : '');
    setNotice('已保存到「' + file.category + '」');
    refresh();
  }
  const dismiss = () => setAction(null);
  const categories = [...counts.keys()];
  return <section className="mf" aria-label="文件目录">
    <div className="mf-top">
      <div>
        <h1>我的文件</h1>
        <p className="mf-lock"><LockKeyhole size={14}/>浏览文件不会发送给助手</p>
      </div>
      <div className="mf-actions">
        <button className="mf-btn" disabled={!files} onClick={() => open('upload')}><Upload/>上传文件</button>
        <button className="mf-btn mf-primary" disabled={!files} onClick={() => open('text')}><FilePlus2/>新建文档</button>
      </div>
    </div>
    {error ? <div className="mf-empty" role="alert">{error}<button className="mf-btn" onClick={refresh}>重试</button></div>
      : !files ? <div className="mf-empty" role="status">正在加载文件目录…</div> : <>
      <nav className="mf-folders" aria-label="文件分类">
        {['', ...categories].map((name, i) => {
          const Icon = !name ? FolderOpen : icons[i-1] || Folder;
          return <button type="button" key={name} onClick={() => select(name)} aria-pressed={current === name}
            title={name || '全部文件'} className={'mf-folder mf-tone-' + i}>
            <Icon size={22} strokeWidth={1.75}/>
            <span>{name || '全部文件'}</span>
            <small>{name ? counts.get(name) : files.length}</small>
          </button>;
        })}
      </nav>
      <div className="mf-controls">
        <label className="mf-search"><Search size={18}/>
          <input type="search" aria-label="搜索文件" value={query} onChange={e => setQuery(e.target.value)}
            placeholder="搜索文件或分类"/>
        </label>
        <label className="mf-sort"><ArrowDownAZ size={17}/>
          <select aria-label="排列方式" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="recent">最近更新</option><option value="name">文件名称</option>
          </select>
        </label>
        <button aria-label="刷新文件列表" title="刷新" className="mf-icon" onClick={refresh}><RefreshCw size={17}/></button>
      </div>
      {notice && <div className="mf-notice" role="status">{notice}</div>}
      {downloadMessage && <div className="mf-notice" role={downloadMessage.error ? 'alert' : 'status'}>
        {downloadMessage.text}
      </div>}
      <div className="mf-list">
        <div className="mf-line mf-head" aria-hidden="true"><span>文件名称</span><span>分类</span><span>更新时间</span><span>整理</span></div>
        {visible.map(file => {
          const [kind, Icon] = kinds[file.kind] || ['文件', File];
          return <div className="mf-line" key={file.id}>
            <div className="mf-file">
              <span className={'mf-symbol mf-' + file.kind}><Icon size={20} strokeWidth={1.8}/></span>
              <span className="mf-info">{file.kind === 'text'
                ? <button type="button" className="block max-w-full truncate text-left font-semibold underline underline-offset-2"
                    title={file.name} onClick={() => readText(file)}>{file.name}</button>
                : <strong>{file.name}</strong>}
                <small>{kind}<span className="mf-mobile"> · {file.category} · {dateLabel(file.updatedAt)}</span></small>
              </span>
            </div>
            <span title={file.category} className="mf-col">{file.category}</span>
            <time className="mf-col">{dateLabel(file.updatedAt)}</time>
            <div className="mf-row-actions">
              {file.kind === 'upload' && (downloading === file.id
                ? <button type="button" className="mf-icon" title="取消下载"
                    aria-label={'取消下载' + file.name} onClick={cancelDownload}>取消</button>
                : <button type="button" className="mf-icon" title="下载原件" disabled={downloading !== null}
                    aria-label={'下载原件' + file.name} onClick={() => downloadOriginal(file)}><Download size={18}/></button>)}
              <button type="button" aria-label={'整理' + file.name} title="重命名或更改分类" className="mf-icon"
                onClick={() => open('organize', file)}><PencilLine size={18}/></button>
            </div>
          </div>;
        })}
        {!visible.length && <div className="mf-empty"><FolderOpen size={30}/>
          {query.trim() ? '没有找到匹配的文件' : '这里还没有文件，可以上传文件或新建文档。'}
          {(current || query) && <button className="mf-btn" onClick={() => select('')}>查看全部文件</button>}
        </div>}
      </div>
    </>}
    {reader && <FileTextReader {...reader} onClose={closeReader}/>}
    {action &&
      <FileEditor {...action} onClose={dismiss} onDone={done} categories={categories} selected={current || '个人文档'}/>}
  </section>;
}

export default function FileLibrary() {
  return <FileSession><Library /></FileSession>;
}
