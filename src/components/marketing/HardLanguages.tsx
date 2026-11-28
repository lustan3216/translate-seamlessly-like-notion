import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import type { CurrentCopy } from "@/data/current-copy";
import { useMarketing } from "./MarketingShell";
import "./HardLanguages.css";

type HardLanguagesCopy = CurrentCopy["extras"]["hardLanguages"];
type Example = HardLanguagesCopy["examples"][number];

// The last columns place each phrase in the backdrop.
const backgroundWords = [
  ["ru", "Привет · Спасибо · Добро пожаловать", "choice"],
  ["ar", "مرحبا · شكرًا · أهلًا وسهلًا", "choice"],
  ["hi", "नमस्ते · धन्यवाद · स्वागत है", "mid", { x: 85, y: 5, size: 74 }],
  ["th", "สวัสดี · ขอบคุณ · ยินดีต้อนรับ", "far", { x: 51, y: 80, size: 16 }],
  ["ko", "안녕하세요 · 감사합니다 · 환영합니다", "choice"],
  ["ja", "こんにちは · ありがとう · ようこそ", "top"],
  ["he", "שלום · תודה · ברוכים הבאים", "mid", { x: 89, y: 31, size: 60 }],
  ["ka", "გამარჯობა · მადლობა", "bottom"],
  ["el", "Γεια σου · Ευχαριστώ", "far", { x: 75, y: 11, size: 14 }],
  ["tr", "Merhaba · Teşekkürler · Hoş geldiniz", "mid", { x: 72, y: 89, size: 48 }],
  ["vi", "Xin chào · Cảm ơn", "far", { x: 64, y: 48, size: 17 }],
  ["fi", "Hei · Kiitos · Tervetuloa", "choice"],
  ["hu", "Szia · Köszönöm", "far", { x: 25, y: 91, size: 16 }],
  ["pl", "Cześć · Dziękuję · Witamy", "mid", { x: -2, y: 71, size: 50 }],
  ["hy", "Բարև · Շնորհակալություն", "mid", { x: 90, y: 54, size: 68 }],
  ["bn", "নমস্কার · ধন্যবাদ", "mid", { x: 0, y: -4, size: 56 }],
  ["ta", "வணக்கம் · நன்றி", "mid", { x: -2, y: 37, size: 54 }],
  ["zh-Hant", "你好 · 謝謝 · 歡迎", "mid", { x: 82, y: 73, size: 78 }],
] as const;

type BackdropWord = (typeof backgroundWords)[number];

function LanguageWord({ word, active }: { word: BackdropWord; active?: boolean }) {
  const [lang, text] = word;
  return <span lang={lang} dir={lang === "ar" || lang === "he" ? "rtl" : "ltr"} data-active={active || undefined}>{text}</span>;
}

function DriftLine({ word, duration, reverse }: { word: BackdropWord; duration: number; reverse?: boolean }) {
  return (
    <div className="mk-hard-drift" style={{
      "--mk-hard-drift-duration": `${duration}s`,
      "--mk-hard-drift-direction": reverse ? "reverse" : "normal",
    } as CSSProperties}>
      <LanguageWord word={word} />
      <LanguageWord word={word} />
    </div>
  );
}

function LanguageBands({ examples, activeLanguage }: { examples: Example[]; activeLanguage: string }) {
  const split = Math.ceil(examples.length / 2);
  return (
    <div className="mk-hard-words" aria-hidden="true">
      {(["top", "bottom"] as const).map((edge) => {
        const bandWord = backgroundWords.find((word) => word[2] === edge)!;
        const choices = edge === "top" ? examples.slice(0, split) : examples.slice(split);
        return (
          <div className={`mk-hard-band mk-hard-band--${edge}`} key={edge}>
            <div className="mk-hard-band-large">
              <div className="mk-hard-near">
                <DriftLine word={bandWord} duration={edge === "top" ? 112 : 136} reverse={edge === "bottom"} />
              </div>
            </div>
            <div className="mk-hard-band-choices">
              {choices.map(({ id, lang }) => {
                const word = backgroundWords.find(([code]) => code === lang);
                return word && <LanguageWord key={id} word={word} active={lang === activeLanguage} />;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LanguageBackdrop({ depth }: { depth: "far" | "mid" }) {
  return (
    <div className="mk-hard-words" aria-hidden="true">
      <div className={`mk-hard-field mk-hard-field--${depth}`}>
        {backgroundWords.filter((word) => word[2] === depth).map((word, index) => {
          const [, , , position] = word;
          const { x, y, size } = position!;
          return (
            <div className="mk-hard-field-line" key={word[0]} style={{
              left: `${x}%`,
              top: `${y}%`,
              "--mk-hard-field-size": `${size}px`,
            } as CSSProperties}>
              {depth === "mid" && x >= 80
                ? <DriftLine word={word} duration={92 + index * 6} reverse={index % 4 < 2} />
                : <LanguageWord word={word} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function withDelay(ms: number): CSSProperties {
  return { "--d": `${ms}ms` } as CSSProperties;
}

function NaturalTranslation({ example }: { example: Example }) {
  const { natural, highlights, lang, dir } = example;
  const phrases = highlights.map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const highlightsPattern = phrases.length ? new RegExp(`(${phrases.join("|")})`, "g") : undefined;
  const unitPattern = new RegExp([...phrases.map((phrase) => `\\S*${phrase}\\S*`), "\\S+", "\\s+"].join("|"), "g");
  let wordIndex = 0;
  const words = (natural.match(unitPattern) ?? []).map((unit, index) => {
    if (/^\s+$/.test(unit)) return unit;
    const delay = 260 + Math.min(wordIndex++ * 35, 300);
    const parts = highlightsPattern ? unit.split(highlightsPattern) : [unit];
    return (
      <span className="mk-hard-unit" key={index} style={withDelay(delay)}>
        {parts.map((part, partIndex) => partIndex % 2 ? <mark key={partIndex}>{part}</mark> : part)}
      </span>
    );
  });
  const lastWordDelay = Math.min(Math.max(0, wordIndex - 1) * 35, 300);
  return (
    <dd className="mk-hard-natural" lang={lang} dir={dir} style={{
      "--mk-hard-mark-delay": `${440 + lastWordDelay}ms`,
    } as CSSProperties}>
      {words}
    </dd>
  );
}

function LanguageExample({ example, copy, layer, animated, onExit }: {
  example: Example;
  copy: HardLanguagesCopy;
  layer: "current" | "exit" | "hidden";
  animated: boolean;
  onExit: () => void;
}) {
  const { lang, dir, language, topic, source, literal, why } = example;
  return (
    <article
      className="mk-hard-example"
      data-layer={layer}
      data-animated={animated || undefined}
      aria-hidden={layer !== "current" || undefined}
      onAnimationEnd={(event) => {
        if (layer === "exit" && event.target === event.currentTarget) onExit();
      }}
    >
      <header className="mk-hard-example-heading mk-hard-step">
        <h3>{language}</h3>
        <p className="mk-small">{topic}</p>
      </header>
      <dl className="mk-hard-comparison">
        <div className="mk-hard-step" style={withDelay(60)}>
          <dt>{copy.sourceLabel}</dt>
          <dd>{source}</dd>
        </div>
        <div className="mk-hard-step" style={withDelay(140)}>
          <dt>{copy.literalLabel}</dt>
          <dd className="mk-hard-literal" lang={lang} dir={dir}>
            {literal}
            <span className="mk-hard-strike" aria-hidden="true">{literal}</span>
          </dd>
        </div>
        <div className="mk-hard-result">
          <dt className="mk-hard-step" style={withDelay(260)}>{copy.naturalLabel}</dt>
          <NaturalTranslation example={example} />
        </div>
        <div className="mk-hard-step" style={withDelay(820)}>
          <dt>{copy.whyLabel}</dt>
          <dd>{why}</dd>
        </div>
      </dl>
    </article>
  );
}

function useStageMotion(stageRef: RefObject<HTMLDivElement>) {
  const [enabled, setEnabled] = useState(false);
  const [pageVisible, setPageVisible] = useState(false);
  const [inView, setInView] = useState(false);
  const [entry, setEntry] = useState<"waiting" | "entering">();

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let entryObserver: IntersectionObserver | undefined;
    const syncVisibility = () => setPageVisible(!document.hidden);
    const syncMotion = () => {
      setEnabled(!preference.matches);
      if (preference.matches) {
        entryObserver?.disconnect();
        setEntry(undefined);
      }
    };
    syncVisibility();
    syncMotion();
    document.addEventListener("visibilitychange", syncVisibility);
    preference.addEventListener("change", syncMotion);

    let viewObserver: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      viewObserver = new IntersectionObserver(([record]) => setInView(record.intersectionRatio > 0), { threshold: [0, 0.001] });
      viewObserver.observe(stage);

      if (!preference.matches && stage.getBoundingClientRect().top >= window.innerHeight) {
        setEntry("waiting");
        entryObserver = new IntersectionObserver(([record], observer) => {
          if (stage.contains(document.activeElement)) {
            setEntry(undefined);
          } else if (record.intersectionRatio >= 0.25) {
            setEntry("entering");
          } else if (record.isIntersecting && record.boundingClientRect.top < 0) {
            setEntry(undefined);
          } else {
            return;
          }
          observer.disconnect();
        }, { threshold: [0, 0.25] });
        entryObserver.observe(stage);
      }
    }

    return () => {
      viewObserver?.disconnect();
      entryObserver?.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
      preference.removeEventListener("change", syncMotion);
    };
  }, [stageRef]);

  return { enabled, running: enabled && pageVisible && inView, entry };
}

function LanguageStage({ copy, language }: { copy: HardLanguagesCopy; language: string }) {
  const { examples } = copy;
  const stageRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const tabsViewportRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const buttonsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const motion = useStageMotion(stageRef);
  const [autoplay, setAutoplay] = useState(true);
  const [selection, setSelection] = useState({
    index: 0, previous: -1, revision: 0, animated: false, previousAnimated: false, manual: false,
  });
  const { index, previous, revision, animated, previousAnimated, manual } = selection;
  const selected = examples[index];

  useEffect(() => {
    if (!motion.enabled) {
      setSelection((current) => current.animated ? { ...current, previous: -1, animated: false } : current);
    }
  }, [motion.enabled]);

  useEffect(() => {
    const tabs = tabsRef.current;
    const viewport = tabsViewportRef.current;
    const indicator = indicatorRef.current;
    const button = buttonsRef.current[index];
    if (!tabs || !viewport || !indicator || !button) return;

    const positionIndicator = () => {
      indicator.style.transform = `translate(${button.offsetLeft}px, ${button.offsetTop}px) scaleX(${button.offsetWidth / 80})`;
      indicator.style.height = `${button.offsetHeight}px`;
      tabs.dataset.indicator = "ready";

      const selectedBounds = button.getBoundingClientRect();
      const visibleBounds = viewport.getBoundingClientRect();
      const left = Math.min(0, selectedBounds.left - visibleBounds.left - 5);
      const right = Math.max(0, selectedBounds.right - visibleBounds.right + 5);
      if (left || right) viewport.scrollBy({ left: left || right, behavior: "instant" });
    };
    positionIndicator();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(positionIndicator);
    observer.observe(tabs);
    observer.observe(viewport);
    for (const tab of buttonsRef.current) if (tab) observer.observe(tab);
    return () => observer.disconnect();
  }, [index]);

  function selectLanguage(next: number, byUser: boolean) {
    if (byUser) setAutoplay(false);
    setSelection((current) => current.index === next ? current : {
      index: next,
      previous: motion.enabled ? current.index : -1,
      revision: current.revision + 1,
      animated: motion.enabled,
      previousAnimated: current.animated,
      manual: byUser,
    });
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, from: number) {
    let next: number;
    switch (event.key) {
      case "Home": next = 0; break;
      case "End": next = examples.length - 1; break;
      case "ArrowLeft":
      case "ArrowRight": {
        const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
        const forward = (event.key === "ArrowRight") !== rtl;
        next = (from + (forward ? 1 : -1) + examples.length) % examples.length;
        break;
      }
      default: return;
    }
    event.preventDefault();
    buttonsRef.current[next]?.focus({ preventScroll: true });
    selectLanguage(next, true);
  }

  return (
    <section className="mk-hard mk-section mk-wrap" aria-labelledby="mk-hard-title" lang={language}>
      <div
        className="mk-hard-stage mk-photo-stage"
        ref={stageRef}
        data-running={motion.running || undefined}
        data-entry={motion.entry}
        data-switched={revision > 0 || undefined}
      >
        <LanguageBands examples={examples} activeLanguage={selected.lang} />
        <div className="mk-hard-intro">
          <LanguageBackdrop depth="far" />
          <p className="mk-eyebrow mk-hard-entry" style={withDelay(0)}>{copy.eyebrow}</p>
          <h2 id="mk-hard-title" className="mk-hard-entry" style={withDelay(70)}>{copy.title}</h2>
          <p className="mk-hard-entry" style={withDelay(140)}>{copy.body}</p>
          <div className="mk-hard-tabs-viewport mk-hard-entry" ref={tabsViewportRef} style={withDelay(210)}>
            <div className="mk-demo-tabs mk-hard-tabs" ref={tabsRef} role="tablist" aria-label={copy.eyebrow}>
              <span className="mk-hard-indicator" ref={indicatorRef} aria-hidden="true" />
              {examples.map(({ id, language: label }, tabIndex) => (
                <button
                  id={`mk-hard-tab-${id}`}
                  key={id}
                  ref={(button) => { buttonsRef.current[tabIndex] = button; }}
                  type="button"
                  role="tab"
                  tabIndex={index === tabIndex ? 0 : -1}
                  aria-selected={index === tabIndex}
                  aria-controls="mk-hard-example"
                  onClick={() => selectLanguage(tabIndex, true)}
                  onKeyDown={(event) => handleTabKey(event, tabIndex)}
                >
                  {label}
                  {index === tabIndex && autoplay && motion.enabled && (
                    <span
                      className="mk-hard-progress"
                      aria-hidden="true"
                      onAnimationEnd={() => selectLanguage((index + 1) % examples.length, false)}
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
          <p className="mk-hard-note mk-small mk-hard-entry" style={withDelay(280)}>{copy.note}</p>
        </div>
        <div className="mk-hard-card-area">
          <LanguageBackdrop depth="mid" />
          <div
            id="mk-hard-example"
            className="mk-hard-focus mk-hard-entry"
            style={withDelay(280)}
            role="tabpanel"
            tabIndex={0}
            aria-labelledby={`mk-hard-tab-${selected.id}`}
            aria-live={manual ? "polite" : "off"}
            aria-atomic="true"
          >
            {examples.map((example, exampleIndex) => {
              const current = exampleIndex === index;
              const exiting = motion.enabled && exampleIndex === previous;
              const layer = current ? "current" : exiting ? "exit" : "hidden";
              const layerRevision = current ? revision : exiting ? revision - 1 : "sizing";
              return (
                <LanguageExample
                  key={`${example.id}-${layerRevision}`}
                  example={example}
                  copy={copy}
                  layer={layer}
                  animated={motion.enabled && (current ? animated : exiting && previousAnimated)}
                  onExit={() => setSelection((state) => state.revision === revision ? { ...state, previous: -1 } : state)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export function HardLanguages() {
  const { copy, currentLanguage } = useMarketing();
  return <LanguageStage copy={copy.extras.hardLanguages} language={currentLanguage.code} />;
}
