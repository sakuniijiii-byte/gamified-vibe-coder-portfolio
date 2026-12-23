import {useEffect, useRef, useState, type FormEvent, type KeyboardEvent} from 'react';
import {Compass, FolderOpen, Gamepad2, Mail, Monitor, Sparkles, Terminal, Trophy, Wrench, X} from 'lucide-react';
import {cards} from '../catalog';
import {quests} from '../quests';

type Tab = 'desktop' | 'terminal';

interface Props {
  won: number[];
  shards: number[];
  level: number;
  xp: number;
  onClose: () => void;
  onOpenProject: (index: number) => void;
  onEnterPinefall: () => void;
  onOpenStation: (id: 'ash' | 'toolkit' | 'mailbox') => void;
  onGoDirectory: (filter: 'All projects' | 'Workshop') => void;
}

export function ComputerModal({
  won,
  shards,
  level,
  xp,
  onClose,
  onOpenProject,
  onEnterPinefall,
  onOpenStation,
  onGoDirectory,
}: Props) {
  const [tab, setTab] = useState<Tab>('desktop');
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [lines, setLines] = useState<string[]>([
    'LOOKOUT-OS v2.4 — connected to Pinefall Network',
    `User: ash · Level ${level} · ${xp} XP · ${won.length}/${quests.length} quests · ${shards.length} shards`,
    'Type "help" for available commands.',
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (tab === 'terminal') endRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [lines, tab]);

  function runCommand(raw: string) {
    const cmd = raw.trim();
    if (!cmd) return;
    setHistory(h => [cmd, ...h.slice(0, 29)]);
    setHistIdx(-1);
    const lower = cmd.toLowerCase();
    const out: string[] = [`> ${cmd}`];

    if (lower === 'clear') {
      setLines([]);
      setInput('');
      return;
    } else if (lower === 'help') {
      out.push(
        'Commands:',
        '  ls          - list all projects & apps',
        '  open <name> - launch a project by name or index',
        '  pinefall    - launch the Pinefall 3D open world',
        '  quests      - show quest completion summary',
        '  stamps      - show collected shards & level',
        '  toolkit     - open skills & toolkit',
        '  mailbox     - open contact mailbox',
        '  whoami      - about Ash',
        '  date        - current system time',
        '  clear       - clear terminal output',
      );
    } else if (lower === 'ls') {
      out.push('Apps & Projects:');
      cards.forEach(([name, tag], i) => out.push(`  [${i}] ${name} — ${tag}`));
      out.push('  [pinefall] Pinefall 3D Open World');
    } else if (lower === 'pinefall') {
      onClose();
      onEnterPinefall();
      return;
    } else if (lower === 'toolkit') {
      onClose();
      onOpenStation('toolkit');
      return;
    } else if (lower === 'mailbox') {
      onClose();
      onOpenStation('mailbox');
      return;
    } else if (lower === 'quests') {
      out.push(`Completed: ${won.length} / ${quests.length}`);
      quests.forEach((q, i) => {
        if (won.includes(i)) out.push(`  [x] ${q.name}`);
      });
    } else if (lower === 'stamps') {
      out.push(`Level ${level} · ${xp} XP · ${shards.length} shards found`);
    } else if (lower === 'whoami') {
      out.push('Ash — vibe coder, builder of small playable worlds, games, and tools.');
    } else if (lower === 'date') {
      out.push(new Date().toString());
    } else if (lower.startsWith('open ')) {
      const q = lower.slice(5).trim();
      const idx = /^\d+$/.test(q)
        ? Number(q)
        : cards.findIndex(([name]) => name.toLowerCase().includes(q));
      if (idx >= 0 && idx < cards.length) {
        onClose();
        onOpenProject(idx);
        return;
      } else if (q.includes('pinefall')) {
        onClose();
        onEnterPinefall();
        return;
      } else {
        out.push(`Not found: "${q}". Run "ls" to list available items.`);
      }
    } else {
      out.push(`Unknown command: "${cmd}". Type "help" for commands.`);
    }

    setLines(prev => [...prev, ...out]);
    setInput('');
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    runCommand(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowUp' && history.length) {
      e.preventDefault();
      const next = Math.min(history.length - 1, histIdx + 1);
      setHistIdx(next);
      setInput(history[next]);
    } else if (e.key === 'ArrowDown' && histIdx >= 0) {
      e.preventDefault();
      const next = histIdx - 1;
      setHistIdx(next);
      setInput(next >= 0 ? history[next] : '');
    }
  }

  return (
    <div
      className="lk-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Lookout Computer"
      onClick={onClose}
      style={{position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(6, 10, 14, 0.72)', display: 'grid', placeItems: 'center', padding: 16}}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: 'min(860px, 100%)',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#0d1519',
          border: '2px solid #3c6e60',
          borderRadius: 12,
          boxShadow: '0 24px 64px rgba(0,0,0,0.65)',
          color: '#d8f6ec',
          fontFamily: 'var(--mono, monospace)',
          overflow: 'hidden',
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#132227', borderBottom: '1px solid #2b4e45', gap: 8}}>
          <div style={{display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: '#9ff7d5'}}>
            <Monitor size={16} />
            <span>LOOKOUT-OS</span>
            <span style={{color: '#6b9e8f', fontWeight: 400}}>· LVL {level} · {xp} XP</span>
          </div>
          <div style={{display: 'flex', gap: 6}}>
            <button
              type="button"
              onClick={() => setTab('desktop')}
              style={{padding: '4px 10px', borderRadius: 6, border: '1px solid #3c6e60', background: tab === 'desktop' ? '#244d42' : 'transparent', color: '#d8f6ec', cursor: 'pointer', fontSize: 12}}
            >
              Apps
            </button>
            <button
              type="button"
              onClick={() => setTab('terminal')}
              style={{padding: '4px 10px', borderRadius: 6, border: '1px solid #3c6e60', background: tab === 'terminal' ? '#244d42' : 'transparent', color: '#d8f6ec', cursor: 'pointer', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4}}
            >
              <Terminal size={12} /> Terminal
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close computer"
              style={{padding: '4px 8px', borderRadius: 6, border: '1px solid #4a5a5c', background: 'transparent', color: '#d8f6ec', cursor: 'pointer'}}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div style={{padding: 16, overflowY: 'auto', flex: 1}}>
          {tab === 'desktop' ? (
            <div style={{display: 'flex', flexDirection: 'column', gap: 16}}>
              <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10}}>
                <button type="button" onClick={() => { onClose(); onEnterPinefall(); }} style={tileStyle('#2d4e44')}>
                  <Compass size={20} color="#ffd98a" />
                  <strong>Pinefall 3D</strong>
                  <small>Open world</small>
                </button>
                <button type="button" onClick={() => { onClose(); onGoDirectory('All projects'); }} style={tileStyle('#223b45')}>
                  <Gamepad2 size={20} color="#8ee8ff" />
                  <strong>Arcade</strong>
                  <small>All projects</small>
                </button>
                <button type="button" onClick={() => { onClose(); onGoDirectory('Workshop'); }} style={tileStyle('#2d3a4a')}>
                  <FolderOpen size={20} color="#c5b4ff" />
                  <strong>Workshop</strong>
                  <small>Tools & builds</small>
                </button>
                <button type="button" onClick={() => { onClose(); onOpenStation('toolkit'); }} style={tileStyle('#3b3329')}>
                  <Wrench size={20} color="#ffcf8a" />
                  <strong>Toolkit</strong>
                  <small>Skills & stack</small>
                </button>
                <button type="button" onClick={() => { onClose(); onOpenStation('mailbox'); }} style={tileStyle('#3b2c38')}>
                  <Mail size={20} color="#ffb3d1" />
                  <strong>Mailbox</strong>
                  <small>Say hello</small>
                </button>
                <button type="button" onClick={() => setTab('terminal')} style={tileStyle('#192f29')}>
                  <Terminal size={20} color="#9ff7d5" />
                  <strong>Terminal</strong>
                  <small>CLI commands</small>
                </button>
              </div>

              <div>
                <div style={{display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#8ac7b5', marginBottom: 8}}>
                  <Sparkles size={13} />
                  <span>ALL PROJECTS & GAMES ({cards.length})</span>
                </div>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 8}}>
                  {cards.map(([name, tag], i) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => { onClose(); onOpenProject(i); }}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid #26483e',
                        background: '#132024',
                        color: '#e6faf3',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 3,
                      }}
                    >
                      <span style={{fontSize: 13, fontWeight: 700}}>{name}</span>
                      <span style={{fontSize: 11, color: '#82b6a6'}}>{tag}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: '#9cc7b9', padding: '10px 12px', borderRadius: 8, background: '#111d21', border: '1px solid #223e36'}}>
                <Trophy size={15} color="#ffd98a" />
                <span>{won.length} / {quests.length} quests completed</span>
                <span>·</span>
                <span>{shards.length} shards collected</span>
              </div>
            </div>
          ) : (
            <div style={{display: 'flex', flexDirection: 'column', gap: 8, minHeight: 280}}>
              <div style={{flex: 1, fontSize: 13, lineHeight: 1.55, whiteSpace: 'pre-wrap', color: '#9ff7d5'}}>
                {lines.map((line, i) => (
                  <div key={i} style={{color: line.startsWith('> ') ? '#ffd98a' : '#9ff7d5'}}>{line}</div>
                ))}
                <div ref={endRef} />
              </div>
              <form onSubmit={onSubmit} style={{display: 'flex', gap: 8, borderTop: '1px solid #26483e', paddingTop: 10}}>
                <span style={{color: '#ffd98a', alignSelf: 'center'}}>$</span>
                <input
                  autoFocus
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder="Type a command (try help, ls, pinefall)..."
                  style={{flex: 1, background: 'transparent', border: 'none', outline: 'none', color: '#e6faf3', fontFamily: 'inherit', fontSize: 13}}
                />
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function tileStyle(bg: string) {
  return {
    background: bg,
    border: '1px solid #355d52',
    borderRadius: 10,
    padding: '12px 10px',
    color: '#eefcf7',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'flex-start',
    gap: 4,
    fontSize: 13,
  };
}
