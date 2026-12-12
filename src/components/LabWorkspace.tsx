import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type MouseEvent,
} from 'react';
import {
  experimentCatalog,
  experimentHref,
  findExperiment,
  type ExperimentId,
} from '../lib/experiment-catalog';
const Simulation = lazy(() => import('./Simulation'));
const ArmLab = lazy(() => import('./ArmLab'));
const FeatureLab = lazy(() => import('./FeatureLab'));

class ExperimentBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="lab-loading" role="alert">
        <p>实验未能加载，请刷新页面重试。</p>
        <button onClick={() => location.reload()}>重新加载</button>
      </div>
    ) : (
      this.props.children
    );
  }
}

const groups = [
  { kind: 'basic', label: '基础运动' },
  { kind: 'arm', label: '机械臂' },
  { kind: 'feature', label: '约束与感知' },
].map((group) => ({
  ...group,
  entries: experimentCatalog.filter((entry) => entry.kind === group.kind),
}));

export default function LabWorkspace() {
  const [selection, setSelection] = useState<ExperimentId | null>(null);
  const workspace = useRef<HTMLElement>(null);
  const catalog = useRef<HTMLDetailsElement>(null);
  const current = findExperiment(selection);
  const index = experimentCatalog.indexOf(current);
  const previous = experimentCatalog[index - 1];
  const next = experimentCatalog[index + 1];

  useEffect(() => {
    const readURL = () => {
      setSelection(
        findExperiment(new URLSearchParams(location.search).get('example')).id,
      );
      if (catalog.current) catalog.current.open = location.hash === '#catalog';
    };
    readURL();
    window.addEventListener('popstate', readURL);
    window.addEventListener('hashchange', readURL);
    return () => {
      window.removeEventListener('popstate', readURL);
      window.removeEventListener('hashchange', readURL);
    };
  }, []);

  const navigate = (event: MouseEvent<HTMLAnchorElement>, id: ExperimentId) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    if (catalog.current) catalog.current.open = false;
    if (id !== selection) {
      window.history.pushState(null, '', experimentHref(id));
      setSelection(id);
    } else {
      window.history.replaceState(null, '', experimentHref(id));
    }
    workspace.current?.focus({ preventScroll: true });
    workspace.current?.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  };
  return (
    <section
      className="lab-course"
      id="experiment"
      ref={workspace}
      tabIndex={-1}
      aria-label="MuJoCo 实验台"
    >
      <details
        className="lab-catalog"
        ref={catalog}
        onToggle={(event) => {
          // A closed deep-linked catalog must be reopenable from the intro.
          if (!event.currentTarget.open && location.hash === '#catalog')
            history.replaceState(null, '', location.pathname + location.search);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !event.currentTarget.open) return;
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }}
      >
        <summary id="catalog">
          <span className="lab-catalog-toggle">
            <svg
              width="17"
              height="17"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path d="M1 1h6v6H1z M11 1h6v6h-6z M1 11h6v6H1z M11 11h6v6h-6z" />
            </svg>
            实验目录
            <svg
              width="12"
              height="8"
              viewBox="0 0 12 8"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path d="M1 1l5 5 5-5" />
            </svg>
          </span>
          <span className="lab-catalog-sequence" aria-hidden="true">
            {experimentCatalog.map((entry) => (
              <i key={entry.id} data-current={entry === current || undefined} />
            ))}
          </span>
          <span className="lab-catalog-number">
            <b>{current.number}</b> / {experimentCatalog.length}
          </span>
        </summary>
        <nav className="lab-course-nav" aria-label="选择实验">
          {groups.map((group) => (
            <div key={group.kind}>
              <h3>{group.label}</h3>
              {group.entries.map((entry) => (
                <a
                  key={entry.id}
                  href={experimentHref(entry.id)}
                  aria-current={current === entry ? 'true' : undefined}
                  onClick={(event) => navigate(event, entry.id)}
                >
                  <span>{entry.number}</span>
                  {entry.title}
                </a>
              ))}
            </div>
          ))}
        </nav>
      </details>
      <header className="lab-current-heading">
        <div aria-live="polite" aria-atomic="true">
          <p className="eyebrow">
            {selection
              ? `EXPERIMENT ${current.number} / ${current.english}`
              : 'MUJOCO'}
          </p>
          <h2>{selection ? current.title : '仿真实验台'}</h2>
        </div>
        <p>{selection && current.description}</p>
        <a
          className="lab-note"
          href={selection ? `/journal/${current.id}/` : '/journal/'}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            stroke="currentColor"
            fill="none"
            aria-hidden="true"
          >
            <path d="M10 5Q6 2 1 4v12q5-2 9 1 4-3 9-1V4q-5-2-9 1v12" />
          </svg>
          实验手记 <span aria-hidden="true">↗</span>
        </a>
      </header>
      <ExperimentBoundary key={current.id}>
        <Suspense
          fallback={
            <div className="lab-loading" role="status">
              正在准备实验…
            </div>
          }
        >
          {selection ? (
            current.kind === 'basic' ? (
              <Simulation key={current.example} id={current.example} />
            ) : current.kind === 'arm' ? (
              <ArmLab lesson={current.lesson} number={current.number} />
            ) : (
              <FeatureLab key={current.study} kind={current.study} />
            )
          ) : (
            <div className="lab-loading" role="status">
              正在准备实验…
            </div>
          )}
        </Suspense>
      </ExperimentBoundary>
      {selection && (
        <nav className="lab-course-next" aria-label="继续实验">
          {previous ? (
            <a
              href={experimentHref(previous.id)}
              onClick={(event) => navigate(event, previous.id)}
            >
              <small>← 上一项</small>
              <span>
                {previous.number} / {previous.title}
              </span>
            </a>
          ) : (
            <a href="#catalog">
              <small>↑ 实验目录</small>
              <span>全部 {experimentCatalog.length} 项</span>
            </a>
          )}
          {next ? (
            <a
              href={experimentHref(next.id)}
              onClick={(event) => navigate(event, next.id)}
            >
              <small>下一项 →</small>
              <span>
                {next.number} / {next.title}
              </span>
            </a>
          ) : (
            <a href="#catalog">
              <small>↑ 实验目录</small>
              <span>全部 {experimentCatalog.length} 项</span>
            </a>
          )}
        </nav>
      )}
    </section>
  );
}
